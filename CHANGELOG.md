# Changelog

## 0.37.0

**The player stays sharp.** It used to drop to half size within seconds of playing. It now draws at full size, and a heavy scene shows fewer frames instead.

**The player and the plan page take the board's look,** so the page and the video read as one. On a phone the chapters sit right under the video.

**Small filled dots are solid again.** Points in a drawing, such as places on a map, had been hatched until they almost vanished.

The example drawings have larger labels and tidier notes.

## 0.36.0

**Videos look drawn by one hand.** Boxes, circles, arrows and card borders are all drawn with the same pen, and a finished shape holds still.
- Charts, pies and grids are shaded with pen strokes. The glow, gradients and navy panels are gone (ADR 57, 58).
- Titles are in chalk, captions are brighter, and small labels and dimmed parts are easier to read.
- Notes find a free spot beside the drawing. `validate` warns when one still covers something, or when a label is too small.
- Short content is laid out larger, long state chains fold into two rows, and a change shown by part lists its files in readable text.
- The plain look (`"look": "plain"`) is unchanged, and rendering takes about as long as before.

## 0.35.1

**Security updates.** Update if you use mr-cast.
- tract, the library that runs the tiny-voca voice, moves to 0.23.12, which fixes five security advisories published on 21 December. They need a tampered voice model, and mr-cast only loads the one it has checked by hash.
- Four Rust crates whose versions had been withdrawn are replaced, and the npm packages that ship with mr-cast are up to date.

**`npm install` gets the versions we tested.** The package now carries the exact version of everything it depends on. Before, a new install could pick up a release published minutes earlier. pnpm and yarn follow this only for direct dependencies.

**esbuild is no longer installed with mr-cast.** What it built on your machine is now built before the package ships.

## 0.35.0

**A second voice: Chatterbox Turbo.** `--voice chatterbox:demo` speaks with Resemble AI's Chatterbox Turbo, in the voice of its demo. It sounds much more natural than tiny-voca, which stays the default.
- Voicing takes about as long as the video plays, and holds about 1 GB of memory meanwhile.
- Its first use downloads about 0.5 GB: the model and onnxruntime.
- Captions and pen cues follow its words less exactly.
- `--pace` changes only its pauses (ADR 0055).

**Downloads resume.** A voice model download that stops keeps what arrived, and the next one asks for the rest.

**`--engine` alone picks that engine's default voice**, rather than always tiny-voca's.

## 0.34.0

**Every video is drawn by hand, step by step.** A video of a branch is now drawn like an explanation: one picture that appears stroke by stroke as the voice explains it, beside the real code, files and tests. You no longer have to ask for it. Ask for slides or a plain look, or set `"look": "plain"`, to turn it off. The branch, pre-read and review examples are redrawn (ADR 0054).

## 0.33.3

Dependency updates. CI released this version because a package that ships with mr-cast changed.

- `dompurify` 3.4.18 to 3.5.0
- `elkjs` 0.12.1 to 0.12.2
- `lucide-react` 1.77.0 to 1.83.0
- `tinyexec` 1.3.1 to 1.4.0

## 0.33.2

Dependency updates. CI released this version because a package that ships with mr-cast changed.

- `lucide-react` 1.74.0 to 1.77.0

## 0.33.1

**Drawings with a lit part render many times faster.** A glow blurred the whole drawing for each lit part, and under a camera's zoom many frames' worth of it; it now blurs only the part around what glows that is on screen. The camera and motion demos render in under a minute instead of 10 and 6, and the release's example videos no longer time out.

## 0.33.0

**Explanations are drawn on the board by default.** An explanation with no `look` is drawn by hand on the board; `"look": "plain"` turns it off. Videos of a branch stay plain unless they set `"look": "board"`. The worked examples are redrawn on the board (ADR 0050).

**Labels inside a coloured box are readable on the board.** The hatching is thinner, further apart and fainter.

**A picture keeps what was moved.** When the next scene draws the same picture, a part the scene before moved, reshaped or relabelled stays as it ended instead of jumping back, and can be moved on from there. The warning about parts jumping back is gone.

**Ink, tint and focus land on one word of a sentence.** In svg scenes, a circle, underline or note on a `<tspan>` was missing from the video; it now marks that word, a tint colours just it, and a focus lights it while the rest of the sentence dims.

**Every character in a drawing's text shows.** Symbols the lettering lacks, such as `∞ π → ⋮`, subscripts and superscripts (`₂ ²⁵⁶ ᵏ`), are drawn from a font that has them, one character at a time, instead of as empty boxes or by switching the whole line to another font.

**A cross or strike on a line marks the line, not its whole box.** On an svg line, curve or arrow, `cross` draws a small X at the middle of the line and `strike` a short slash across it there; boxes and shapes are crossed out as before.

## 0.32.0

**Videos are paced like someone explaining.** The voice is a little slower and takes a breath between sentences, and the long silences between steps are gone: measured against hand-made explainers, mr-cast spoke faster and then sat silent for 1.7 s at every step. Videos voiced before are voiced again the first time (ADR 0047).

**One picture can stay on screen across scenes.** Name a drawing in the storyboard's `pictures` and draw it with `"picture"` in svg scenes: scenes in a row on it no longer cut, and each starts where the last ended. Parts a step shows draw on like a pen stroke, at the word that names them.

**`validate` warns about what makes a video hard to follow**: a title that names a topic instead of making a point, a step that changes nothing on screen, more than about eight seconds of words over a still picture, an explanation with no picture that comes back, and colours with no stated meaning (say them in `tones`). `"illustrative": true` marks a sketch.

**A hand-drawn look.** `"look": "board"` draws a video by hand on a dark board: titles lettered on in orange, green for what is normal and orange for the problem, svg pictures drawn on line by line with slightly wavering lines (ADR 0048).

**On the board, everything is drawn.** `validate` warns about scenes on the board that are not pictures (a table, a chart, a list; real commands and code keep their scenes), colours are hatched rather than painted, lines are drawn twice by a visible hand, and the captions are quieter. A longer explanation without the board look, and handwriting that the scene ends before the pen finishes, are warned about (ADR 0049).

**svg scenes render far faster.** A frame with a lit shape took seconds; it now takes milliseconds.

## 0.31.0

**A new voice that is much faster and much smaller.** mr-cast now speaks with tiny-voca, a small voice model that runs inside mr-cast's own renderer. Voicing the demo takes about 1.5 seconds instead of 32, the first voice-over downloads about 27 MB instead of 82, and installing mr-cast takes about 270 MB of disk instead of 1 GB. There are two voices, male (`tiny-voca:m2`, the default) and female (`tiny-voca:f2`), both American English (ADR 0046).

**Subtitles light each word as it is said**, and pen marks timed to a word start on it, instead of words being spread evenly over each sentence.

**Kitten and Kokoro are gone, and their many voices with them.** If you chose one of their voices, such as `kitten:luna` or `af_heart`, mr-cast uses the closest new voice and says so; nothing fails. Videos you voiced before are voiced again the first time. `mr-cast prune` lists the old voice models (`cache:kitten`, `cache:models`) so you can delete them.

## 0.30.0

**Videos render about 18 times faster, with no browser and no ffmpeg.** mr-cast now draws and encodes every frame itself, with a renderer written in Rust, instead of opening Chrome for each frame. The 7.5-minute demo took 189 seconds to render before and takes about 11 now on the same laptop. Every kind of scene looks as it did. The MP4 holds the voice and the chapter markers as before, and frames that do not change are stored once, so files are smaller: the silent demo is 10.6 MB instead of 13.7 MB.

**Nothing is downloaded on the first render any more.** Chrome (about 580 MB) is gone, and so is the player bundle each render built first. mr-cast also needs no ffmpeg, and nothing runs when it installs, so npm versions that block install scripts work too. `mr-cast prune` still lists the Chrome and player bundle folders older versions left, so you can delete them.

**The player in the browser draws with the same renderer**, so what you watch is what the MP4 shows. It keeps its controls, speeds, chapters, keys and the voice-over in step with the picture, and draws sharp on any screen. Mermaid diagrams draw in the MP4 and stills; the browser player shows a card in their place.

**Symbols the main fonts lack, such as ∞, π and ⌊ ⌋, now draw** from bundled fallback fonts instead of blank spaces.

Also: `MR_CAST_RENDERER` no longer does anything, and `MR_CAST_CFR=1` writes every frame instead of storing unchanged ones once.

## 0.29.0

A video of a branch now answers the six questions a reviewer has. mr-cast reads the facts a diff does not show, Claude writes the answers in the storyboard, and `validate` says which are missing. Nothing about the order, the scene types or the length of a video is set. Storyboards from 0.28 still validate and render: every new check is a warning (ADR 0037 and ADR 0038).

**The six questions and the `brief`.** Why the change exists, one case before and after, the idea and the decisions, the parts, the proof and what to check first.

- **`brief` and `answers`.** A branch storyboard holds a `brief` of short answers, each with where it comes from (the description, a commit, the code, a test, or "unknown" when nothing says). A scene's `answers` says which questions it tells.
- **`validate` and `outline`** print `brief:` with the answers and `scenes:` with the count of each scene type, and warn about a missing answer, a place that does not exist, a hunk in no part, a core part no scene shows, changed tests with none named on screen, a before and after that is only spoken, a run of 4 or more scenes of one type, a flow `payload` that is a sentence, a diagram that repeats an earlier one, and lines of a code scene that never come into view. The hook prints the two lines when a write passes.
- **`guide.md`** is written beside the storyboard: the six answers, the parts with their files, the places to open first and the questions for the author. `render --out` copies it beside the MP4.
- **The player** has a guide panel that lists the questions with their answers, jumps to the scene that tells each, and lists the places to open first. The `G` key shows or hides it. The sidebar labels each chapter with the question it answers.

**A change map.** `extract` prints, and writes to `map.json`, what the author said in each commit and in `--description <file>`, the files by kind with changed code apart from new files, which test covers which file and the test names it adds, and where changed names are used elsewhere. `mr-cast map` prints it again, and `mr-cast hunk <id>...` prints hunks in full when a large diff gets a short index.

**Scenes that show the answers.**

- **`compare`** cells can show real lines of a hunk, and `"mode": "options"` sets a decision against the way not taken.
- **`flow`** steps can show real code in place of a `payload`.
- **`files`** takes `parts`, grouping files by what they are for, and `"parts": "brief"` reads them from the brief.
- **`reading`** works in any branch video: with no items it draws the brief's check list, and an item can say why it matters.

**The demo** `examples/demo` is written the new way, with a `brief`, a `map.json` and each of these scenes.

**Evidence.** Three baseline videos made with 0.28 were rated by blind viewers 4 of 5 for ease and 2 of 5 for readiness to approve or reject, and in all three "how do we know it works" was not shown. Before the fields were built, eight reviewer needs were tried on today's scenes. The six questions come from those findings (ADR 0037).

**Measured after.** Six videos of the same three branches, two writers each, were made with this skill and graded the same way: a blind viewer answered eight understanding questions from the stills and narration, and a critic with the code graded the answers (`quality/understanding.md`, `quality/critic.md`).

| | 0.28 (3 videos) | This version (6 videos) |
| --- | --- | --- |
| Viewer answers correct | 15 of 21 | 36 of 42 |
| Reviewer questions answered well | 7 of 18 | 23 of 36 |
| Reviewer questions not answered | 5 of 18 | 2 of 36 |
| Claims the code contradicts, per video | 1.3 | 1.0 |

- **The two questions still unanswered are both "why",** on branches whose commits give no reason. Pass `--description` with the merge request's text.
- **Viewers' own readiness ratings barely moved** (2 of 5, then 2.3), so the critic's grades are the measure.
- **Two of the six contradicted claims were mr-cast's own:** the tests footer counted `describe` groups as tests. That is fixed here, as is a case that showed a test's settings as the code's defaults.
- **The samples are small and writers vary.** One of the six videos scored below its baseline.

**Also in this version, from what the writers ran into.**

- **`still --sheet`** writes one image of every scene, so a writer can check the whole video at a glance.
- **`validate`** prints `core on screen:` with how many changed lines of each core part the video shows, and warns when a tests scene names none of the tests a branch adds, when a file is called untested that a changed test names, and when lines of a code scene never come into view.
- **A decision carries its source,** so a way not taken that nobody names is labelled as the writer's own.
- **The parts map** draws each part as a card with what it does, what it builds on and what to check in it.
- **`schema <type>`** prints that scene's own fields and names the shared types, where it used to repeat them all.

**Upgrading from 0.28.** A storyboard written for 0.28 validates and draws as before. A branch storyboard with no `brief` gets one new warning that names the six questions, and nothing fails for lacking it. `mr-cast voices --sample` without `--out` now writes into a new temporary folder and prints the path, where it wrote `/tmp/mr-cast-sample-<voice>.wav`. Run `mr-cast install-skill` after upgrading, so Claude Code gets the new skill.

**Security and dependencies.**

- **Downloads are checked before they are kept.** The update check keeps only a version number, a voice file must be the size and the kind of numbers a voice file holds, and a picture URL is sent without any credentials written in it.
- **Files are opened once.** Reading a picture, `images.json` and git's exclude file no longer checks a path and then opens it, so the file cannot change in between.
- **Dependencies are current,** which clears the advisories in `zod` (through Remotion) and `fast-uri`: Remotion 4.0.543, `@huggingface/transformers` 4.3.2, `onnxruntime-node` 1.31.1 and the rest. Node 26 is the version mr-cast is developed and tested on; it still runs on Node 22.12 and newer.
- **Later dependency updates release by themselves** as patch versions when a package that ships with mr-cast changes (ADR 0041).

## 0.28.0

Motion, three new scenes and ten new worked examples. Any stepped scene can zoom and pan with a step's `camera`, svg shapes move, trace and morph, charts move and sort into races, and code types itself beside its output. A `plot` scene draws numeric axes whose curves reshape, a `map` scene draws countries, places and routes on a real world map, and an `image` scene shows a photo or screenshot. Most storyboards written for 0.27 validate and draw as before; **Upgrading from 0.27** below lists the three changes that can fail one or move its text, and the fixes list four small changes to how some scenes look.

**Upgrading from 0.27.**

- **Ink on an svg element with nothing drawn is an error.** A `draw` that names an empty `<g>`, a gradient or `<stop>`, or a `<use>` drew nothing in 0.27 and passed `validate`. It now fails, naming the element, so the ink is not silently missing. Name a shape, a text or a tspan, or a group with one in it.
- **The space between two `<tspan>`s is kept.** `<tspan>a</tspan> <tspan>b</tspan>` read "ab" in 0.27 and reads "a b" now, so such a line is wider by a space for each gap, and the fit and small-text checks measure it that way.
- **A table step that names its row with the older `row` key lights that row.** In 0.27 a table step with `row` and no `focus` ignored the key and lit what the step changed. The key now works as `focus` does on a table, as it always did on the other scenes that take older focus keys.

**A camera on every stepped scene.** A step's `camera` zooms and pans to what it names, a ref, a list of refs or `{ "on": refs, "zoom": 3 }`, and `"all"` pulls back to the whole scene (ADR 0028).

- **It works on every scene whose steps take refs but the map, and on code.** A map's camera is its `view`, which zooms the geography and keeps labels their size. The view eases there as the step starts and follows its refs when a later step moves them, such as a pointer sliding along an array. Without `zoom` it fits the refs with a margin, enlarged at most 6 times; `zoom` runs from 1 to 40, and the view never shows past the scene or shrinks it. Ink and pen marks move with the content.
- **`validate`** fails on a ref that names nothing, a zoom outside 1 to 40, an empty list, `"all"` in a list, an unknown field and a camera on a flow scene, and warns when a shot leaves a lit ref out of view. On an svg scene the small-text warning counts the zoom in every state a text is shown in, so detail text can be hidden until the camera zooms in on it. A state step that only moves the camera needs no `focus`.
- er, files, layers and timeline scenes now give their boxes to `validate`, so the ink check for text written `at` a point covers them too.

**Motion on svg.** An svg step can `move` elements by `translate`, `rotate` and `scale`, `trace` lines on from their start, timed to words of its `say`, and `morph` a path into the shape of another path; `class="flow"` marches dashes along a line, as a graph edge's do (ADR 0028).

- A move goes outside the element's own transform and tweens function by function, so a needle turns about its pivot; `""` puts it back. A trace shows a hidden line and draws it at about 40 px a frame. A morph turns both paths into cubic curves and splits the shorter until they pair, so a circle of arcs becomes a square of lines; naming a path after itself restores it.
- `validate` fails on a move of the root or with another function, a trace of something with no line or with a `when` the step does not say, a morph to or from anything but a path or between paths with a different number of outlines, and trace or morph on another scene type. A hidden path a morph borrows its shape from is not reported as never drawn.
- Demos: `examples/primitives/motion` proves a² + b² = c² by sliding four triangles, and fills a tank; `examples/primitives/camera` zooms into a cell and follows a search. References: `camera.md` and `motion.md`.
- Storyboards without a camera or motion render as in 0.27, apart from the fixes below.

**A `plot` scene.** Numeric axes with lines, curves, data, points, arrows and shaded areas, whose numbers can be expressions in named parameters that steps change, so a curve reshapes and a point moves (ADR 0029).

- **Axes.** `x` and `y` take `from`, `to`, `label`, `ticks` (a step, a list, or `"pi"` for π/2, π, 3π/2), `log`, `grid`, and a `prefix` or `suffix` such as `"$"`; tick numbers from ten thousand read as `20k`. `equal: true` gives both axes one unit, so a circle is round. Without `y` the scene is a number line.
- **Parts.** `functions` (y in x, or a curve with x and y in t), `series` of `[x, y]` points as a line, dots or both, `points` with a label `side` and `guides` to the axes, `vectors`, and `areas` `under` a line or `between` two. Each has an id, a `label`, a `tone` and `hidden`.
- **Expressions.** Numbers, names, `+ - * / ^`, unary minus, `pi`, `e`, `sin cos tan asin acos atan exp log ln log10 sqrt abs sign floor ceil round mod min max`, and `sum(k, from, to, term)`. They are parsed by `shared/expr.mjs` and evaluated from the tree, never run as code, and read only the scene's `params` and x or t. A label shows a value with `{expr}` or `{expr:0}`.
- **Steps.** `set` changes parameters and every part that reads one moves through the values between; a sum's bound between two whole numbers adds its last term in part, so terms grow in. `trace` draws a line on across the step's words and moves the step's parameters with it, so a marker rides the line. `when` starts a step's changes at a cue word. `show`, `hide`, `tint`, `focus`, `callout` and ink work as on the other stepped scenes; a parameter's name lights the parts that read it.
- **`validate`** fails on an expression that does not parse, at its column, on a name that is no parameter, on a trace of a point and on a `when` the step never says. It draws every step and warns on a line with no value in its range, a part off the plot, labels that overlap each other or the axis text or run off the stage, and tick labels that overlap. The highlight check reads part labels, and `mr-cast steps` lists what each step sets and traces.
- **The demo,** `examples/primitives/plot/`, builds a square wave from 1, 3, 5 and 15 sine waves and then traces $10,000 at 7% against 3% inflation, with every number computed and checked in its `generate.mjs`.

**A `map` scene.** A real world map for where things are and how they move: countries filled as the voice names them, borders drawn on, and routes that grow from origin to destination (ADR 0030).

- **The outline.** Natural Earth 5.1.2's admin-0 countries, public domain, bundled at 1:110m (82 KB) and 1:50m simplified to 0.02° (329 KB) by `scripts/world-data.mjs`. The scene draws 1:50m when a view zooms in or names a country too small for 1:110m, such as Singapore. Nothing is fetched at runtime; `d3-geo` 3.1.1 projects it.
- **What goes on it.** Countries by ISO 3166-1 alpha-3 code or name; `places` at `[lat, lng]` or on a country's label point; `routes` through place ids or points, each leg a great circle; `lines` along a parallel or meridian between two longitudes or latitudes; `regions` from an outline or a group of countries. `projection` is `equal-earth`, `natural-earth` or `mercator`.
- **Steps.** `view` moves the camera to `"world"`, a box, or round some refs, along a smooth zoom that pulls out and back in on long moves. `trace` draws a route or line on from its first stop, arriving when the step's words end or at its `when` words. `show`, `hide`, `tint`, `set` (a label) and `callout` work as on the other stepped scenes, and ink draws on a map like any other.
- **`validate`** fails on an unknown country (suggesting the code), a point out of range (naming a `[lng, lat]` swap), a route stop that is no place, an id named like a country, and a `when` the say lacks. It warns when labels overlap or run off the stage at a step's view, when a step lights something its view leaves off screen, and when a view is narrower than 0.5°. The highlight check reads map scenes, countries by name included.
- `examples/primitives/map` flies Singapore to London on the great circle, then traces the 49th parallel from the Lake of the Woods to the coast and zooms on Point Roberts, with its facts and sources in its `generate.mjs`.

**Charts that move.** A chart step's `set` gives new values, a series by name or one value `"series@label"`, and the bars, points and slices move to them as the step starts while the printed values count. `sort` orders bars and slices by value, on the scene or per step, and bars that change places slide past each other, so `horizontal` bars with a `callout` for the year make a bar chart race. New `kind`s `pie` and `donut` draw one series as slices with a legend of values and shares, and `stacked` stacks bar series with each stack's total above it. Chart scenes take a `callout`. Existing charts render as in 0.27 apart from the legend's unit, which the fixes below drop (ADR 0031).

- **`validate`** fails on a set that names no series or value, a series set with the wrong number of values, a negative bar or slice, a pie or donut with other than one series or with every slice 0 at a step, `horizontal`, `stacked` or `sort` on a line, an `annotation` on a horizontal chart or a pie, and `show` or `hide` on a chart. It warns past 8 slices, and on value labels that run together in any step's values.
- A chart step with no `focus` lights what it sets. `mr-cast steps` lists each step's new values and sorting.

**Code that types itself.** `typing: true` on a code scene types each step's lines in behind a cursor over its `say`; lines no step names are there from the start, and removed lines are not drawn, so a diff hunk shows its new code being written. A step's `output` prints into a terminal-like pane beside the code, at the words of `outputWhen` or once the step is typed, and `outputTitle` names the pane. Existing code scenes render pixel for pixel as in 0.27 (ADR 0031).

**Pictures.** A new `image` scene shows a photo, screenshot or figure, and a compare cell can be `{ "image": ... }` (ADR 0032).

- **Sources.** `src` is a path relative to the run directory or the repository, or an http(s) URL. `validate` copies a local file into the run's `images/` folder by its content hash, or downloads a URL there once by the URL's hash, and writes `images.json`. The player serves only those copies and renders read only them, so nothing loads from the network at play or render time. The validate hook downloads nothing.
- **Checks.** A picture must be a PNG, JPEG, WebP or GIF file of up to 10 MB, checked by its first bytes and, for a URL, by the server's content type too. SVG files are refused because they can carry scripts. `validate` fails on a missing file, a file outside the run directory and the repository, a file of the wrong type, an oversized one, and a URL it cannot download, with the reason. It warns when a picture is drawn more than twice its own size.
- **The scene.** `fit` (`contain` or `cover`), a `caption`, a `credit`, `kenBurns` for a slow pan and zoom between two regions or boxes, and `regions` as fractional boxes that steps light, ink draws on, and the highlight check reads by `label`.
- mr-cast does not make or change pictures; it shows the file given, and whoever makes the video owns the right to use it.

New demos: `examples/primitives/chart-motion`, `examples/primitives/code-typing` and `examples/primitives/image`, whose pictures its own `make-pictures.mjs` draws.

**The new parts work together.**

- **One `trace`.** svg, plot and map steps trace the same way: an entry is an id, or `{ "ref": id, "when": words of the say }` on svg and map; a plot's entries are ids, timed by the step's own `when`. On svg the words are where the line starts drawing, and on a map where the route arrives. `validate` reports a trace the same way on each, and on any other scene says which scenes take it.
- **The camera on the new scenes.** Plot, chart (every kind) and image steps take `camera`. A `camera` on a map step is refused with a pointer to `view`, and one on a picture with `kenBurns` is refused, since the picture already moves. Chart boxes now reach `validate`, so it warns when a camera crops a lit bar or slice, and the soft-picture warning counts how close a pan, zoom or camera brings the picture.
- **Ink follows what it marks.** A circle round a bar slides with the bar when a sort moves it, and ink on a plot point, a moved svg shape or a map place moves with it as each later step settles.

**Ten new worked examples, beyond software.** `math/fourier` (a square wave from sine waves), `money/compound-interest` (the rule of 72 against inflation), `science/gps-relativity`, `science/mrna-vaccine`, `tech/docker-100s`, `hardware/cpu-adder`, `geography/49th-parallel`, `product/raspberry-pi` (Pi 5 against Pi 4), `cooking/bread` (baker's percentages) and `language/ser-estar`. Each `generate.mjs` computes and checks its numbers and names its sources. The gallery groups the examples by subject, and the skill lists all twenty-one in `references/examples.md` with the scenes each uses, so SKILL.md stays inside its budget (ADR 0034).

**Bounds from the review** (ADR 0035). Each has a test that fails without it.

- **Picture URLs download from public hosts only.** `validate` resolves the host and refuses a URL when any of its addresses is loopback, private, link-local (such as 169.254.169.254), ULA, `0.0.0.0`, `::` or another reserved block, IPv4-mapped forms included. It connects to the address it checked, follows at most 5 redirects and checks each again. A local path that is a link leading out of the run directory and the repository is refused. A server may send a picture as `application/octet-stream`, `binary/octet-stream` or `image/jpg`, since the first bytes decide its type. `MR_CAST_IMAGES_ALLOW_LOOPBACK=1` is a testing switch for mr-cast's own tests (docs/cli.md).
- **Plot expressions are finite.** Parentheses, minus signs, powers and calls nest at most 200 deep, a parse error at the column. Sums whose bounds are numbers add at most 10,000 terms at a point, nested ones multiplied, or the expression does not parse; every value draws its sums from one budget of 100,000 terms, past which it is empty and `validate` says the line ran out of terms. A 200,000-term `+` chain computes instead of overflowing the stack.
- **A route leg between opposite points of the globe fails** `validate`, naming the stop, since every great circle joins them; a stop between them picks the way.
- **Names such as `constructor`, `toString` and `__proto__`** as a scene type, a projection, a move's function or a palette colour are reported as unknown; `validate` threw on some and accepted others.
- **The world outline loads only for a storyboard with a map.** The player's main chunk is 417 kB smaller (2,408 to 1,992 kB, 770 to 611 kB gzipped); a map fetches the outline as two chunks.

**Fixes the examples found** (ADR 0034). Each has a test that fails without it, and the examples dropped their workarounds.

- **plot.** A part a step traces starts undrawn, as a traced map route does, so it no longer shows during the narration before its trace; `hidden` is no longer needed. Lines are drawn about every 2 screen pixels for the camera's view, so 50 sine waves at zoom 3 stay smooth; labels and ink stay where the plain samples put them.
- **svg.** A `move` given as `{ "to": transform, "when"?: words }` plays evenly from its words to the end of the step's voice, so a full orbit no longer spins in half a second; a plain string tweens as before. A `<tspan id>` has its own box, laid out run by run in the player's font, so ink, the camera and focus can name one word of a sentence, and the space between two tspans is kept. `validate` fails on ink that names an element with nothing on the stage instead of drawing nothing.
- **chart.** `prefix` prints before each value, after any minus sign, so `"$"` reads "$35" rather than "35 $". The legend no longer repeats the unit. A `write` beside a chart label steps out past the bar above it instead of landing in the bar's foot.
- **text.** A question lead keeps the right fifth of the card for its question mark, so `sides` and items never run under it, and the fit check reports any text that would. A lone question's mark is at most 585 px tall.
- **compare and every fitted text.** A written `"\n"` breaks the line and counts toward the slot's lines and height, so a compare row grows to hold it and the fit check reports too many lines.
- **table.** A cell that is only a percentage, such as "100%", is drawn as text, not code.
- **The highlight check.** "a two" in speech is no longer read as `a[2]` for a row named `a`: the spoken "name index" form needs a row name of three or more letters, and short names use "a cell 2" or "a index 2".
- **code.** Dockerfiles are coloured (`language: "docker"` or `"dockerfile"`), from Prism's grammar copied into `src/utils/prismDocker.ts`.
- **timeline.** `unit` also takes `wk`, `mo` and `yr`.
- **What 0.27 storyboards see.** Every scene of every older example was rendered at 0.27 plus the new scenes and again with these fixes: 211 of 227 stills are pixel-identical. The 16 that differ are the four intended changes: ten charts lose the legend's "· unit", three question cards draw their mark a little smaller and further right, one table draws its percentages in the text font, and two plots draw their lines through more points.
- CONTRIBUTING says to copy an example before running `voice`, `play` or `render` on it by hand, since they write `audio/` and `voiceover.json` into the directory.

## 0.27.1

mr-cast can list and stop the servers it left running. Agents start `mr-cast play` and `mr-cast plan` in the background and forget them, so players piled up on ports 4747, 4748 and on, with nothing to say which run each served (ADR 0027).

- **`mr-cast ps`** lists every running mr-cast process of yours, from any directory: players, plan pages, renders, and play's voice and model download children under their player. Each line has the pid, age, the pages open or the time until an idle server exits, the URL with its token, and the run and repository. `--json` prints the same as JSON.
- **`mr-cast stop <pid|run|all>`** stops them, with their children. A run name matches the current repository's processes, and `--any-repo` every repository's. `--idle` keeps only servers with no page open, `--older-than 2h` (or `30m`, `1d`) only older ones, and `--dry-run` prints what it would stop. It sends SIGTERM, then SIGKILL after 5 seconds only to what still runs. A render closes its Chrome when stopped. `stop --choices --json` prints a menu like `prune --choices`, each option's command `stop` with the pids it stops; a pid that has exited by the time it runs is skipped with a note.
- **Only mr-cast processes are stopped.** play, plan, render and the voice children record themselves in `~/.local/state/mr-cast/procs` (`$XDG_STATE_HOME`), a 0700 directory of yours, with the start time and command line `ps` shows. A record counts only while that pid is still yours, started then, and running that command line, so a reused pid is never stopped. A record is removed only when `ps` shows its pid gone or reused; a failed `ps`, or one under another time zone, removes nothing. `stop` checks again just before each signal, and refuses any pid that is not a running mr-cast process of yours.
- **Processes of 0.27.0 and older** recorded nothing. `ps` finds node running `bin/mr-cast.mjs` in the process list, by an absolute or relative path, with its port and directory, and marks it `unregistered`; `stop` stops it by pid or with `all`. A shell or `caffeinate` whose arguments name mr-cast is never taken for one. `MR_CAST_PROCS_SCAN=0` turns this scan off for tests and sandboxes.
- **Idle servers exit.** A player or plan page with no page open exits by itself after 30 minutes, counted from the last page closing, or from the start if none opened. A player does not count while any voicing runs, and `ps` shows when each idle server will exit. `--idle-exit <minutes>` changes it, and `--idle-exit 0` keeps it running.
- **One player per run.** A second `play` of a run stops the player already running for it, and its voicing, then starts with its own flags. A first-run voice model download keeps going, and the new player waits for it. A second `plan` does the same for the plan page. The old one is stopped only once the storyboard or plan validates.
- **The prune skill** offers running processes as a last group, `Running processes`, and stops the picked ones only through `mr-cast stop`. `prune --choices` includes that group. `mr-cast status` prints `running: 2 players and 1 render` when anything runs, and the mr-cast skill says that `ps` lists the servers and `stop` stops them.
- Tests cover the record and its removal, stale and reused pids, a forged record for a process that is not mr-cast, wrapper shells, relative script paths, another time zone and a failed `ps`, the registry directory, the selection and menu, idle exit at the server and from `play` during an edit's voicing, a second `play` replacing the first while a download runs, and, where Chrome is cached, a stopped render's Chrome. Example renders in CI record themselves in a temp state directory.

## 0.27.0

Four changes. mr-cast voices with Kitten TTS by default, the tests scene is a behaviour matrix, a new `text` scene puts words on screen as the picture, and Claude can write and draw on any stepped scene with ink that stays until a step erases it.

**A new default voice.** mr-cast now voices with Kitten TTS, which sounds more natural than Kokoro, and Kokoro stays as an option. A voice is named with its engine, such as `kitten:luna` (the new default) or `kokoro:af_heart`, and `mr-cast voices` lists them all (ADR 0023).

- **Kitten TTS by default.** The voice is `kitten:luna` from KittenML's Kitten TTS mini 0.8 (80M parameters, Apache 2.0). It runs offline on the CPU in Node, like Kokoro, and its first use downloads about 82 MB into `~/.cache/mr-cast/kitten`. Each file is kept only when its sha256 matches the pinned one. Kitten has eight voices: bella, luna, rosie and kiki (female), and jasper, bruno, hugo and leo (male), all American English.
- **Kokoro is still there.** `--voice kokoro:af_heart`, `--engine kokoro`, or a Kokoro name on its own, such as `--voice af_heart` or `--voice bm_george`, voices with Kokoro, so commands written for 0.26 keep their voice. Only the engine in use is downloaded: someone who keeps the default never downloads Kokoro.
- **Choose a model, then a voice.** `--engine kitten|kokoro` picks an engine and its default voice, and `--voice` picks a voice by `engine:name` or by name. The voice chosen last is remembered with its engine beside the pace, `mr-cast status` prints it as `last voice`, and the skill passes it to every command.
- **`mr-cast voices`** lists each engine with its download size and whether it is downloaded, then each voice with its description, marking the default and the last chosen. `mr-cast voices --sample kitten:bruno` voices one sentence into a WAV file to hear before choosing; `--out` names the file, and `--pace` or `--speed` sets its speed. Its first use of an engine downloads that engine's model.
- **Clips are keyed by engine too**, so a Kokoro clip never voices a Kitten scene. Clips voiced in Kokoro before 0.27 are voiced again on the next voice-over.
- **`mr-cast prune`** lists the Kitten model as `cache:kitten` beside the Kokoro model, `cache:models`, and refuses to delete either while a download writes into it.
- **A first download survives edits.** While `play` waits for a model, an edit no longer stops its download and starts it again, and a download stopped part way leaves no partial file behind for good. A download that sends nothing for 120 s gives up. `HF_ENDPOINT` names a Hugging Face mirror to download from.
- Kitten speaks a little more slowly than Kokoro, so a video is about 10% longer at the same pace.

**The tests scene is a behaviour matrix.** Rows are the situations the code meets ("when the receiver answers 200"), columns are the outcomes it promises (Result, Calls, Waits, Body), and each cell holds the promised value, such as "3" or "1, 4, 16 s". It shows which test pins down which value, which promises nothing checks, and which situations no test tries (ADR 0024).

- **The matrix.** `outcomes`, `situations` (`id`, `when`, `expect` by outcome, `gap`) and `tests` (`name`, `status`, `checks` as `"situation.Outcome"`, `hunkId`, `was`), with `when` naming the situations column. A cell a test checks is green with a tick and NEW or CHANGED; a promised cell no test checks is amber and dashed, "unchecked"; an outcome a situation leaves out is a faint dash; a situation with `gap` and no `expect` is a red dashed bar holding what goes wrong. A removed test's `was` shows struck through in the cells it checked.
- **Steps** focus a situation, a cell such as `"retry.Calls"`, an outcome, or a test's name, which lights every cell it checks and shows the name and status in the header callout. A step's own `callout` replaces it.
- **Test names stay on screen.** The tests that check each row are listed in a column at the right when every value still fits on one line beside it; otherwise each row's header counts them. The subject and the counts ("7 tests · 4 new · 2 changed · 1 removed · 2 unchecked · 2 gaps") sit under the matrix.
- **`validate`** fails on a check naming a missing situation or outcome, a duplicate situation id or outcome, and an `expect` key that is no outcome. It warns on a live test checking a cell with no promised value and on `gap` beside `expect`. Every value, situation, gap and name is fitted as the player draws it, and a matrix that does not fit at a readable size fails. The highlight check now reads tests scenes. The warning past 10 test cases is gone.
- **Older storyboards** with `cases` and `gaps` still validate and render: each case reads as a situation named by its test, with one outcome, "Proves", and each gap as a gap row. Steps that named a case or `"gap:0"` light its row. A case's `badge` and `tone`, and the `subject` and `none` titles, are no longer drawn.
- **The coverage map.** `examples/primitives/tests-map/` draws the webhook's decision graph with `tint`, green where a test goes and red where none does, as a pattern the tests reference points at.
- `examples/primitives/tests` uses the matrix, and its gallery still is new. `outline` lists a tests scene's tests, situations and gaps, and `validate`'s summary counts tests and gaps.
- Tests cover each check, the refs, the callout, the names column and the counts, column widths, the coverage of a test's hunk, and the older shape.

**A `text` scene.** A new `text` scene puts words on screen as the picture. It sets one lead, and the field name says how it is drawn: a `headline`, a `question` beside a large question mark, a `number` whose figure counts up, a `term` over a rule and its meaning, or a `quote` after a large quote mark. A `kicker` sits above it, a `note` under it, and up to 6 `items` or two `sides` under that (ADR 0026).

- **Steps rewrite the words.** A step's `set` replaces the lead, `note` or `kicker` from that step on, and the old text fades into the new. A number set to a new number with the same symbols around it counts from the old figure to the new, such as 500 to 720,000. `hidden`, `show` and `hide` bring in items, the note, the kicker, the lead or a side, and a step's pen mark draws on the words it points at.
- **`validate` checks every state.** It fits the text of the first state and of every state a `set` makes, and reports text that does not fit at the step that set it. It fails on two leads, items beside sides, more than 6 items or 4 in a side, and a ref that names nothing; it warns once per hidden ref no step shows, naming the items left out, and when the voice says a count ("three things") the items disagree with.
- **`intent` is now an alias for `text`.** Old storyboards validate and render as before: the summary is the headline, the bullets are the items, and the storyboard's title line is the kicker. `validate` still reports an intent scene by its own field names, such as `bullets[2]` and `summary`. The one visible change is the subtitle in the title line, drawn in the neutral grey rather than the fainter one. `mr-cast schema` lists `text` and no longer `intent`, and the intent scene reference is gone.
- **Examples.** Every example's intent scene is a text scene. YouTube now opens on 500 hours a minute, which a step turns into 720,000 a day, and Bitcoin on its question. `examples/primitives/text/` shows each lead, and the gallery shows its still in place of the intent demo.
- Tests cover each lead's fit, text a step sets, the never-shown warning, the spoken count, the number's count, how a crowded scene shrinks, and an intent scene's messages in its own field names.

**Ink.** Claude can write and draw on a scene the way a teacher works at a whiteboard. Any stepped scene's step takes a `draw` list: circles, boxes, underlines, strikes, crosses, ticks, braces, arrows and handwritten text, each written on as the voice reaches its words and kept on the board until a later step erases it (ADR 0025).

- **`draw` on any step with focus refs, and on code steps.** Each item names one verb: `circle`, `box`, `underline`, `strike`, `cross`, `tick` or `brace` on a ref, a list of refs or an earlier item's `id`; `arrow: [from, to]` between refs, ids or `[x, y]` stage points; `write` with `near` a ref or `at` a point. Options: `note`, `when` (words of the say at which it starts), `tone`, `side` and `id`. On a code step a ref is a line number, an `"a-b"` range, or text on the step's lines.
- **The board persists.** Items stay until a step's `erase`, `true` for everything or a list of ids, applied as the step starts. Strokes draw with a moving pen tip, arrows more slowly, and handwriting reveals left to right at about 2.2 frames a character.
- **Placement keeps clear.** Each item avoids everything the scene shows from its step on, pointers that move later and ink already up included. Text with no clear spot goes to the end of its row, or else to free space with a leader arrow, and a long arrow bends or swings round what lies between its ends. Ink moves with a code, terminal or sequence camera, and code clips it to its viewport.
- **On the new scenes.** A text scene's ink names an item, the lead by its field name, `note`, `kicker` or a side; a tests matrix's names a situation, a cell, an outcome or a test, and goes on the cells it covers.
- **`mark` and `note` are unchanged.** They are the shorthand for one item that clears at the next step; old storyboards and review flags render as in 0.26.
- **`validate`** fails on an unknown ref, a `when` the say does not contain, an `erase` id never drawn, an arrow from an id not yet drawn, an id that is also a ref, and malformed items, and warns when text written `at` a point lands on a graph, table, array, memory, svg, state or tests box, and on markup in ink text. A step that draws ink is no longer reported as moving nothing.
- **`mr-cast still --step k`** renders each scene as step k ends, to see the board mid-scene.
- **Examples.** Dijkstra writes each relaxation's sum along its road, binary search circles each look and braces the half it rules out, and `examples/primitives/ink` is a short demo with a still in [docs/gallery.md](docs/gallery.md). The skill's [ink reference](skill/mr-cast/references/ink.md) and [docs/storyboard.md](docs/storyboard.md) describe it.
- **Under the hood.** The graph, table, array, memory, svg, state and tests scenes take their pen targets from `src/utils/sceneTargets.ts`, which `validate` also reads. Tests cover every validate rule, the persistence and erase model, cue timing, and the reference example.

## 0.26.0

Claude gets more ways to draw. A stepped scene can keep a formula with real numbers above the diagram, keep colours on what it has ruled in or out, grow a graph or a table a step at a time, show several arrays at once, and change a graph's numbers with a table beside it. A new `svg` scene draws anything Claude can write as SVG, and steps light, colour, show and hide its parts. The additions came from splitting eleven video ideas, from binary search to H3, into their visual beats and checking each against the scenes ([docs/primitives.md](docs/primitives.md), ADR 0020).

- **`callout`** on `array`, `memory`, `graph`, `table` and `svg`: a boxed line at the right of the header, such as `mid = 0 + ⌊(15 − 0) / 2⌋ = 7`. A step's `callout` replaces it, and `""` removes it. It takes markup, and the voice does not read it.
- **`tint`** on array cells, graph nodes, edges and groups, table rows and cells, and svg elements: a tone, `"dim"` for ruled out, or `"clear"`, kept from its step on. A step's dimmed cells recede instead of lighting, unless dimming is all the step does.
- **Graphs and tables grow.** A graph node or edge and a table row can start `hidden`, and a step's `show` brings it in. The graph is laid out with every node from the start, so nothing moves when one appears.
- **Several arrays in one scene.** `arrays` in place of `values` draws rows that share one cell size, with refs such as `"left[0]"`, `"left[0-1]"` and `"array:left"`, and pointers and ranges on any of them. `splits` cuts an array into halves, `indexes: false` hides the indexes, and `cells: "hex"` draws a hex grid.
- **Numbers that change.** A graph step `set`s a node's badge, and a table step `set`s cells, with `{ "before", "after" }` to strike the old value. A graph takes a `table` beside it, in the right 40% of the frame, whose cells and rows change in the same steps as the graph.
- **The `svg` scene.** SVG markup with a viewBox; steps name elements by id, and `set` rewrites a `<text>`. `validate` keeps only drawing elements and attributes and fails on anything else (script, foreignObject, image, style, event handlers, links outside the drawing), and warns on text too small to read once scaled. Paint and references are allowlisted: a fill, stroke or stop colour is a colour, `none`, `currentColor`, a palette `var(--name)` or a local `url(#id)`, and clip paths and markers are `url(#id)` or `none`, so no CSS escape or entity spells a remote `url()`; a backslash in any attribute fails. Only the tone classes are kept, a `transform`, `x` or `y` on the root `<svg>` fails since the scene places the drawing, and the drawing is clipped to its stage, with room for a glow at the edge. `var(--good)` and the other palette colours, and `tone-good` classes, make a drawing match the other scenes.
- **The highlight check** knows several arrays, graph badges, the table beside a graph, table cells as steps set them, and svg elements by id, by their text and by `labels`. `mr-cast steps` lists tints and callouts among a step's changes, and `outline` counts several arrays and a drawing's named parts.
- **A demo of every scene type.** `examples/primitives/<type>/` holds a short storyboard for each of the 21 scene types, which `validate:examples` runs and the npm package ships. Each scene reference names its demo, and SKILL.md points at them. [docs/gallery.md](docs/gallery.md) shows a still of each, its storyboard and its video, which CI renders for each release; `scripts/gallery.mjs` renders the stills.
- **Eleven worked examples.** Quicksort, binary search, merge sort, Dijkstra and hash tables under `examples/algorithms/`; YouTube at scale, React, OAuth with PKCE and H3 under `examples/architecture/`; Bitcoin and GPT under `examples/explain/`. Each explains its idea with real numbers, and each has a `generate.mjs` that computes them and writes the storyboard with plain `node`; the algorithm generators run the algorithm and check every state they draw. Numbers from h3-js and js-tiktoken, and Bitcoin's mined blocks, are committed as `facts.json`, so nothing needs a network or a package. SKILL.md lists each example's path and the scenes it uses, each scene reference names the examples that use it, and the npm package ships their storyboards, not the generators.
- **One gallery.** [docs/gallery.md](docs/gallery.md) shows each worked example's still, subtitle, storyboard and video above the scene types, and the README shows three. Videos are linked by the names CI gives them, such as `algorithms-dijkstra.mp4` and `primitives-array.mp4`; the gallery linked `array.mp4` before.
- **Example videos render on six runners.** The release workflow opens the release as a draft, renders the examples in six shards of about equal spoken length (`scripts/render-examples.mjs --shard i/6`), and publishes the release once every shard has rendered. The shards render with read-only access and pass their videos to one small job that attaches them and runs no repository code. A run that finds the release still a draft, such as "Re-run all jobs" after a shard failed, renders and publishes it, and a version bump no longer waits behind the previous version's renders. Each example renders with the audience its `meta.json` records, so the pre-read examples need no list of names (ADR 0022). The demo's committed `walkthrough.mp4` is removed; the README links the release video.

What the examples found in the scenes, now fixed:

- **Graph edges that skip a node take their own lane.** A graph ranked into one line, such as Dijkstra's S, B, A, C, E, drew every edge that skips a node on one shared lane, on top of each other. Each now takes a lane of its own, alternating sides, with its label on it. Other graphs lay out as before.
- **`validate` warns when a diagram is scaled under the readable size.** A graph, the table beside it, a state machine, an er diagram, a sequence, layers, a timeline or a memory scene that scales down to fit now warns when its text lands under 15 px, such as "the graph is scaled to 0.61, so it draws its edge label at 11.5 px". The svg check shares the same 15 px. Five example graphs now lay out top to bottom, and two were simplified, to read at full size.
- **A part no step shows warns.** A graph node, edge or table row, a table row, an array, pointer or range, a memory frame or object, or an svg element that starts `hidden` and is never shown warns, since it is never drawn.
- **Refs beside a graph.** A bare number that is both an edge index and a row index of the table beside a graph fails `validate`, naming the edge and the row to write instead. `"col:Header"` lights a column of that table, as in a table scene.
- **Memory.** Variables and fields keep the order written; a field named `"2"` no longer jumps ahead. An arrow that is not into the next column, such as a Fiber's `return` or `sibling`, runs through the gaps between the columns and under the cards, each in its own lane, instead of behind other cards.
- **Tint.** Keys apply in the order written, so a later key wins over an earlier one it overlaps: `{ "0-5": "dim", "3": "good" }` leaves cell 3 good. A key such as `"3"` no longer jumps ahead of `"0-5"`.
- **Chart.** A value under 10,000 prints with up to four significant digits, so 3.125 stays 3.125 and 0.0243% stays 0.0243%, and an unrounded 2/3 prints 0.6667 instead of fifteen digits; larger values still shorten to 12.3k. Timeline stamps print the same way. `validate` warns on a value label that runs into the one on its left. `badges: false` hides a two-series chart's change badges.
- **Table.** Math such as `O(n log n)` and `O(n²)` is drawn as text, not code. A header that holds a formula or code, such as `e^z`, `f(x)` or `maxRetries`, keeps its case; other headers, `Latency (ms)` among them, are still upper-cased.
- **Array.** The dashed slot past the last cell shows only while a pointer stands on it.
- **Voice.** `v87` and `v2` are read as written; only a version with a dot, such as `v2.1`, is read as "version 2 point 1", and the subtitle matches.
- **Header callout.** The callout box takes only its text's width, and a long title beside it wraps onto a second line at full size instead of shrinking.

- Tests cover each addition's states, refs, validate errors and warnings, the highlight check, the array and table layouts, and what the svg reader cuts; and each fix above, the shard split and the audience the render script reads from `meta.json`.

## 0.25.0

mr-cast now gives Claude tools and leaves the teaching to Claude. The skill no longer says what a video should cover, in what order, how long it runs, which scene fits an idea or how to phrase the voice, and `validate` no longer warns about any of that. The one writing rule left is plain speech: no jargon, said simply, like one person talking to another. In the 0.24 test, the article-first videos scored about the same as the ones before them, and the results looked poor, so the guidance goes rather than grows (ADR 0019).

- **The article stage is gone.** `mr-cast article`, the reader test, `article.md`, and the storyboard's `section` and `textOnly` are removed. The hook checks `storyboard.json` only, and `render --out` no longer copies an article beside the MP4.
- **The skill is one short file.** The installed `SKILL.md` is about 125 lines and 2,300 tokens. It maps your words to the source, the output and the modes, lists the commands in order (`status`, `extract` or `init`, `schema`, `validate`, `still`, `steps`, `outline`, `play` or `render`), and says what Claude tells you at the end. Its references are the plan page and one file per scene, each with what the scene draws, an example and its mechanics. The questions up front, the topic rules, the scene picker, the voice rules, the audience guides, the branch, explanation, quick and review guides, and the highlight audit are gone.
- **`validate` reports facts.** Errors are what would not render or name something that does not exist. Warnings are what Claude cannot see without rendering, such as text that does not fit, a crowded diagram, or a step whose words name something it does not light, and two parts of the storyboard that disagree, such as a spoken count against the screen or the plan's picks against the scenes. Gone: diagrams before code, an intent first, tests after code, hunk and test coverage, skip reasons, every voice warning, word and step counts, quick mode's 3 scenes and 60 seconds, the pre-read's code-shaped labels and `from` rules, and the review's opinion wording. A tests scene may be empty, a review needs no recap scene, and the intent's `risk` is optional. ADR 0019 lists each warning kept and dropped.
- **Pre-read, review, quick, MP4 and the plan page stay**, as features you ask for by name. `--audience preread` still puts no code on screen and writes `reading.md`. `familiar`, `new`, `overview` and `--simple` only changed advice; they are still accepted and ignored. `status` shows the last pace, and the last audience is no longer remembered.
- **A run is as plain or as pre-read as its latest command.** Every command that takes the settings flags records in the run's `meta.json` the audience it ran with, the plain video when given no `--audience preread`. Before, `extract`, `init` and the rest kept a pre-read's audience when given no flag, so the hook rejected code scenes in a run that was once a pre-read while `validate` passed them.
- **A flow with too many stages for its rows fails `validate`.** Each stage's row is the screen's height over the stage count, and from 11 one-line stages, or 10 under a title, the actor and action ran into the next row. `validate` now reports the step list with the height each row needs and has.
- The skill says what "the whole branch" does after a quick video, and to pass the last pace `status` prints when you name none. A quick video is no longer described as 1 to 3 scenes, since nothing limits it. A finding flagged on no step, in a video with no review scene, is now said to be drawn nowhere in the video, only in `review.md`.
- Tests: the installed `SKILL.md` stays under 200 lines and about 3,000 tokens. Tests of removed checks are deleted. The quick, review, pre-read, terminal and reviewer-check tests now assert what 0.25 does instead, and new tests cover the voice reading shorthand as words, the audience a run records, and a flow too tall for its rows.

## 0.24.0

A full video now starts as a short teaching article. Claude writes it first, with no thought of the screen: the takeaways, one running example traced through each idea, questions with answers, and what it left out. "Explain quicksort" gives an article you can learn quicksort from. A second Claude reads only the article and answers its questions, and Claude revises where that reader went wrong. Then Claude turns the article into the video, scene by scene, and `validate` holds the video to the article. The skill itself is rebuilt to be read in parts: a short step list, and one reference per step, mode and scene.

In a small blind test with Sonnet writers and readers (7 videos per arm on four explanations, 1 per arm on two fixture branches), viewers of the new videos answered as many questions as viewers of the old ones (87% against 90% on explanations, at the ceiling; 82% against 89% on the branches, one video each), from videos about a third shorter (4:17 against 6:12 on explanations). Read alone, the articles taught 88% of the explanation questions. A full video takes Claude about 40 seconds longer to make, for the article and its reader test. Small samples, so read these as directions.

- **The article comes first.** After the plan page, Claude writes `article.md` in the run's directory. Each idea is a section headed by its claim, such as "A partition puts the pivot in its final place", and each topic you kept on the plan page is one section. You see the takeaways in a few lines before the video is built. Say "just the article", "write it up" or "no video" to stop there. `render --out` writes the article beside the MP4.
- **A reader tests the article.** One fresh Sonnet subagent gets the article without the answers, answers its questions quoting the sentence each answer came from, traces the example, and lists the terms it had to guess. Claude marks the answers, revises at most twice, and keeps the earlier version if a passing question fails. The writer never critiques its own article.
- **`mr-cast article`** checks the article's shape: a title, 2 to 4 takeaways, sections with ids, each question with its answer and the takeaway it tests, and a Left out list. It warns about phrases about the medium, such as "the next scene", "the video" or "on screen", outside code, about a heading that is a label rather than a claim, and about a plan topic with no section. `--reader` prints the article without the answers.
- **The video follows the article.** Each scene names the section it adapts with `section`, or through its `topic`. `validate` fails on an unknown section, and warns about a section no scene adapts, unless the storyboard's `textOnly` lists it with a reason, and about scenes out of the article's order, among the diagrams and again among the code.
- **"Explain quicksort in a video"** now makes a full video with its article. "Animate that" after an explanation still makes a quick video when it fits in three scenes.
- **`mr-cast schema [type]`** prints the storyboard's TypeScript schema from `src/types.ts`: for one scene type, that scene and every type it uses. The installed skill no longer carries the whole schema, which was 883 of its 1,297 lines.
- **The skill is read in parts.** The installed `SKILL.md` is about 140 lines and 3,400 tokens, down from about 25,000, so all of it survives a compaction. It holds the steps, the mode table and the commands, and links one reference per step and per mode, read only when it applies: the questions, the plan, the article, the reader test, the adaptation with the scene picker, the voice, each audience, quick mode, the branch, an explanation, review and the highlight audit. Rules `validate` already enforces are no longer restated, and four contradictions are fixed.
- **The scene picker moved into the mr-cast skill**, as `references/adapt.md` and one file per scene under `references/scenes/`. The separate `mr-cast-primitives` skill is gone, so its description no longer sits in every session's context; the next `install-skill` removes it.
- **A hook runs the checks after every write.** The skill's frontmatter adds a PostToolUse hook, `mr-cast hook`, that runs `validate` after a write to a run's `storyboard.json` and `article` after a write to its `article.md`, and shows Claude the errors. Other files pass at once. It validates with the audience this run's commands were given, which they now record in its `meta.json`, and its `validate --read-only` writes nothing.
- `install-skill` marks every file it writes, so `uninstall-skill` removes a reference that never names the CLI. The mark is a first line that names no path, so the reader test's prompt carries none.
- The quality packet now lists every spoken step, not only each scene's narration.
- Tests: the installed `SKILL.md` stays under 500 lines and about 5,000 tokens, every reference is linked from it and every link resolves, `schema` prints every type, and the article and section checks and the hook behave as above.

## 0.23.0

The player now opens only once the voice is ready, so you never sit through a silent video wondering where the voice went. Each step of a diagram is checked against its words, by `validate` and by a second Claude, so what is lit is what the voice is talking about. Claude has a short guide to which kind of scene explains an idea best, and reads it when unsure. Pruning is decided by `mr-cast prune` itself: Claude runs the command for the option you pick and never deletes files by hand.

- **Pruning is decided by the CLI, not by Claude.** `mr-cast prune` takes selectors: ids, `--kind video,stills`, `--all`, `--older-than <days>` with any of them, and `--except <id>`. A busy artifact is never picked and is reported, and a walkthrough picked with its parts counts their bytes once. `--dry-run` prints what would be removed and the bytes, and removes nothing, also with `--json`. `prune --choices --json` builds the menu the skill shows, each option with the exact command that deletes it. The prune skill now runs that command as given, or one `prune` of the chosen options' ids when you pick several, checks a free-text answer with `--dry-run` before deleting, and deletes only through `mr-cast prune`.
- **`play` opens the page once the voice is ready.** A silent video left you wondering where the voice was, so `play` now voices first and opens the browser after. The terminal shows one line, "Voicing 4 of 17 lines... (--no-voice skips the voice)", counting each spoken line as it is voiced,, and the URL at once, and a page opened from that URL early says "Making the voice-over..." instead of playing. A 2-scene, 43-second quick video opens in about 16 seconds on a first run, and in under half a second once its clips are cached. If the voice fails, the page opens anyway and plays silent with "Voice failed, see the terminal", and the terminal says so. An edit to the storyboard keeps the open page playing its current version, with its voice and a small "Updating..." note, until the edit is voiced, then reloads it once at the same place. A newer edit stops the voicing of an older one, keeping the clips it made, and is voiced next. The muted play, the "Voice: 1 of 3 scenes" pill and "Play with voice (V)" are gone.
- **A picker for the scene that explains an idea.** A new skill, `mr-cast-primitives`, installed with the others and hidden from the slash menu, answers one question: which scene explains this idea with the least load for the viewer. Its index takes the idea as an article states it, such as "each pass bubbles the largest remaining value to the end" or "it retries after 1, 2, then 4 seconds", and returns the scene, or a short sequence such as a `sequence` then a `state`, with why that is least load and when the runner-up wins. One file per scene says when it lowers load, when it adds load and what to use instead, and the load mistakes seen in practice, such as words that name parts that are not lit, or a whole pass of a sort in one step. The main skill points at it where the scene is chosen.
- **Each scene file's example passes `validate`.** A test validates every example against the demo's diff, and fails when a scene type is added to `src/types.ts` without a file.
- `install-skill` now installs every Markdown file under each skill folder, so a new reference or scene file needs no change to the installer, and never an editor backup such as `SKILL.md~` or a `.orig` file.
- **The lit part matches the words.** A step's changes land as it starts, before its words, so a bubble sort step that said "compare five and one, so they swap" showed the swap while the voice still compared. Every writer we tried wrote it that way. The skill now gives the comparison its own step that lights both cells, and swaps in the next step.
- **`validate` warns when a step's words name what it leaves dark.** It reads each step's words against what the step lights: a cell value or index, a pointer or range in an `array`, a value in a `memory` scene, and a label of two or more words or an identifier in the other diagrams. Counts such as "two passes" or "pass three", an index a pointer moves to ("mid moves to 1"), an amount such as "done in 50", and what the sentence denies ("never reaches the orders service", "3, not 5") do not warn. A lit entity lights its fields, and a lit series its labels. It also warns about an `array` or `memory` swap that no step lit before it. Over 150 storyboards and 1,963 steps from earlier runs it warns twice: once about a step that does name a dark field, and once about a node the words name as data.
- **`mr-cast steps`** prints each step's words beside what is lit, written out as "cell 2 = 4" or "node Rate limiter", and what changes on screen as it starts. After `validate` passes, Claude hands it to one Sonnet subagent with `references/highlight-audit.md`, which lists each step where the words and the light disagree, and fixes those. It leaves out code scenes. Quick videos skip it.

## 0.22.0

A new audience for the reviewer who will read the code right after the video. The pre-read shows no code. Its diagrams build the model with the real names and values, and it ends on the order in which to read the code, with what to check at each place. In a small test with AI reviewers allowed one `git diff --stat` and two file reads, those given a pre-read answered 79% of the questions about the change, against 61% with no video and 83% with the usual reviewer's video, and looked at fewer scenes (3.7 against 8.8). With the whole repo to read, no video did as well as either, because the test diffs fit in one `git diff`. Six reviews per arm is a small sample, so read it as a direction rather than a measurement.

- **Pre-read: no code on screen, then the order to read it in.** A new audience, "A reviewer who will read the code next" (`--audience preread`), makes a video to watch before you review a merge request yourself. Say "pre-read", "before I review", "no code on screen" or "without code" to get it, even with "quick". The diagrams carry the real names, files and values, and the video ends on a reading order: each hunk to read, main behaviour first, with what to check there. The order is written to `reading.md` as a checklist, printed by `outline` as clickable `path:line` lines, and shown in the player in a Reading order panel that stays after the video ends, with "Copy as checklist" for the merge request.
- **`from` ties a diagram to the code it explains.** A scene's `from` names up to 3 hunk ids, shown as "In the code: limiter.ts, server.ts" above the diagram and as "Explained in" on the reading item. `validate` warns when nothing on screen names a cited hunk's file or identifiers, and fails on an unknown id.
- **The `reading` scene** lists the first 6 items to read with their file and lines from `hunks.json`, and counts the routine rest. In a pre-read, `validate` counts the reading order as the coverage: it warns about every substantial hunk in neither the order nor `skipped`, about a missing reading scene, about narration that says "item 7" when the order has 5, and still about a substantial hunk skipped because the diagrams cover it. It fails on a code scene, a code cell in a compare, and a review scene.
- **Review findings sit on reading items** in a pre-read, as "Claude: likely bug, the count is per server" in the severity's colour. The finding's line must be in the item's hunk, and a flag on a diagram step fails. `review.md` is still written.
- **A pre-read keeps expressions off screen.** `validate` warns about a label that writes code, such as an object literal, `=>`, `===`, `&&` or a call with arguments, and counts only labels, not narration, when it looks for a cited hunk's names. A storyboard with a reading scene or a `from` checked without `--audience preread` says to pass it, and `reading.md` is written only for a pre-read, with its paths and inline code as Markdown code.
- **The plan page words its depths for a pre-read.** No topic may offer the code view, Brief is "The picture and its key fact." and Deep is "Trace one real case through it, with the actual limits, keys and order." A Deep topic gets a second diagram, and `validate` warns when it has none. The depth changes only the video: every hunk of a Brief or skipped topic stays in the reading order, and `validate` warns about one skipped for that reason.
- **Reading items point at the lines that matter.** A new file's hunk is the whole file, so an item takes `"lines": "40-58"` inside its hunk, which `reading.md`, `outline` and the scene show instead of the whole hunk. `validate` fails on lines outside the hunk and warns about an item to read over 40 lines without them.
- **Each topic appears once in the reading order.** Items are grouped by the topic of the scene that explains them, in the order the topics first come up, and numbered in that order, so the scene, `reading.md` and "check this at item 2" agree. A routine hunk of a file the order already lists rides on that item as "also 1-6" instead of showing up again on a skim line.
- **"Check this at item N" names an item the scene explains.** `validate` warns when the item's hunk is not in that scene's `from`. The code-on-screen warning reads diagram labels only, so a reading item's check may name an operator, such as "`>=` on (created_at, id)", and a terminal command may use `&&`.
- **The skill tells Claude to draw what the code does,** not what it is meant to do, so a diagram does not hide a bug the reviewer should catch. The intent names every change a user or caller would notice, and a spoken total of a schedule must match the numbers on screen.
- **A table cell renders its inline markup.** A cell such as `` `pollIntervalMs` `` showed its backticks, since a code-like cell went to the mono style, which took no markup. It now renders like other text.

## 0.21.0

Two ways to make a video now sit side by side. A full video lets you pick what it covers on a plan page before Claude writes it. A quick video skips every question and the plan page, and is on screen in about 20 seconds. Both play at once while the voice is made.

- **Pick what the video covers before it is made.** After the Audience, Pace and Review questions, Claude cuts the change into 4 to 8 topics, named by what they do, and opens the plan page in your browser. Each topic has Skip, Brief and Deep, and two or three ways to show it in plain words, such as "Who calls whom, in order" or "Before vs after", with Claude's suggestion preselected. A topic with one fitting view says so in a line instead. The length estimate at the top follows your picks, each change saves at once, and the keys work too: up and down, 1, 2 and 3, left and right. Go back to the terminal and press Enter. The page replaces the Focus question.
- **`mr-cast plan`** checks `plan.json` and serves the page. Claude's edits to `plan.json` reload it and briefly outline the topics that changed. Once the storyboard exists, the player has the same page as a Plan tab. A pick that differs from the video's is marked "Changed, not in the video yet", and "update the video" in the terminal rewrites only those topics.
- **Writes are guarded.** The page sends one topic's choice at a time to the local server on 127.0.0.1, with a random per-server token from the URL mr-cast opened. The server refuses a write without the token, for an unknown topic or with a depth or view the topic does not offer, and replaces `plan.json` atomically. Without the token the page is read-only, and a tab left open from an earlier session says to reopen the link mr-cast printed. A write the disk refuses gets an error back instead of stopping the server. The play URL now carries the token too, as `#token=...`.
- **Scenes name their topic, and the storyboard names its picks.** A scene's new `topic` field names a topic of `plan.json`, and the storyboard's new `plan` records the pick Claude wrote each topic from. `validate` fails on an unknown topic in either, and warns about a topic missing from `plan`, a pick changed on the plan page since the storyboard was written, a kept topic with no scene, a skipped topic with scenes, and a topic none of whose scenes draws the picked view. A valid storyboard's `plan` is saved as `plan-built.json`, so the plan page marks exactly the topics whose pick differs from what the video was written from, until Claude rewrites them. `outline` groups the scenes by topic and lists the skipped ones.
- **Quick mode.** Say "quick", "just a diagram" or "explain this flow in a diagram", or highlight code in your IDE and type a bare `/mr-cast`, and Claude makes a short diagram video of it with no questions: 1 to 3 scenes, about a minute of narration, in the browser about 20 seconds later. The skill picks the mode from one table of triggers, where quick words win over "the PR" unless you ask for an MP4, and "save it" after a quick video renders that video. It says in its first line which mode and source it picked and how to switch. A selection reaches Claude only when Claude Code is connected to the IDE, through `/ide` or the IDE's integrated terminal.
- **`init --quick`** starts the run in `.mr-cast/quick-<title-slug>/`, so it never overwrites a full run. `validate` lets a quick video open without an intent scene, and warns past 3 scenes or about 60 seconds of narration. Every other check still applies. It needs `--title`. A full video with no storyboard yet starts from the quick one's scenes: a later `init` of the same title without `--quick` copies its storyboard, snippets and voice clips, and `--reset` starts it empty instead. `--quick` with `--name` of an existing full video is refused.
- **`play` opens the player at once.** It used to voice every clip before it served the page: 15 seconds for a 2-scene, 31-second video, and minutes for a long one. The page is now served in about 0.2 seconds, and the voice is made in a child process, which keeps the server answering. Until the voice is ready the player plays muted with subtitles and shows "Voice: 1 of 3 scenes". Then it offers "Play with voice (V)". It never switches the audio in the middle of a play, since voiced scenes are longer and the timeline would move. A replay after the end plays with voice. A walkthrough already voiced waits for a click, as before. If the voice fails, the video keeps playing and the pill says "Voice failed, see the terminal". An edit to the storyboard reloads the player at once, playing silent with the pill counting the new lines as they are voiced, and again once they are. A failed voicing of an edit says so in the pill too.
- **A quick video ends on a card of next steps**: "go deeper", "the whole branch" and "save it", each with a copy button.
- The overview audience is now "A short overview for the team", so "quick" means quick mode only. "The whole branch", "walkthrough" or "full" makes a full video with the plan page, and code you have selected makes its topic Deep there.
- **Timeline cards no longer pile up.** Events close in time, such as webhook retries at 0, 5, 15 and 35 seconds on a ten-minute axis, used to stack their cards in a staircase with stems running through the text. The cards now sit in one row in time order, each as near its event as its neighbours allow, joined to its dot by a leader that bends when the card had to move. No card covers another and no two leaders cross. When the cards do not fit in one row, as with 13 or more events, every other card hangs below the axis.
- **`validate` holds a reviewer's video to the code.** For a reviewer or someone new to the code, it warns about a hunk of 15 or more changed lines skipped because "the diagrams cover it". Only the team's overview may leave code to the diagrams. A topic you chose Brief may skip its other hunks with the reason "the viewer chose a brief look at this topic".
- **`validate` checks the counts the voice says.** It warns when a tests scene says "seven tests" and lists nine cases, when "two new tests" disagrees with its added cases, when a step's count disagrees with the cases it lights, and when an intent scene promises "three things to check" over two bullets. Of the plain counts in one narration only the largest is read as the total, so "one test checks the reset" beside "nine tests" is fine. A qualified count such as "one new test" is still checked.

## 0.20.0

The skill now tells Claude to write each video the way a good teacher explains the change, and in the order a reviewer asks about it. Two research summaries behind it are in `quality/research/`. They draw on worked examples and concreteness fading, Mayer's multimedia principles, refutation of likely misreadings, Google's code review guide, and studies of what reviewers need (Bacchelli and Bird 2013, Tao et al. 2012, Spadini et al. 2019, Baum et al.). No study tested narrated diff videos, so these rules are carried over from nearby fields.

- **One concrete case runs through the video.** The intent states the problem as one real case with real values. The diagrams, the code and the tests then follow that same case.
- **Problem, then the approach in one sentence, then the parts.** The old behaviour is shown before the new on the same case, for a bug with the failing test or repro as a `terminal`.
- **Each code scene opens with the question it answers**, and its steps answer with the reason. After the case, the narration states the general rule and where it stops, names a likely wrong reading when there is one, says what it skips, and ends on what is proven and what to still check.
- **The audience sets the order.** A reviewer's video follows a reviewer's questions: why, approach, how it works, what else it could break, tests. Code scenes go by importance with related hunks together, not file by file. Someone new gets the code as it is today and the terms before the walk. The team overview gets problem, approach, user impact, risk and test status.

## 0.19.0

Five new scene types, chosen from research on how pictures help people understand. A layout should match the shape of the idea (Tversky, Morrison and Betrancourt 2002). Comparisons work best side by side with the differences marked (Gleicher et al. 2011). Program state is easier to follow as frames, objects and arrows that change step by step (Guo 2013, Python Tutor).

- **`compare`.** Two sides, such as before and after, two designs or two stores, row by row at the same height. A row that differs gets an arrow between the sides, and a row that is the same dims behind an `=`. A `verdict` marks the better side green and the worse red. A cell is text or a short code snippet. Steps focus a row, a side (`"side:After"`) or a cell (`"2@After"`).
- **`terminal`.** A shell session in a window. Each command types out, its output prints line by line, and a non-zero `exit` tints the entry red. Long lines wrap, and a long session scrolls instead of shrinking the text. Steps focus an entry or an output line (`"2:3"`). Use it for repro steps, a migration or a test run.
- **`layers`.** Stacked bands in their real order, with the parts inside each band. Use it for a layered architecture, a middleware chain or C4 levels. A `path` sends a request token down through its stops and, with `return`, back up with a reply. `skip` answers early at one stop, such as a rate limiter returning 429, and fades the layers the request never reached.
- **`array`.** A row of cells with named `pointers` above and shaded `ranges` below. Each step can `set` values, `move` a pointer or range, and `show` or `hide` one. Changes animate before the words. Use it for binary search, sliding windows, cursors, ring buffers and off-by-one bugs.
- **`memory`.** Call frames with their variables, and objects with their fields. A value `{ "ref": "c1" }` draws an arrow to that object, so two arrows into one object show aliasing. Steps can re-point a reference, change a value, or show and hide frames and objects. Names may contain "/", such as a cache keyed by URL path.
- The skill now says to pick the scene whose shape matches the idea, and lists which scene fits which kind of idea.
- A pen circle on a narrow item in a dense row, such as one array cell, now hugs the item instead of covering its neighbours.
- `validate` rejects a state step that lights nothing (one that only hides, or sets nothing, with no `focus`), an empty terminal entry, and a terminal prompt too long to leave room for the command. Messages say "an array scene", not "a array scene".

## 0.18.1

- **The browser player no longer stops partway through a voiced walkthrough.** A scene with six or more spoken parts, such as a narration and five steps, kept every clip it had played mounted, and Remotion's player allows five audio tags at once, so playback stopped with "Tried to simultaneously mount 6 <Html5Audio /> tags". Each clip now unmounts when its step ends. MP4 renders were not affected.
- **CI publishes to npm.** After CI passes on main, the Publish workflow publishes `package.json`'s version when npm does not have it yet. It uses npm trusted publishing, so no token is stored: npm checks the run's GitHub identity, and the release gets a provenance statement.

## 0.18.0

- **A voice-over you can follow by ear.** The skill has one section, How the voice talks, for every audience: say what the code does in plain words, keep code names on screen, name each scene's subject, one idea per sentence, explain a needed term once, say why it matters, and say something new in each scene. It shows four before-and-after pairs from the demo. In a blind comparison, three listeners who heard only the voice-over each preferred the new demo narration, rating it 8.3 out of 10 on average against 5.7, with 3 stumbling phrases instead of 8.
- **`validate` warns about spoken text that reads as code.** Narration and every `say` are checked for identifiers, file paths, routes, operators and settings read aloud, a bare status code, a sentence over 25 words, a scene that opens on a bare "It" or "This", and a short list of terms to explain or replace, such as "idempotent", "middleware", "SKU" and "Retry-After". Each warning quotes the phrase and suggests the spoken form. They are warnings, so an existing storyboard still validates.
- **The voice says shorthand in words.** "e.g.", "i.e.", "5s", "200 ms", "20 req/min", an arrow and a version such as "v0.14.0" are read as words, and the subtitles show the same words. Kokoro read them as "ee jee", "fives", "em ess", nothing at all, and "vee zero point one four". Counts and decades such as "100s of requests" and "the 90s", routes such as "/v1/orders" and addresses such as "192.168.1.1" stay as written. Clips voiced from now on say Redis "red-iss", not "ri-deez". A narration with none of these voices exactly as before.
- Every example's narration and steps are rewritten to the new standard. On-screen text keeps its code names.

## 0.17.0

- **Review mode.** Ask for Claude's review, with the new "Review" question or words such as "review it", "with your review" or "find issues", and the video also flags what looks clearly wrong in the branch: an obvious bug, a missing `await` or error path, a wrong condition, a secret in a log, a risky untested path, or a confusing name. It is off by default, and the video otherwise explains the change as before. Claude checks each flag against the code before it goes in, and drops what it is not sure of.
- **Flags are drawn apart from the explanation.** A code step with `"flag": "<id>"` circles its line in the flag's severity colour (`bug` red, `risk` orange, `nit` blue) with the severity and a handwritten note, and the voice says it there as an opinion. A new `review` scene at the end recaps every flag worst first, with its file and line, under "Claude's review" and "My opinion, checked against the code". A review with no flags has no recap.
- **review.md.** The storyboard's new `findings` hold the flags, each with a severity, a file and line, a claim and its evidence. `validate` writes them to `review.md` in the run's directory as `file:line` bullets with their evidence, and `render --out` writes a copy beside the MP4, named after it. mr-cast replaces or removes only a `review.md` it wrote. `validate` and `outline` count them, as in `review: 1 bug, 1 risk, 1 nit`.
- `validate` checks that each finding's file and line are in the diff, its severity is `bug`, `risk` or `nit`, and it has evidence. It checks that each `flag` sits on the step whose lines hold the finding's line, requires the recap when there are findings and rejects it when there are none. It warns about a finding no code step flags, and a flagged step whose words do not sound like an opinion.
- Review mode takes no command-line flag: a storyboard with `findings`, even `[]`, is a reviewed one. A storyboard without them renders exactly as in 0.16.
- The skill reads `references/review.md` when review is on, and its last reply lists the flags. `examples/review/` and `scripts/review-demo.sh` are a password reset change with a planted bug, risk and nit.

## 0.16.0

- **Node 22.12 or newer.** mr-cast now needs Node 22.12 or newer, and Node 24 LTS is recommended. Node 20 reached end of life in April 2026, and Mermaid 12 needs 22.12. Node 22, 24 and 26 are tested. The launcher no longer avoids Node 26: the render hang seen with Homebrew's Node 26 no longer reproduces, with Homebrew's 26.8 or nvm's 26.12.
- **No known vulnerabilities.** `npm audit` reported 9 (3 high) in 0.15, from the image library sharp and from onnxruntime's install helper, both pulled in by the voice. It reports none now, for this repository and for a plain `npm install` of the package. Transformers.js is 4.3 (with onnxruntime 1.30 and sharp 0.35), Mermaid is 12.2, and the rest are on their latest releases. Voices, stills and videos are unchanged. Every example renders the same pixels as in 0.15, and Mermaid diagrams keep their layout and flat look. A narration clip can run up to about 0.2 seconds shorter or longer, from the new onnxruntime, with the same words.
- **Smaller install.** The voice wrapper is now part of mr-cast instead of the `kokoro-js` package, which held back the security fixes. It downloads a voice (about 0.5 MB) into `~/.cache/mr-cast/models` the first time you use it, instead of shipping all 54 voices (27 MB).
- **Dependency upgrades rebuild the video bundle.** The cached render bundle was reused while `src/` was unchanged, so an upgrade that changed only dependencies, such as React or Mermaid, rendered with the old ones until `mr-cast prune cache:bundle`. The cache key now includes the package version and the lockfile.
- `mr-cast upgrade` also updates a `pnpm add -g` install, with pnpm.
- For contributors: the repository uses pnpm (`corepack enable`, then `pnpm install`), CI runs on every push and pull request, and Renovate keeps dependencies current. See [SECURITY.md](SECURITY.md).

## 0.15.0

- **Settings flags apply to one command.** `--audience`, `--simple`, `--pace`, `--speed`, `--voice` and `--no-voice` no longer stick to a run. Since 0.12 they were saved in the run's `meta.json` (and the pace and voice in `voiceover.json` since 0.9), so an `outline --pace faster` to compare lengths left every later render faster. Now each flag applies to the command it is given to, and a command without it uses the default: audience familiar, normal pace, voice `af_heart`, voiced. Pass the same flags to each command; the skill now does, and the commands `extract` and `init` suggest next carry them. Clips voiced at another pace or in another voice stay in the run, so going back to them voices nothing again. Older `meta.json` files keep their `settings` and `style` keys, which are ignored. The audience and pace you chose last are still offered first in the questions, marked "(Last time)". `--voice` with `--no-voice` is now an error, and `voice` takes `--no-voice` and then voices nothing, so the same flags can go to every command.
- **Pen marks draw on what is there.** A marked step first brings its items to rest, moving the camera, drawing its messages or events in and lighting them, and only then draws its mark, which completes before the step's words. In a long sequence the circle used to start while the camera was still scrolling and the step's messages were still appearing, so it circled empty space for a moment. Every scene now settles a step in half a second (the sequence and code cameras ease instead of springing, a step's messages draw in together, timeline events land within it), and a marked step's lead is 0.4 seconds longer for the pen.
- **Flowcharts draw larger.** A top-to-bottom graph gives each row only the height its own shapes need instead of a diamond's, its diamonds can be lower, and its shapes widen when that lowers them. The gallery's flowchart draws at 0.84 of full size instead of 0.65, its text 19 to 23 pixels instead of 15 to 18. Left-to-right graphs lay out as before, apart from lower diamonds. Top-to-bottom graphs without decisions keep their rows, a little closer together where no group border runs between them.
- **The same text on every system.** Text is drawn in Inter and code in JetBrains Mono, bundled with mr-cast under the SIL Open Font License, instead of the system font, which was SF Pro on macOS and something else on Linux. The text fit is measured from these files, so a video lays out the same on macOS and Linux. Stills and renders wait for the fonts before the first frame, and the player before it first paints. Inter is a little wider than SF Pro, so some text wraps or shrinks where it did not, and a text that only just fitted in 0.14 can now fail `validate` with its fit error. The player bundles 64 kB more font files.

## 0.14.0

- **No text is cut.** Every label, caption, bullet, note, cell, title and callout wraps to the lines its place allows, then shrinks to the smallest size it still reads at. 0.13 cut about twenty kinds of text with an ellipsis or a line clamp, dropped a card's caption under a two-line title, and dropped an intent card's seventh bullet. Text that does not fit at its smallest size is drawn at that size, and `validate` fails, naming the scene, the item, the exact text and a fix, such as `scenes[2].messages[4].label: "..." does not fit its message label, even at 15px; shorten the label, or split the message in two`. A file's name or path, a hunk header and a line of code shrink with a warning instead, since the author cannot shorten them; code shrinks down to 10px rather than lose a character, and in the split view `validate` says to use the morph view.
- `validate` and the player share one text fit, `shared/textfit.mjs`, and `validate` runs the player's own layout code (bundled with esbuild) to decide what fits, so the two always agree. Widths come from `shared/font-metrics.mjs`, measured per character, weight and size, with kerning, in the browser that renders stills and videos: a drawn line comes within a pixel of its measured width. Its character-count guesses about long cells, captions, annotations, events and file notes are gone.
- **Inline markup.** On-screen text takes `**bold**`, `` `code` `` chips, `==marked==` highlights and `[words]{tone}` in `good`, `bad`, `warn`, `accent` or `neutral`, for the one word or value a sentence is about. `validate` fails on unclosed markup or an unknown tone, with its column, and warns when most of a text is styled. Markup in narration, `say` and pen notes is dropped before the voice and the subtitles, with a warning. The demo and the gallery style a few words.
- **Long sequences scroll.** A sequence keeps its rows readable, at least 46px apart, and grows a row for a label or note that wraps to three lines. One taller than the frame scrolls under its pinned participants: each step eases the camera to its messages, and without steps the camera pans from first to last while the narration speaks. A still shows where the last step leaves it. `validate` warns past 24 messages, up from 12.
- **Flowcharts.** The `arch` scene is now `graph` (`arch` still works). A graph node takes a `shape`: `card` (the default), `decision` (a diamond holding a question, with its outgoing edges' labels as the answers), `terminal` (a pill for a start or an end) or `step` (a plain box). Edges meet a diamond at its points. A graph with a decision lays out top to bottom, draws still arrows and is headed Flowchart. Focus, pen marks, badges, `change` and `highlight` work on every shape, and `validate` warns about a decision with fewer than two branches or an unlabelled branch. The gallery walks a flowchart of its timeout job.
- The intent card takes at most 6 bullets; `validate` now fails past 6 instead of warning and dropping the rest.
- A still of a graph scene is named `scene-NN-graph.png`.
- The skill teaches flowcharts and when to prefer a state, sequence or flow scene, long sequences, the fit errors and markup.

## 0.13.0

- **Pen marks.** A step can draw by hand on what it points at: `"mark"` is `circle`, `underline`, `box`, `arrow`, `strike` or `cross`, with an optional handwritten `"note"` of up to 40 characters. The mark goes on the step's first `focus` ref, or on a code step's lines, or on a `"token"` such as `"max: 20"` that occurs once on them. It draws itself in the half second before the step's words and fades when the next step starts. The note sits where it covers the least, never on the target.
- Every scene with focus steps takes marks: arch nodes, edges and groups, sequence participants and messages, er tables, fields and relations, states and transitions, table rows, columns and cells, chart labels, series and values, timeline events and spans, files, test cases and gaps, intent bullets, and code lines and tokens. Each scene places them from its own layout, so stills and renders match.
- `validate` checks `mark`, `note` and `token`, and warns when a scene marks more than 2 steps. `outline` counts the marks.
- The skill teaches when to mark: the one thing a sentence is about on a busy screen, a risky value, a missing piece, and rarely.
- The demo, gallery and people examples each draw a mark. The demo's arch scene now walks its graph in steps, and its wiring scene walks two steps.
- The player bundles the Caveat typeface for notes: 51 kB of font, about 7 kB more JavaScript gzipped.

## 0.12.0

- **One entry instead of four.** `/mr-cast` replaces the `mr-cast-review` and `mr-cast-explain` skills and the `/mr-cast-render` and `/mr-cast-explain-render` commands. It takes the source from your words and arguments ("this branch", a base branch, "animate that"), else from what exists: the branch's changes, an explanation Claude just gave, or both, when its first question asks which. With neither, it says what it makes and stops. The `/` menu is now `/mr-cast`, `/mr-cast-prune` and `/mr-cast-upgrade`.

  | Before | After |
  |---|---|
  | `/mr-cast-review [base]` | `/mr-cast [base]` |
  | `/mr-cast-render [base]` | `/mr-cast mp4 [base]` |
  | `/mr-cast-explain` | `/mr-cast` (after Claude explains something) |
  | `/mr-cast-explain-render` | `/mr-cast mp4` (after Claude explains something) |
  | `/mr-cast-prune`, `/mr-cast-upgrade` | unchanged |

  Reinstalling the skills (any `mr-cast` command after `npm install -g`, or `mr-cast install-skill`) deletes the old skills and commands. Start a new Claude Code session afterwards.
- **MP4 is a word, not a command.** "mp4", "video file", "render", "save" or "share" in the request, or `/mr-cast mp4`, makes an MP4. Otherwise the player starts. "Just make it", "use the defaults" and "no questions" skip the questions. "Render" no longer does.
- **Last choices first.** The audience and pace you chose last are offered first next time, marked "(Last time)". They are kept in `~/.config/mr-cast/last-choices.json`.
- **One set of commands for both sources.** `mr-cast extract` and the new `mr-cast init --title` (was `explain init`) each start a run in `.mr-cast/<name>/` and make it the current run. `snippet`, `validate`, `outline`, `voice`, `play`, `render` and `still` work on the current run, whatever its source, or on `--name <slug>`. `extract` without `--name` names the run after the branch. `mr-cast explain <command>` still works, and `--dir` reaches walkthroughs that 0.11 left in `.mr-cast/` or `.mr-cast/explain/<name>/`.
- **A run keeps its settings.** `--audience familiar|new|overview` (`new` is the simple style, and `--simple` still works), `--pace`, `--speed`, `--voice` and `--no-voice` are given once to `extract` or `init`. A flag on a later command changes them from then on. A rerun of `extract` now keeps the simple style instead of dropping it.
- `mr-cast status` prints the branch's commits and files ahead of its base, the uncommitted files, and your last choices. The skill decides the source from it.
- `mr-cast help` shows the commands you run yourself first and the skill's pipeline after. `help --all` adds `voice`, `still` and the rarer options.
- The skill reads its shared steps from `SKILL.md`, and the steps for one source from `references/branch.md` or `references/explanation.md`, so a run reads less text than before.
- **Arch graphs fill the frame.** Groups and runs of ungrouped nodes share a column when their layers do not overlap, so grouped graphs are no longer a wide staircase: a 12-node top-to-bottom graph with five groups draws at 0.61 scale instead of 0.47. When the frame has room across, cards widen so long titles keep the full font.
- **One title size per graph.** Every card in an arch graph shares one title font, so a long title such as "On-call engineer" no longer leaves its card smaller than its neighbours. A one-word title too wide for its card shrinks instead of breaking mid-word.
- **Edge labels stay clear.** Each gap between layers is sized for its labels and for group borders and names, and a label is placed along its edge clear of nodes, group borders, group names, other labels and, where possible, other edges. Top to bottom, a group's name sits at the end of its box away from incoming edges. Edge labels are 19px and group names 18px (were 17 and 16).
- **Change marks mean the diff.** `change` (and an older `modified`) now only says what the diff does to an item. For attention there is `highlight`, a soft white glow with no word that never reads as a change, on sequence messages, er tables, fields and relations, states and transitions, timeline events and spans, and arch edges as well as nodes. Sequence messages take `change` like every other item, so a message can be NEW or REMOVED, not only changed. An explanation's older `modified: true` on a message becomes a highlight, as on a node. A highlighted node no longer gets a KEY badge; write `"badge": "key"` where the word matters.
- **Badges of your own.** `badge` (up to 14 characters) and `tone` label nodes, messages, er tables, fields and relations, states and transitions, table rows, timeline events and spans, files entries and test cases with a word of your own, such as `"hot path"` or `"owner"`, next to its change badge.
- **One set of words for a change.** Badges, legends, code headers and the tests scene all say NEW, CHANGED and REMOVED. Code headers said ADDED, MODIFIED and DELETED, and legends said added and modified.
- **`validate` checks the marks.** In a diff walkthrough it warns when more than 60% of a diagram's items are marked as changed, when an er table or field, a state or a table row marked `added` or `removed` names nothing on the diff's changed lines, and when a files entry's `change` disagrees with the diff. In an explanation it warns about any change mark unless the storyboard or scene sets `"explainsChange": true`. It warns when a badge is a change word.
- An arch edge between two changed nodes is drawn plain unless it has its own `change`. It used to turn blue, which read as changed.
- A tests scene can rename its panels with `titles` (`subject`, `proves`, `gaps`, `none`).
- The demo and gallery examples mark only what their diffs change.

## 0.11.1

- Fixed: the player played at two thirds of real time (20 frames a second instead of 30), so the voice ran ahead and was pulled back every two seconds, which sounded slow and stuttering. The page rebuilt the Player's `inputProps` on every frame, and each rebuild restarted Remotion's frame clock.
- `play` and `render` print `mr-cast: pace: slower (saved; pass --pace normal to change)` when they use a pace that is not normal.

## 0.11.0

- **Diagrams of anything, not only services.** Arch nodes and sequence participants share one card: any [Lucide icon](https://lucide.dev/icons) by name (`user`, `headset`, `building-2`, `database`, ...), a free `caption`, a `change` (added, removed, modified) drawn as in the er and state scenes, a `highlight` for a key part, and a `tone`. A storyboard can now show customers, teams and the relationships between them as well as a system. Flow actors take an icon and a tone too.
- **Arch edges, layouts and groups.** An edge takes a `direction` (`forward`, `both`, `none`), a `style` (`flow`, `solid`, `dashed`) and a `change`. `"layout": "TB"` lays a graph out top to bottom. Nodes with the same `group` are drawn inside one labelled box.
- **Move the viewer's attention.** Every diagram's `steps` take `focus`: one ref or several, such as a node, an edge `"a->b"`, a group, an ER field `"orders.status"`, a table cell `"Value@2"`, a chart series or value `"after@p99"`, a timeline span, a test gap or an intent bullet. What a step focuses lights half a second before its words while the rest dims. Arch, intent and tests scenes take steps for the first time.
- `validate` checks icon names, node, group and edge references and every focus ref, and suggests the closest name when one is wrong. `outline` shows an arch scene's groups and layout.
- **Older storyboards still work.** `kind` and `modified: true` on nodes, and the older step keys (`messages`, `events`, `entity`, `state`, `transition`, `label`, `row`, `path`), are rewritten to the new fields when a storyboard is loaded. In an explanation, an older participant's `modified` now shows KEY instead of CHANGED, as arch nodes already did. A sequence participant without `kind` no longer shows a generic box icon and "participant" caption.
- Timeline steps now dim the events and spans they do not focus, like every other diagram.
- `examples/people/` explains how a support ticket gets resolved, with no code. The skills teach the new fields and when to step the focus.
- Fixed: a timeline span too short for its label no longer has the label covered by the next span.
- The player bundles every Lucide icon so any name resolves in stills and renders without waiting: about 640 kB more JavaScript (170 kB gzipped), served locally.

## 0.10.0

- **Diagrams draw before the voice.** Every scene type has a build time in one table in `shared/timing.mjs`, at most 1.8 seconds, and its narration starts 0.3 seconds after the build. Sequence messages, timeline events, chart bars, state and ER changes, tests and table rows no longer arrive spread over the scene, so the voice never names something that is not on screen yet. Long builds stagger faster instead of waiting longer.
- **Steps on diagrams.** `sequence` (`messages`), `timeline` (`events`), `flow` (a `say` on each step), `state` (`state` or `transition`), `er` (`entity`) and `chart` (`label`) take `steps` with their own spoken words, like code, table and files steps. Sequences and timelines reveal each step's items 0.5 seconds before its words; state, ER and chart scenes draw everything first and light each step's item while the rest dims. `validate` checks every reference, and `outline` counts the spoken steps.
- The skills teach when to walk a diagram in steps, and simple mode walks every sequence, flow and timeline that way. The gallery and both demos use diagram steps.

## 0.9.0

- **Choices before the video.** The skills ask who the video is for (a reviewer, someone new to the code, or a quick overview for the team), which areas to go deeper on, and the pace. All three are multiple choice with the recommended answer first, and any your request already answers are skipped. A quick overview is a new mode with diagrams and little code. Before a render, approving the outline takes one click. The player skips that step.
- **Calmer pacing.** A scene builds for a second before the voice starts, and new code is drawn by then. Each step lights 0.5 seconds before its voice names it and holds 1.2 seconds after. Silent scenes read at 130 words a minute instead of 160. Subtitles follow each sentence of the voice instead of drifting through the pauses.
- **Pace and speed.** `--pace slower|normal|faster` on `voice`, `play`, `render`, `validate` and `outline` sets the voice's speed and the length of every pause. `--speed <0.5-2>` sets the speed alone. Both are saved in `voiceover.json`. A new speed voices the narration again.
- **Steps on table and files scenes.** Each row or file can carry its own spoken words and lights just before them. Without steps, the spotlight now follows the narration instead of running ahead of it.
- **Chapter markers in MP4s.** Rendered videos carry one chapter per chapter title.
- **Player speed control.** The browser player plays at 0.75x, 1x, 1.25x or 1.5x.
- `validate` warns when the narration over an `arch` or `sequence` diagram runs past 35 words.
- Fixed: the browser player now reloads when storyboard.json changes.

## 0.8.0

- **Simple mode.** Ask for a walkthrough "line by line", "like I'm new to this", "ELI5" or "for a non-native speaker", or pass `--simple` to `extract`, `explain init` or `/mr-cast-render`. Code is explained one line or small group at a time in short, plain sentences. `validate` checks step size, line coverage and sentence length.
- **Code steps.** A code scene can carry `steps`, each a line range with its own spoken words. The highlight moves when its words start, and the subtitle shows the same words.
- **Context beyond the diff.** `mr-cast snippet <file>:<a>-<b>` adds unchanged source, such as callers, types or config, to a diff walkthrough. Snippets survive a rerun of `extract`.
- **New scenes.** `table` (rows with added, removed and changed values), `chart` (bar and line, with before and after badges), `timeline` (events and spans on a time axis), and `files` (the change as a file tree with line counts and notes).
- **Upgrading.** `mr-cast upgrade` installs the latest version and refreshes the skills. Commands print a one-line notice when a newer version is on npm, from a check that runs in the background at most once a day. After `npm i -g`, the next command refreshes the installed skills. Ask Claude to "upgrade mr-cast" through the new `mr-cast-upgrade` skill.

## 0.7.0

- `mr-cast prune` lists walkthroughs, rendered videos, stills, voice clips and cached downloads with their sizes, and deletes the ids you pass. The `mr-cast-prune` skill asks which to delete.

## 0.6.1

- `install-skill` records what it installs and removes skills that later versions renamed. `mr-cast uninstall-skill` removes them all.

## 0.6.0

- Skills renamed to `mr-cast-review` and `mr-cast-explain`, with `/mr-cast-render` and `/mr-cast-explain-render`. Several renders can run at once. Rendered videos are named after the walkthrough title. `mr-cast --version`. The skills show an outline and ask before rendering.
