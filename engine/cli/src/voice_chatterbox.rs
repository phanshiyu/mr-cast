//! The chatterbox speaker of `mr-cast-engine voice` (docs/adr/0055-chatterbox-turbo-voice-option.md).
//!
//! A clip is split into sentences as tiny-voca splits it (voice.rs), with a sentence of under three words joined to
//! the next. Each sentence is first read by tiny-voca, which is fast and gives where its words start, then spoken by
//! Chatterbox, one sentence at a time, since one model already takes about 1 GB. A take whose speech is far shorter or
//! longer than tiny-voca's reading (babbling, an early stop, silence) is said again with the next seed, up to three
//! takes. Chatterbox's speech is found by loudness, trimmed to it, and its words are timed by stretching tiny-voca's
//! word starts onto it. Sentences are joined with tiny-voca's breath, and the clip is limited to its peak.

use std::collections::VecDeque;
use std::io::Write;
use std::ops::Range;
use std::path::{Path, PathBuf};

use chatterbox::align::{seconds, speech_span, stretch};
use serde_json::{Value, json};

use crate::voice::{self, Voice};

/// A sentence of fewer words is joined to the next: such models are unsteady on a word or two.
const MIN_WORDS: usize = 3;
/// A sentence tiny-voca says in longer than this is cut shorter before Chatterbox reads it.
const LONGEST_SECONDS: f64 = 30.0;
/// The most takes of one sentence.
const TAKES: u32 = 3;
/// A take is kept when its speech lasts between these shares of tiny-voca's.
const LENGTH_SHARE: (f64, f64) = (0.4, 2.5);
/// The silence kept on each side of a sentence's speech.
const MARGIN: f64 = 0.05;
/// tiny-voca's breath between two sentences: the model's own quarter second and the gap voice.rs adds.
const BREATH: f64 = 0.45;
/// The tiny-voca voice whose reading times the words.
const TIMING_VOICE: &str = "m2";

/// tiny-voca's reading of a sentence: where its speech starts and ends, and where each word starts.
struct Reading {
    start: f64,
    end: f64,
    times: Vec<f64>,
}

fn reading(timer: &Voice, text: &str, voice: i64) -> Result<Option<Reading>, String> {
    let (_, sentences) = timer.speak(text, voice, 1.0)?;
    let mut start = None;
    let mut end = 0.0;
    let mut times = Vec::new();
    for s in &sentences {
        let (a, b) = (s["start"].as_f64().unwrap_or(0.0), s["end"].as_f64().unwrap_or(0.0));
        if b > a {
            start.get_or_insert(a);
            end = b;
        }
        times.extend(s["times"].as_array().into_iter().flatten().filter_map(Value::as_f64));
    }
    Ok(start.map(|start| Reading { start, end, times }))
}

/// tiny-voca's sentences, with a said sentence of under MIN_WORDS words joined to the said sentence after it.
fn sentences(words: &[String]) -> Vec<(Range<usize>, bool)> {
    let mut out: Vec<(Range<usize>, bool)> = Vec::new();
    for (range, said) in voice::sentences(words) {
        if let Some((last, last_said)) = out.last_mut()
            && *last_said
            && said
            && last.len() < MIN_WORDS
        {
            last.end = range.end;
            continue;
        }
        out.push((range, said));
    }
    out
}

/// The text as Chatterbox reads it: square brackets are dropped, so `[laugh]` is a word and never a cue.
fn plain(text: &str) -> String {
    text.replace(['[', ']'], "")
}

/// A take of a sentence and where its speech is.
struct Take {
    samples: Vec<f32>,
    span: (f64, f64),
}

enum Said {
    Take(Take),
    Silent,
    /// Too long for one call: these shorter pieces are read instead.
    Cut(Vec<Range<usize>>),
}

fn say(model: &mut chatterbox::Model, range: &Range<usize>, words: &[String], read: &Reading) -> Result<Said, String> {
    let rate = model.sample_rate();
    let text = plain(&words[range.clone()].join(" "));
    let wanted = (read.end - read.start).max(0.1);
    let mut kept = None;
    for take in 0..TAKES {
        let speech = model.speak(&text, take).map_err(|e| e.to_string())?;
        if !speech.finished
            && let Some(pieces) = voice::shorter(range.clone(), words)
        {
            return Ok(Said::Cut(pieces));
        }
        let Some(span) = speech_span(&speech.samples, rate) else { continue };
        let share = (span.1 - span.0) / wanted;
        kept = Some(Take { samples: speech.samples, span });
        if (LENGTH_SHARE.0..=LENGTH_SHARE.1).contains(&share) {
            break;
        }
    }
    Ok(kept.map_or(Said::Silent, Said::Take))
}

/// Speaks `text` with Chatterbox: its samples at 24 kHz and its sentences' timing, as voice.rs's `speak` returns them.
pub fn speak(model: &mut chatterbox::Model, timer: &Voice, text: &str) -> Result<(Vec<f32>, Vec<Value>), String> {
    let rate = model.sample_rate();
    let timing_voice = timer.voice_index(TIMING_VOICE)?;
    let mut words: Vec<String> = voice::words(text).into_iter().map(String::from).collect();
    voice::finish(&mut words);
    let round = |s: f64| (s * 1000.0).round() / 1000.0;
    let mut queue: VecDeque<(Range<usize>, bool)> = sentences(&words).into();
    let mut samples: Vec<f32> = Vec::new();
    let mut out = Vec::new();
    while let Some((range, said)) = queue.pop_front() {
        let silent = |at: f64| json!({ "words": range.len(), "start": round(at), "end": round(at), "times": vec![round(at); range.len()] });
        let read = if said { reading(timer, &words[range.clone()].join(" "), timing_voice)? } else { None };
        let Some(read) = read else {
            out.push(silent(seconds(samples.len(), rate)));
            continue;
        };
        if read.end - read.start > LONGEST_SECONDS
            && let Some(pieces) = voice::shorter(range.clone(), &words)
        {
            pieces.into_iter().rev().for_each(|piece| queue.push_front((piece, true)));
            continue;
        }
        let take = match say(model, &range, &words, &read)? {
            Said::Take(take) => take,
            Said::Silent => {
                out.push(silent(seconds(samples.len(), rate)));
                continue;
            }
            Said::Cut(pieces) => {
                pieces.into_iter().rev().for_each(|piece| queue.push_front((piece, true)));
                continue;
            }
        };
        if !samples.is_empty() {
            samples.resize(samples.len() + to_samples(BREATH - 2.0 * MARGIN, rate), 0.0);
        }
        let from = to_samples((take.span.0 - MARGIN).max(0.0), rate).min(take.samples.len());
        let to = to_samples(take.span.1 + MARGIN, rate).clamp(from, take.samples.len());
        let offset = seconds(samples.len(), rate) - seconds(from, rate);
        let mut times = stretch(&read.times, (read.start, read.end), take.span);
        times.resize(range.len(), take.span.1);
        out.push(json!({
            "words": range.len(),
            "start": round(offset + take.span.0),
            "end": round(offset + take.span.1),
            "times": times.iter().map(|t| round(offset + t)).collect::<Vec<_>>(),
        }));
        samples.extend_from_slice(&take.samples[from..to]);
    }
    if samples.is_empty() {
        samples = vec![0.0; to_samples(voice::SILENT_SECONDS, rate)];
    }
    let loudest = samples.iter().fold(0f32, |m, x| m.max(x.abs()));
    if loudest > voice::PEAK {
        let k = voice::PEAK / loudest;
        samples.iter_mut().for_each(|x| *x *= k);
    }
    Ok((samples, out))
}

fn to_samples(seconds: f64, rate: u32) -> usize {
    (seconds.max(0.0) * f64::from(rate)).round() as usize
}

/// The files a chatterbox job names: the model, onnxruntime's directory and the voice.
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Files {
    pub model: PathBuf,
    pub runtime: PathBuf,
    pub voice: PathBuf,
}

/// Speaks `clips` (text and WAV path) one after another with Chatterbox, timing their words with `timer`, and prints
/// each clip's line as voice.rs's command does.
pub fn clips(timer: &Voice, files: &Files, clips: &[(String, &Path)]) -> Result<(), String> {
    let mut model = chatterbox::Model::load(&files.model, &files.runtime, &files.voice).map_err(|e| e.to_string())?;
    let rate = model.sample_rate();
    let total = clips.len();
    eprintln!("progress 0/{total}");
    let mut stdout = std::io::stdout().lock();
    for (i, (text, out)) in clips.iter().enumerate() {
        let (samples, sentences) = speak(&mut model, timer, text)?;
        voice::write_wav(out, &samples, rate)?;
        let seconds = (seconds(samples.len(), rate) * 1000.0).round() / 1000.0;
        writeln!(stdout, "{}", json!({ "clip": i, "seconds": seconds, "sentences": sentences }))
            .and_then(|()| stdout.flush())
            .map_err(|e| e.to_string())?;
        eprintln!("progress {}/{total}", i + 1);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn split(text: &str) -> Vec<String> {
        let mut w: Vec<String> = voice::words(text).into_iter().map(String::from).collect();
        voice::finish(&mut w);
        w
    }

    #[test]
    fn a_short_sentence_joins_the_next() {
        let w = split("Yes. The limiter counts every request. Then it waits.");
        let got: Vec<String> = sentences(&w).into_iter().map(|(r, _)| w[r].join(" ")).collect();
        assert_eq!(got, vec!["Yes. The limiter counts every request.", "Then it waits."]);
    }

    #[test]
    fn brackets_are_read_as_words() {
        assert_eq!(plain("That is funny [laugh] indeed."), "That is funny laugh indeed.");
    }
}
