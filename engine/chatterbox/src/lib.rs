//! Chatterbox Turbo (`ResembleAI/chatterbox-turbo-ONNX`, q4), one sentence at a time, through onnxruntime loaded from
//! a file at run time (docs/adr/0055-chatterbox-turbo-voice-option.md).
//!
//! Every file this crate reads is pinned in `shared/chatterbox.json`, which it embeds: the model's files, the voice,
//! and onnxruntime's library for each platform. Each is checked against its sha256 before it is used; the library's
//! hash pins its exact build, since onnxruntime's own build string does not name its version.
//!
//! A sentence is spoken as Resemble's ONNX example does: the voice's conditioning and the text's token embeddings go
//! into the language model, which writes speech tokens one at a time with a KV cache until its stop token; the decoder
//! turns the voice's prompt tokens, those tokens and a little silence into 24 kHz audio.

pub mod align;
pub mod sample;

use std::borrow::Cow;
use std::fmt;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use ort::environment::Environment;
use ort::session::{Session, SessionInputValue};
use ort::value::{DynValue, Tensor};
use serde::Deserialize;
use sha2::{Digest, Sha256};

const MANIFEST: &str = include_str!("../../../shared/chatterbox.json");

/// Why a sentence could not be spoken.
#[derive(Debug)]
pub enum Error {
    /// A file is missing, or does not match its pin.
    File {
        /// The file.
        path: PathBuf,
        /// What is wrong with it.
        why: String,
    },
    /// onnxruntime could not be loaded.
    Runtime(String),
    /// onnxruntime failed while running a model.
    Model(String),
    /// This platform has no onnxruntime pinned.
    Platform(String),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::File { path, why } => write!(f, "{}: {why}", path.display()),
            Self::Runtime(why) => write!(f, "onnxruntime: {why}"),
            Self::Model(why) => write!(f, "the chatterbox model failed: {why}"),
            Self::Platform(platform) => write!(f, "chatterbox has no onnxruntime for {platform}"),
        }
    }
}

impl std::error::Error for Error {}

impl<R> From<ort::Error<R>> for Error {
    fn from(e: ort::Error<R>) -> Self {
        Self::Model(e.to_string())
    }
}

#[derive(Deserialize)]
struct Manifest {
    model: ModelFiles,
    voice: VoiceFile,
    onnxruntime: Runtime,
    sampling: Sampling,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ModelFiles {
    files: Vec<Pinned>,
    embed_tokens: String,
    language_model: String,
    decoder: String,
    tokenizer: String,
}

#[derive(Deserialize)]
struct Pinned {
    name: String,
    bytes: u64,
    sha256: String,
}

#[derive(Deserialize)]
struct VoiceFile {
    bytes: u64,
    sha256: String,
    arrays: Vec<VoiceArray>,
}

#[derive(Deserialize)]
struct VoiceArray {
    name: String,
    dtype: String,
    shape: Vec<usize>,
}

#[derive(Deserialize)]
struct Runtime {
    platforms: std::collections::HashMap<String, RuntimeFile>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeFile {
    library: String,
    library_bytes: u64,
    library_sha256: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Sampling {
    #[serde(flatten)]
    settings: sample::Settings,
    max_tokens: usize,
    start_token: i64,
    stop_token: i64,
    silence_token: i64,
    silence_tokens: usize,
    kv_heads: usize,
    head_dim: usize,
    sample_rate: u32,
}

fn manifest() -> Result<&'static Manifest, Error> {
    static PARSED: OnceLock<Result<Manifest, String>> = OnceLock::new();
    PARSED
        .get_or_init(|| serde_json::from_str(MANIFEST).map_err(|e| e.to_string()))
        .as_ref()
        .map_err(|e| Error::Runtime(format!("shared/chatterbox.json: {e}")))
}

/// The package's name for this platform, as `bin/lib/engine.mjs` names `engine/bin/<platform>`.
#[must_use]
pub const fn platform() -> &'static str {
    match (std::env::consts::OS.as_bytes(), std::env::consts::ARCH.as_bytes()) {
        (b"macos", b"aarch64") => "darwin-arm64",
        (b"macos", b"x86_64") => "darwin-x64",
        (b"linux", b"x86_64") => "linux-x64",
        (b"linux", b"aarch64") => "linux-arm64",
        (b"windows", b"x86_64") => "win32-x64",
        _ => "unsupported",
    }
}

/// Checks `path` is `bytes` long and hashes to `sha256`.
fn check(path: &Path, bytes: u64, sha256: &str) -> Result<(), Error> {
    let fail = |why: String| Error::File { path: path.to_path_buf(), why };
    let size = std::fs::metadata(path).map_err(|e| fail(e.to_string()))?.len();
    if size != bytes {
        return Err(fail(format!("is {size} bytes, expected {bytes}; run `mr-cast prune cache:chatterbox`")));
    }
    let mut file = std::fs::File::open(path).map_err(|e| fail(e.to_string()))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1 << 20];
    loop {
        let n = file.read(&mut buffer).map_err(|e| fail(e.to_string()))?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    let got = hasher.finalize().iter().fold(String::with_capacity(64), |mut hex, b| {
        use std::fmt::Write;
        let _ = write!(hex, "{b:02x}");
        hex
    });
    if got != sha256 {
        return Err(fail("failed its integrity check; run `mr-cast prune cache:chatterbox`".into()));
    }
    Ok(())
}

/// Loads onnxruntime once per process, from `runtime_dir`, after checking it against its pin.
fn runtime(runtime_dir: &Path) -> Result<&'static Environment, Error> {
    static LOADED: OnceLock<Result<Environment, String>> = OnceLock::new();
    LOADED
        .get_or_init(|| {
            let pins = manifest().map_err(|e| e.to_string())?;
            let pin = pins
                .onnxruntime
                .platforms
                .get(platform())
                .ok_or_else(|| Error::Platform(platform().into()).to_string())?;
            let library = std::path::absolute(runtime_dir.join(&pin.library)).map_err(|e| e.to_string())?;
            check(&library, pin.library_bytes, &pin.library_sha256).map_err(|e| e.to_string())?;
            let environment = ort::init_from(&library)
                .map_err(|e| format!("{}: {e}{}", library.display(), windows_hint()))?
                .with_name("mr-cast")
                .with_telemetry(false)
                .build()
                .map_err(|e| e.to_string())?;
            Ok(environment)
        })
        .as_ref()
        .map_err(|e| Error::Runtime(e.clone()))
}

const fn windows_hint() -> &'static str {
    if cfg!(windows) { "; onnxruntime needs the Microsoft Visual C++ Redistributable (x64)" } else { "" }
}

/// The voice's conditioning: the speech encoder's four outputs for the reference clip, computed once and shipped.
struct Voice {
    features: Vec<f32>,
    features_len: usize,
    prompt: Vec<i64>,
    speaker: Vec<f32>,
    speaker_features: Vec<f32>,
    speaker_frames: usize,
}

fn read_voice(path: &Path) -> Result<Voice, Error> {
    let pins = manifest()?;
    check(path, pins.voice.bytes, &pins.voice.sha256)?;
    let fail = |why: String| Error::File { path: path.to_path_buf(), why };
    let raw = std::fs::read(path).map_err(|e| fail(e.to_string()))?;
    let mut at = 0;
    let mut f32s = Vec::new();
    let mut i64s = Vec::new();
    for array in &pins.voice.arrays {
        let n: usize = array.shape.iter().product();
        let take = |width: usize, at: &mut usize| -> Result<&[u8], Error> {
            let end = *at + n * width;
            let bytes = raw.get(*at..end).ok_or_else(|| fail(format!("ends before {}", array.name)))?;
            *at = end;
            Ok(bytes)
        };
        match array.dtype.as_str() {
            "f32" => f32s
                .push(take(4, &mut at)?.as_chunks::<4>().0.iter().map(|c| f32::from_le_bytes(*c)).collect::<Vec<_>>()),
            "i64" => i64s
                .push(take(8, &mut at)?.as_chunks::<8>().0.iter().map(|c| i64::from_le_bytes(*c)).collect::<Vec<_>>()),
            other => return Err(fail(format!("unknown dtype {other}"))),
        }
    }
    let shape = |i: usize, axis: usize| pins.voice.arrays.get(i).and_then(|a| a.shape.get(axis)).copied().unwrap_or(0);
    let [features, speaker, speaker_features]: [Vec<f32>; 3] =
        f32s.try_into().map_err(|_| fail("does not hold three float arrays".into()))?;
    let [prompt]: [Vec<i64>; 1] = i64s.try_into().map_err(|_| fail("does not hold one token array".into()))?;
    Ok(Voice { features, features_len: shape(0, 1), prompt, speaker, speaker_features, speaker_frames: shape(3, 1) })
}

/// A sentence's audio, and whether the model said all of it.
pub struct Speech {
    /// 24 kHz mono samples.
    pub samples: Vec<f32>,
    /// How many speech tokens the model wrote.
    pub tokens: usize,
    /// False when the model wrote the most tokens it may without reaching its stop token: the sentence is too long.
    pub finished: bool,
}

/// The three models, the tokenizer and the voice, loaded once and used for every sentence of a job.
pub struct Model {
    embed: Session,
    language: Session,
    decoder: Session,
    tokenizer: tokenizers::Tokenizer,
    voice: Voice,
    /// Each past key or value input with the output that becomes it on the next step.
    cache: Vec<(String, String)>,
    sampling: &'static Sampling,
}

impl Model {
    /// Loads the model from `model_dir` and onnxruntime from `runtime_dir`, and reads the voice from `voice_file`.
    ///
    /// # Errors
    ///
    /// When a file is missing or does not match its pin, or onnxruntime cannot be loaded.
    pub fn load(model_dir: &Path, runtime_dir: &Path, voice_file: &Path) -> Result<Self, Error> {
        let pins = manifest()?;
        let environment = runtime(runtime_dir)?;
        for file in &pins.model.files {
            check(&model_dir.join(&file.name), file.bytes, &file.sha256)?;
        }
        let open = |name: &str| -> Result<Session, Error> {
            Ok(Session::builder(environment)?
                .with_log_level(ort::logging::LogLevel::Error)?
                .commit_from_file(model_dir.join(name))?)
        };
        let language = open(&pins.model.language_model)?;
        let cache = language
            .inputs()
            .iter()
            .filter_map(|input| {
                let rest = input.name().strip_prefix("past_key_values.")?;
                Some((input.name().to_string(), format!("present.{rest}")))
            })
            .collect();
        let tokenizer_file = model_dir.join(&pins.model.tokenizer);
        let tokenizer = tokenizers::Tokenizer::from_file(&tokenizer_file)
            .map_err(|e| Error::File { path: tokenizer_file, why: e.to_string() })?;
        Ok(Self {
            embed: open(&pins.model.embed_tokens)?,
            language,
            decoder: open(&pins.model.decoder)?,
            tokenizer,
            voice: read_voice(voice_file)?,
            cache,
            sampling: &pins.sampling,
        })
    }

    /// The audio's sample rate.
    #[must_use]
    pub const fn sample_rate(&self) -> u32 {
        self.sampling.sample_rate
    }

    /// The token embeddings of `ids`, `[1, n, width]`, as a flat vector and its length `n`.
    fn embed(&mut self, ids: Vec<i64>) -> Result<(Vec<f32>, usize), Error> {
        let n = ids.len();
        let out = self.embed.run(ort::inputs!["input_ids" => Tensor::from_array(([1, n], ids))?])?;
        let (_, data) = out[0].try_extract_tensor::<f32>()?;
        Ok((data.to_vec(), n))
    }

    /// Speaks `text` in the voice. `take` seeds the draw, so a second take of a sentence can sound different.
    ///
    /// # Errors
    ///
    /// When the tokenizer or a model fails.
    pub fn speak(&mut self, text: &str, take: u32) -> Result<Speech, Error> {
        let s = self.sampling;
        let ids: Vec<i64> = self
            .tokenizer
            .encode(text, true)
            .map_err(|e| Error::Model(format!("tokenizer: {e}")))?
            .get_ids()
            .iter()
            .map(|&id| i64::from(id))
            .collect();
        let (text_embeds, text_len) = self.embed(ids)?;
        let mut embeds = self.voice.features.clone();
        embeds.extend_from_slice(&text_embeds);
        let mut fresh = self.voice.features_len + text_len;
        let width = embeds.len() / fresh.max(1);
        let mut past: Vec<DynValue> = Vec::with_capacity(self.cache.len());
        for _ in &self.cache {
            past.push(Tensor::from_array(([1, s.kv_heads, 0, s.head_dim], Vec::<f32>::new()))?.into_dyn());
        }
        let mut total = 0usize;
        let mut said: Vec<usize> = vec![usize::try_from(s.start_token).unwrap_or(0)];
        let mut rng = sample::Rng::for_take(text, take);
        let mut finished = false;
        while said.len() <= s.max_tokens {
            let position: Vec<i64> = (total..total + fresh).map(|p| i64::try_from(p).unwrap_or(i64::MAX)).collect();
            total += fresh;
            let mut inputs: Vec<(Cow<'_, str>, SessionInputValue<'_>)> = vec![
                ("inputs_embeds".into(), Tensor::from_array(([1, fresh, width], std::mem::take(&mut embeds)))?.into()),
                ("attention_mask".into(), Tensor::from_array(([1, total], vec![1i64; total]))?.into()),
                ("position_ids".into(), Tensor::from_array(([1, fresh], position))?.into()),
            ];
            for ((name, _), value) in self.cache.iter().zip(std::mem::take(&mut past)) {
                inputs.push((name.as_str().into(), value.into()));
            }
            let mut out = self.language.run(inputs)?;
            let (shape, logits) = out["logits"].try_extract_tensor::<f32>()?;
            let vocab = usize::try_from(shape.last().copied().unwrap_or(0)).unwrap_or(0);
            let last = logits.get(logits.len().saturating_sub(vocab)..).unwrap_or_default();
            let token = sample::next_token(last, &said, &s.settings, &mut rng);
            for (_, present) in &self.cache {
                past.push(out.remove(present).ok_or_else(|| Error::Model(format!("no output {present}")))?);
            }
            drop(out);
            if i64::try_from(token).ok() == Some(s.stop_token) {
                finished = true;
                break;
            }
            said.push(token);
            (embeds, fresh) = self.embed(vec![i64::try_from(token).unwrap_or(0)])?;
        }
        let spoken = &said[1..];
        let mut tokens = self.voice.prompt.clone();
        tokens.extend(spoken.iter().map(|&t| i64::try_from(t).unwrap_or(0)));
        tokens.extend(std::iter::repeat_n(s.silence_token, s.silence_tokens));
        let n = tokens.len();
        let out = self.decoder.run(ort::inputs![
            "speech_tokens" => Tensor::from_array(([1, n], tokens))?,
            "speaker_embeddings" => Tensor::from_array(([1, self.voice.speaker.len()], self.voice.speaker.clone()))?,
            "speaker_features" => Tensor::from_array((
                [1, self.voice.speaker_frames, self.voice.speaker_features.len() / self.voice.speaker_frames.max(1)],
                self.voice.speaker_features.clone(),
            ))?,
        ])?;
        let (_, samples) = out[0].try_extract_tensor::<f32>()?;
        if samples.iter().any(|x| !x.is_finite()) {
            return Err(Error::Model("the decoder produced non-finite audio".into()));
        }
        Ok(Speech { samples: samples.to_vec(), tokens: spoken.len(), finished })
    }
}
