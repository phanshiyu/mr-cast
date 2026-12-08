//! The hand check of ADR 55: speaks sentences with the real model and writes each to a WAV file.
//!
//!   cargo run --release -p chatterbox --example speak -- <model dir> <onnxruntime dir> <voice file> <out dir> <text>...
//!
//! The model dir holds the pinned files of `shared/chatterbox.json` (as `mr-cast` downloads them), the onnxruntime dir
//! holds this platform's pinned library, and the voice file is `assets/chatterbox/demo.bin`.

use std::path::{Path, PathBuf};
use std::time::Instant;

fn write_wav(path: &Path, samples: &[f32], rate: u32) -> std::io::Result<()> {
    let data = u32::try_from(samples.len() * 2).unwrap_or(u32::MAX);
    let mut out = Vec::with_capacity(44 + samples.len() * 2);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&rate.to_le_bytes());
    out.extend_from_slice(&(rate * 2).to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data.to_le_bytes());
    for &x in samples {
        #[expect(
            clippy::cast_possible_truncation,
            reason = "the sample is clamped to [-1, 1] first, so it fits an i16"
        )]
        let sample = (x.clamp(-1.0, 1.0) * 32767.0).round() as i16;
        out.extend_from_slice(&sample.to_le_bytes());
    }
    std::fs::write(path, out)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [model, runtime, voice, out, texts @ ..] = args.as_slice() else {
        return Err("usage: speak <model dir> <onnxruntime dir> <voice file> <out dir> <text>...".into());
    };
    let started = Instant::now();
    let mut model = chatterbox::Model::load(Path::new(model), Path::new(runtime), Path::new(voice))?;
    eprintln!("loaded in {:.1} s", started.elapsed().as_secs_f64());
    let rate = model.sample_rate();
    for (i, text) in texts.iter().enumerate() {
        let started = Instant::now();
        let speech = model.speak(text, 0)?;
        let took = started.elapsed().as_secs_f64();
        let seconds = f64::from(u32::try_from(speech.samples.len()).unwrap_or(u32::MAX)) / f64::from(rate);
        let file = PathBuf::from(out).join(format!("speak-{i}.wav"));
        write_wav(&file, &speech.samples, rate)?;
        eprintln!(
            "{}: {} tokens, {seconds:.1} s of speech in {took:.1} s (real-time factor {:.2}), finished: {}",
            file.display(),
            speech.tokens,
            took / seconds,
            speech.finished
        );
    }
    Ok(())
}
