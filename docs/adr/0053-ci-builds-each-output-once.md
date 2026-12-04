# 53. CI builds the engine and the player once per run, and reuses them while their sources are unchanged

- Status: Accepted
- Date: 2026-12-02

## Context

A pull request that changed nothing under `engine/` still took about 10 minutes in CI, and one that did took 11 to 21.
Timing every step showed that most of that was the same outputs being built again:

- **The Linux engine was built three times:** by the two render jobs and by the package job. The package job's Rust
  cache was saved by pushes to main, which build the release profile, so on a pull request its ci profile build always
  started cold (6 to 7 minutes).
- **The player's wasm was built three times:** by the build job, by each render job's `pnpm build`, and by the package
  job's prepack, and the rust job built it a fourth time.
- **`wasm-bindgen-cli` was compiled from source** in every job that built the wasm, about 70 seconds each time.

## Decision

- **One job builds the Linux engine (ci profile) and one builds the player (`dist`).** They hand them to the render and
  package jobs as artifacts, so the smoke test and the installed package run the very files this run built.
- **Both are cached by the hash of what they are built from:** everything under `engine/` (sources, data, fonts,
  `Cargo.lock`, profiles) and `rust-toolchain.toml`, plus `scripts/build-wasm.mjs` for the wasm. A run whose hash
  matches reuses the output; any change rebuilds it in that run, so the check that it builds is never skipped. Nothing
  outside those paths goes into either build (the engine embeds only files under `engine/`). A `v1` in each key is
  bumped when the build command changes.
- **The package job packs with `--ignore-scripts`.** Prepack is the typecheck and the build, which the typecheck and
  build jobs already run. A push to main still packs the release build, as before.
- **The rust job no longer builds the wasm**, since the build job rebuilds it whenever anything under `engine/` changes.
- **`wasm-bindgen-cli` is cached by its pinned version**, and the rust action skips the install when that version is
  already there.

These caches are content-addressed, so they cannot serve an output that does not match the sources. Like the other CI
caches, a pull request's cache is visible only to that pull request; `publish.yml` still restores no cache (ADR 41).

## Consequences

- A pull request that touches no Rust no longer compiles any Rust, and one that does compiles the Linux engine and the
  wasm once each.
- The prepack script is no longer run in CI; `publish.yml` still runs it when it packs a release.
