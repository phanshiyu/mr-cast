# 55. Chatterbox Turbo as a second voice, run by onnxruntime that is downloaded with it

- Status: Accepted
- Date: 2026-12-08
- Amends: [46](0046-tiny-voca-voice.md)

## Context

The user listened to the Chatterbox Turbo demo (https://huggingface.co/spaces/ResembleAI/chatterbox-turbo-demo) and
asked for it as an option, keeping tiny-voca as the default. Chatterbox Turbo is Resemble AI's English text-to-speech
model (about 350M parameters). Its code, its weights and the ONNX export (ResembleAI/chatterbox-turbo-ONNX) are MIT. It
copies the voice of a reference clip. The ONNX export has four models:
- `speech_encoder`: a reference clip to the conditioning;
- `embed_tokens`;
- `language_model`: a GPT-2 medium that writes speech tokens one at a time, with a KV cache;
- `conditional_decoder`: speech tokens to 24 kHz audio.

Measured on an M1 with 8 GB, with four threads and the demo's reference clip. These figures come from Python
onnxruntime 1.23.2 and 1.32.0, not from the Rust path:

| Build | Download | Peak memory | Time to voice, against the speech's length |
| --- | --- | --- | --- |
| q4 | 725 MB | 1.0 GB | 0.97 to 1.2 |
| q8 | 1.12 GB | 1.1 GB | 3.6 to 4.6 |

tiny-voca, for comparison, voices about 200 times faster than real time from 27 MB.

The export cannot run in tract, the engine's ONNX runtime. Its attention and 4-bit weights use operators that only
onnxruntime has: `com.microsoft::GroupQueryAttention`, `MultiHeadAttention`, `MatMulNBits` and `GatherBlockQuantized`.

A design review (Fable, 96 points) shaped the decisions below. The points not taken are listed at the end.

## Decision

### What the user gets

- **A second voice engine, `chatterbox`, with one voice, `chatterbox:demo`.** It is the voice of the demo's sample clip.
  tiny-voca stays the default. Chatterbox is used only when `--voice chatterbox:demo`, or a saved choice, asks for it.
- **Chatterbox speaks at its own speed.** `--pace` still sets the pauses. An explicit `--speed` is refused for it, and
  `--pace` tells once that it changes only the pauses. Its voice-over and clips are written at speed 1, so the player
  and the renderer find them under any pace.
- **`mr-cast voices`** lists the engine, its download, and that it voices at about the speed of speech.
- **`mr-cast prune`** lists `cache:chatterbox`: the model, its voice and onnxruntime. It also says that clips voiced with
  Chatterbox take about as long as the video to make again.

### The voice

- **The voice ships as its conditioning, not as a clip.** The reference is fixed, so `speech_encoder`'s four outputs are
  constants: `cond_emb`, `prompt_token`, `speaker_embeddings` and `speaker_features`. They are computed once, with the
  full-precision encoder, from the demo's `2.wav` (https://storage.googleapis.com/chatterbox-demo-samples/turbo/2.wav).
  They ship in the package as `assets/chatterbox/demo.bin`, a few MB, with their shapes, dtypes and sha256 in the
  manifest.
- **What that saves:**
  - the 230 MB encoder never has to be downloaded or loaded;
  - mr-cast cannot be used to clone a voice;
  - a voice-over never depends on the demo's storage bucket.
- **`scripts/chatterbox-voice.py` makes the file**, with the source clip's sha256 and the exact steps. The user chose to
  use the demo's sample under the demo Space's MIT licence, and THIRD-PARTY-NOTICES records it.

### Downloads

- **The model:** the q4 build, the only one near real time on a CPU. It is pinned at revision
  d21799bd0354adb85e348b8a0442a8405110a2cf and is six model files plus `tokenizer.json`, 495 MB. Each file is kept only
  when its sha256 matches.
- **onnxruntime:** Microsoft's 1.23.2 release for the platform, 7 to 78 MB. It is the last release with an Intel macOS
  build, so all five platforms run the same version.
  - The archive is pinned by sha256.
  - One named member is extracted: the real library file, never a symlink. Extraction uses the system `tar`, which
    Windows 10 and later also have for zip. The extracted library is pinned by sha256 too.
  - It is kept in `~/.cache/mr-cast/chatterbox/onnxruntime-1.23.2/`, apart from the model, so a new model revision does
    not download it again.
- **tiny-voca:** the Chatterbox download also fetches tiny-voca's 27 MB, which its word times need.
- **One manifest, `shared/chatterbox.json`, holds every pin:**
  - the model revision, files, sizes and hashes;
  - per platform, the onnxruntime archive's URL and hash, the member to extract and the library's hash;
  - the voice file's shapes and hash;
  - the sampling settings and the take.

  Node imports it to download. The engine embeds it with `include_str!` to check what it loads.
- **Resuming:** a download that stops keeps its partial file and resumes with an HTTP Range request. The whole file is
  still hashed at the end. This applies to tiny-voca's files as well.

### Loading onnxruntime

- **onnxruntime is loaded at run time, not linked.** The engine uses `ort` (pinned `=2.0.0-rc.15`, with
  `default-features = false` and the features `std`, `ndarray`, `load-dynamic` and `api-17`). So:
  - there is no C or C++ build, and no prebuilt download at build time;
  - nothing is loaded unless Chatterbox speaks.
- **What `tokenizers` brings:** it is used with `default-features = false` and its pure-Rust regex, so no Oniguruma or
  esaxx C code is built.
- **The engine checks the library on every load.** The job names the cache directory, not the library, and the engine
  works out the file name for its platform. It hashes the library against the manifest before loading it, and loads it
  by absolute path. The hash pins the exact build: onnxruntime's own build string names no version (`git-branch=HEAD`),
  so it cannot be checked after loading. A mismatch is an error that names the file and says to run
  `mr-cast prune cache:chatterbox`.
- **Model files are hashed on first use in a process.** Their size is checked before every voicing, as tiny-voca's
  are.

### Speaking

- **A new crate, `engine/chatterbox`, speaks one sentence.** It covers:
  - the GPT-2 tokenizer;
  - the token loop with the KV cache, with onnxruntime's outputs fed back without copying through ndarray;
  - the decoder.

  Its surface is `Model::load`, `Model::speak` and its `Error`.
- **Sampling follows Resemble's `tts_turbo.py`:**
  - repetition penalty 1.2, then temperature 0.8, then top-k 1000, then top-p 0.95;
  - at most 1,024 tokens;
  - a SplitMix64 generator seeded from FNV-1a of the sentence and the attempt number.

  So on one machine and thread count, a sentence is said the same way each time. The decoder's own noise is not
  seedable through onnxruntime's API, so takes can differ slightly.
- **The `voice` job gains a `version` and a `speaker`** (`tiny-voca` or `chatterbox`) and puts every path in the job.
  It is read with `deny_unknown_fields`, so a mismatched engine fails instead of guessing.
- **Chatterbox clips use the same sentence splitting as tiny-voca, with its own length policy:**
  - a sentence of under three words joins the next;
  - a sentence that tiny-voca says in more than 30 s is cut shorter first;
  - tag-shaped text in square brackets is read as plain words, so `[laugh]` is never a cue.
- **Sentences are spoken one at a time.** One model already takes 1 GB, so onnxruntime uses its default threads, and
  only one Chatterbox voicing runs on the machine at a time. Another waits with the "waiting for another mr-cast" line.
- **Bad takes are caught.** A sentence whose speech lasts under 0.4 or over 2.5 times tiny-voca's reading of it is said
  again with the next seed, up to three tries, and the last try is kept. This catches the babbling, early stops and
  silence such models produce.

### Word times

- **Word times are estimated.** Chatterbox has no durations, so each sentence is first read by tiny-voca. That run is
  fast, and it happens before Chatterbox starts, never alongside it. Then:
  1. tiny-voca's word starts, from its first word to its last phone, are stretched linearly onto Chatterbox's speech.
  2. Chatterbox's speech is where its loudness first and last passes 3% of the sentence's peak, in 10 ms windows.
  3. The sentence is trimmed to that span, plus 50 ms on each side.
  4. Sentences are joined with the same breath as tiny-voca's, 0.45 s in all.
- **Sentences tiny-voca skips are skipped by Chatterbox too:** one with nothing to say, or text in another script.

## Consequences

Good:
- A much more natural voice, chosen per run, with no download or time cost to anyone who does not choose it.
- The engine stays one file per platform with no shared library. onnxruntime arrives only with the model and is checked
  every time it loads.

Bad:
- **Slow:** voicing with Chatterbox takes about as long as the video on an M1, and holds about 1 GB meanwhile.
- **Download:** about 0.5 GB of model, plus onnxruntime and tiny-voca, on first use.
- **Estimated word times:** a caption or a pen cue can land a little early or late. This has not been measured against
  a forced alignment.
- **One voice:** the demo's, in English only. No watermark is added. Resemble's Python package adds its Perth
  watermark, but its licence does not require one and its ONNX example leaves it off.
- **Binary size:** the engine binary grows by `ort`, `ndarray` and `tokenizers`. The package job reports the size per
  platform.
- **Testing:** CI builds and unit tests the new code on all five platforms, using fake models for the token loop.
  Nothing in CI speaks with the real model, which would download about 0.5 GB a run.
  `engine/chatterbox/examples/speak.rs` is the hand check, run on macOS arm64 for this change.
- **Platforms:**
  - onnxruntime on Windows needs the Visual C++ runtime; a load failure says so.
  - An x64 Node under Rosetta downloads the x86_64 build and runs several times slower.
- **One version:** the runtime stays at 1.23.2 while Intel macOS is supported. A later version needs a per-platform
  table in the manifest.

## Points from the review not taken now

- **Per-sentence caching** (a one-word edit voices the whole clip again). It is worth doing if Chatterbox is used often.
- **A tiny ONNX model run on all five platforms in CI, and a weekly job with the full model.**
- **Byte-level download progress, a free-memory check, and a fallback to tiny-voca on failure.** A failure stops
  voicing with a clear message instead.
- **Normalising code-heavy narration before the GPT-2 tokenizer.** The skill already asks for plain words.
- **Splitting `voice.rs` into one module per concern.** The Chatterbox path goes in a module of its own beside it.

## Alternatives considered

- **Make it the default:** voicing would wait about as long as the video, on every machine.
- **Link onnxruntime statically** (`ort` with `download-binaries`): adds tens of MB to every platform's binary for
  everyone.
- **Re-export the model with standard ONNX operators for tract:** unproven, and tract runs a 350M-parameter model much
  slower than onnxruntime.
- **Run it in Node with onnxruntime-node:** the dependency ADR 46 removed to save about 740 MB of install.
- **Spread words evenly over each sentence**, which the player already does without `times`: no tiny-voca run, but
  every word gets the same length.
- **q8:** four times slower than real time.
