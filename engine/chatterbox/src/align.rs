//! Where a sentence's speech is, and where its words start (docs/adr/0055).
//!
//! Chatterbox writes no durations, so its words are timed from another reading of the same sentence: tiny-voca's word
//! starts, stretched from tiny-voca's speech onto Chatterbox's. Chatterbox's speech is where its loudness first and
//! last passes a share of the sentence's loudest moment.

/// The length of one loudness window, in milliseconds.
const WINDOW_MS: u64 = 10;
/// A window is speech when its loudness passes this share of the loudest window's.
const SHARE_OF_PEAK: f32 = 0.03;

/// Where speech starts and ends in `samples`, in seconds, or `None` when nothing in them is loud enough.
#[must_use]
pub fn speech_span(samples: &[f32], rate: u32) -> Option<(f64, f64)> {
    let window = window_len(rate);
    let loudness: Vec<f32> = samples
        .chunks(window)
        .map(|chunk| {
            let energy: f32 = chunk.iter().map(|x| x * x).sum();
            (energy / f32::from(u16::try_from(chunk.len()).unwrap_or(u16::MAX))).sqrt()
        })
        .collect();
    let loudest = loudness.iter().copied().fold(0.0f32, f32::max);
    if loudest <= 0.0 {
        return None;
    }
    let speech = |l: &f32| *l >= loudest * SHARE_OF_PEAK;
    let first = loudness.iter().position(speech)?;
    let last = loudness.iter().rposition(speech)?;
    let at = |windows: usize| seconds(windows * window, rate);
    Some((at(first), at(last + 1).min(seconds(samples.len(), rate))))
}

fn window_len(rate: u32) -> usize {
    // Rounded to the nearest sample, in whole numbers.
    usize::try_from((u64::from(rate) * WINDOW_MS + 500) / 1000).unwrap_or(usize::MAX).max(1)
}

/// `samples` samples at `rate`, in seconds.
#[must_use]
pub fn seconds(samples: usize, rate: u32) -> f64 {
    f64::from(u32::try_from(samples).unwrap_or(u32::MAX)) / f64::from(rate)
}

/// Each of `times` moved from the span `from` onto the span `to`, keeping its share of the way through. A time before
/// or after `from` lands at the start or the end of `to`.
#[must_use]
pub fn stretch(times: &[f64], from: (f64, f64), to: (f64, f64)) -> Vec<f64> {
    let length = from.1 - from.0;
    times
        .iter()
        .map(|&t| {
            let share = if length > 0.0 { ((t - from.0) / length).clamp(0.0, 1.0) } else { 0.0 };
            share.mul_add(to.1 - to.0, to.0)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 24_000;
    const SECOND: usize = 24_000;

    fn tone(silence_before: usize, loud: usize, silence_after: usize) -> Vec<f32> {
        let mut samples = vec![0.0; silence_before];
        samples.extend((0..loud).map(|i| if i % 2 == 0 { 0.5 } else { -0.5 }));
        samples.extend(vec![0.0; silence_after]);
        samples
    }

    #[test]
    fn finds_the_speech_between_silences() {
        let (start, end) = speech_span(&tone(SECOND / 2, SECOND, SECOND / 4), RATE).unwrap_or_default();
        assert!((start - 0.5).abs() < 0.011, "{start}");
        assert!((end - 1.5).abs() < 0.011, "{end}");
    }

    #[test]
    fn quiet_noise_is_not_speech() {
        let mut samples = tone(SECOND / 2, SECOND, SECOND / 2);
        for x in &mut samples[..SECOND / 2] {
            *x = 0.001;
        }
        let (start, _) = speech_span(&samples, RATE).unwrap_or_default();
        assert!((start - 0.5).abs() < 0.011, "{start}");
    }

    #[test]
    fn silence_has_no_speech() {
        assert_eq!(speech_span(&vec![0.0; SECOND], RATE), None);
        assert_eq!(speech_span(&[], RATE), None);
    }

    #[test]
    fn stretches_word_starts_onto_the_other_reading() {
        let got = stretch(&[1.0, 1.5, 2.0, 3.0], (1.0, 3.0), (0.05, 4.05));
        assert_eq!(got, vec![0.05, 1.05, 2.05, 4.05]);
        // Outside the span: held to its ends. An empty span puts every word at the start.
        assert_eq!(stretch(&[0.0, 9.0], (1.0, 3.0), (0.0, 2.0)), vec![0.0, 2.0]);
        assert_eq!(stretch(&[1.0, 2.0], (1.0, 1.0), (0.5, 2.0)), vec![0.5, 0.5]);
    }
}
