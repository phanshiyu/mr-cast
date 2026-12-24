# Architecture decision records

Each file records one significant decision about mr-cast: its context, the decision, its good and bad consequences,
and the alternatives considered. The format is Michael Nygard's lightweight ADR.

Record a new decision as the next numbered file, `NNNN-short-title.md`, before or with the change that makes it. Do not
rewrite an accepted ADR: write a new one and mark the old one "Superseded by NNNN".

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-local-cli-skill-remotion-kokoro.md) | A local CLI and a Claude Code skill, rendered with Remotion and voiced with Kokoro | Accepted; voice superseded by 0023 |
| [0002](0002-storyboard-json-checked-by-validate.md) | The storyboard is JSON written by the agent and checked by `mr-cast validate` | Accepted; schema delivery superseded by 0015 |
| [0003](0003-diagrams-first-teaching-order.md) | Diagrams before code, top-down, in a teaching arc and the reviewer's order | Superseded by 0019 |
| [0004](0004-plan-page.md) | A plan page of topics, with guarded writes and an explicit record of what was built | Accepted |
| [0005](0005-quick-mode.md) | Quick mode: no questions, 1 to 3 scenes, a separate quick run | Accepted; warnings superseded by 0019; the intent scene by 0026 |
| [0006](0006-play-at-once-voice-in-background.md) | Play at once and voice in the background | Superseded by 0007 |
| [0007](0007-open-page-when-voice-ready.md) | Open the page only when the voice is ready | Accepted |
| [0008](0008-preread-audience.md) | A pre-read audience: no code on screen, then the order to read it in | Accepted; advice superseded by 0019 |
| [0009](0009-highlight-check.md) | The lit part matches the words: a linter plus one fresh audit subagent | Accepted; audit superseded by 0019 |
| [0010](0010-primitive-picker.md) | A primitive picker: one hidden skill, an index by kind of idea, one file per scene | Superseded by 0016, then 0019 |
| [0011](0011-deterministic-prune.md) | Pruning is decided by the CLI; the agent never deletes by hand | Accepted |
| [0012](0012-publish-from-ci.md) | Publish to npm only from CI, with trusted publishing | Accepted; amended by 0041 |
| [0013](0013-evaluation-harness.md) | Evaluate skill changes with blind graded reviewers, in isolated config | Accepted |
| [0014](0014-article-first-pipeline.md) | Article first: write a teaching article, test it with a reader, then adapt it | Superseded by 0019 |
| [0015](0015-skill-restructure.md) | Restructure the skill: schema out, branches into references, checks into the CLI | Accepted; references superseded by 0019 |
| [0016](0016-picker-as-references.md) | The primitive picker lives in the mr-cast skill's references, not in a skill of its own | Superseded by 0019 |
| [0017](0017-article-shape.md) | The article's shape: claim headings with ids, questions with answers, and scenes that name their section | Superseded by 0019 |
| [0018](0018-validate-hook.md) | A PostToolUse hook in the skill runs the checks after every write | Accepted; article part superseded by 0019 |
| [0019](0019-tools-not-opinions.md) | Tools, not opinions: the skill and `validate` give the model tools and leave the teaching to it | Accepted; the 10-test-case warning superseded by 0024; the intent scene by 0026; the example index amended by 0034 |
| [0020](0020-stepped-scene-additions-and-svg.md) | Callout, tint, growing diagrams, several arrays, changing tables, and an svg scene | Accepted |
| [0021](0021-example-videos-as-release-assets.md) | Example videos are rendered in CI and attached to the GitHub release; stills are committed | Accepted; the single job superseded by 0022 |
| [0022](0022-shard-the-example-renders.md) | Render the examples on six runners from their meta.json flags, and keep the release a draft until all finish | Accepted; amended: a draft is finished by a rerun, renders run read-only |
| [0023](0023-kitten-tts-default-voice-engine.md) | Kitten TTS is the default voice engine, and Kokoro stays as an option | Accepted; engine choice superseded by 0046 |
| [0024](0024-tests-scene-as-behaviour-matrix.md) | The tests scene is a behaviour matrix of situations, promised outcomes and the tests that check them | Accepted |
| [0025](0025-ink-board.md) | Ink: a step's `draw` stays on the board until a step erases it, timed to the words and placed clear of the scene | Accepted |
| [0026](0026-text-scene.md) | A text scene whose lead field says how it is drawn, with intent as its alias | Accepted |
| [0027](0027-process-registry.md) | Running processes record themselves; `ps` lists them, `stop` stops them, and an idle server exits by itself | Accepted |
| [0028](0028-camera-and-svg-motion.md) | A step camera on every scene with refs, and move, trace, morph and flow on svg | Accepted; amended by 0033 and 0034 |
| [0029](0029-plot-scene.md) | A plot scene: numeric axes, parts placed by expressions in parameters, and steps that set and trace | Accepted; amended by 0033, 0034 and 0035 |
| [0030](0030-map-scene.md) | A map scene on a bundled Natural Earth outline, with views, great-circle routes and traces on steps | Accepted; amended by 0033 and 0035 |
| [0031](0031-chart-and-code-motion.md) | Chart steps set values that move and sort bars into a race, with pies, donuts and stacks; code steps type their lines and print output beside them | Accepted |
| [0032](0032-images.md) | Pictures in an image scene and compare cells, from local copies that validate makes of files and URLs | Accepted; amended by 0035 |
| [0033](0033-one-trace-camera-and-ink-across-scenes.md) | One trace across svg, plot and map; the camera on the new scenes, a map's being its view; ink that follows its parts | Accepted |
| [0034](0034-fixes-from-the-worked-examples.md) | What ten worked examples changed: traced plot parts start undrawn, moves span words, tspan boxes, chart prefix, and nine more fixes | Accepted |
| [0035](0035-bounds-from-the-0.28-review.md) | Bounds from the 0.28 review: picture downloads from public hosts only, finite expressions, and a world outline loaded on demand | Accepted |
| [0036](0036-biome-and-fallow.md) | Biome lints and formats, and fallow finds unused code, both in `pnpm check` and CI | Accepted |
| [0037](0037-reviewer-brief.md) | A brief for the reviewer: six questions, a change map from git, and answers in the storyboard that `validate` checks | Accepted; amended by 0038; a decision carries its source (2026-11-15) |
| [0038](0038-facts-about-the-mix.md) | Facts about the mix of scenes, and what the hook says on success | Proposed |
| [0039](0039-parts-as-a-map.md) | The parts of a change drawn as a map: what each part does, how parts link, and which hold a place to check | Accepted |
| [0040](0040-advisories-do-not-block-their-fix.md) | An advisory on main must not block the pull request that fixes it: audits compare with the base, and main is audited on a schedule | Accepted |
| [0041](0041-release-dependency-updates-from-ci.md) | Release dependency updates from CI when a shipped package changed, without a manual step | Accepted |
| [0042](0042-rust-engine.md) | Draw and encode videos with a Rust engine, not Remotion | Accepted; amended by 0043 |
| [0043](0043-engine-ships-in-the-package.md) | Ship the engine inside the one npm package, and switch to it before every scene is ported | Accepted; its ffmpeg part superseded by 0044 |
| [0044](0044-encode-in-the-engine.md) | The engine encodes the MP4 itself (OpenH264, FDK AAC, its own MP4 writer), with no ffmpeg | Accepted |
| [0045](0045-draw-svg-diagrams-with-resvg-and-merman.md) | Draw the svg, map and mermaid scenes with resvg, and mermaid with merman | Accepted |
| [0046](0046-tiny-voca-voice.md) | Voice with tiny-voca in the engine (dizione ported to Rust, the model in tract), and drop Kitten and Kokoro | Accepted |
| [0047](0047-easy-to-follow-explainers.md) | Pictures that carry across scenes, warnings for what makes a video hard to follow, and a voice paced like someone explaining | Accepted |
| [0048](0048-a-hand-drawn-board-look.md) | A hand-drawn board look: two colours, lettered titles, wavering lines | Accepted; amended by 0057 |
| [0049](0049-everything-drawn-on-the-board.md) | On the board, everything is drawn on the picture: a warning for card scenes, no pencil, hatching and two passes, quieter captions | Accepted; amended by 0057 |
| [0050](0050-the-board-by-default-for-explanations.md) | The board is the default for explanations, with lighter hatching and the worked examples redrawn | Accepted |
| [0051](0051-architecture-contract-checked-by-driftwall.md) | The architecture is a contract that driftwall checks: stacks, layers and parts in `architecture.mmd`, in `pnpm check` | Accepted |
| [0052](0052-board-chart-slices-get-shades.md) | On the board, a chart's slices get eight shades of the board's colours, so neighbours differ | Accepted |
| [0053](0053-ci-builds-each-output-once.md) | CI builds the engine and the player once per run, and reuses them while their sources are unchanged | Accepted |
| [0054](0054-every-video-is-drawn-step-by-step.md) | Every video is drawn by hand, step by step, unless the user asks for slides | Accepted |
| [0055](0055-chatterbox-turbo-voice-option.md) | Chatterbox Turbo as a second voice, run by onnxruntime that is downloaded with it | Accepted |
| [0056](0056-supply-chain-rules.md) | Wait a week for a release, ship users the tree CI tested, and publish from a job that runs nothing else | Accepted |
| [0057](0057-one-hand-one-pen.md) | On the board, one hand draws every outline and card border, notes keep clear, and `validate` reports what cannot be read | Accepted |
| [0058](0058-card-scenes-drawn-by-the-same-hand.md) | On the board, card scenes' lines are drawn by the pen, their data is shaded, and each card is laid out to read small | Accepted |
