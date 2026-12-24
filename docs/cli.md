# Command reference

`mr-cast help` lists the commands you run yourself first, then the ones the skills run. `mr-cast help --all` adds every option.

Run the commands from inside the repository the video is about. Output goes to `.mr-cast/`, which `extract` and `init` add to `.git/info/exclude`.

## Commands

| Command | What it does |
| --- | --- |
| `mr-cast install-skill` | Installs the `mr-cast`, `mr-cast-prune` and `mr-cast-upgrade` skills into `~/.claude`, or `$CLAUDE_CONFIG_DIR`, and removes what earlier versions installed there. |
| `mr-cast uninstall-skill` | Removes every skill mr-cast installed. |
| `mr-cast status` | Prints the branch, the commits and files it has ahead of its base, the uncommitted files, and the pace and voice you chose last time. The skill picks the video's source from it. |
| `mr-cast extract [base] [--working] [--description file]` | Starts a walkthrough of the branch's diff in `.mr-cast/<branch-slug>/`. It diffs `base...HEAD`, writes `hunks.json`, `meta.json` and `map.json`, and prints the change map and then a compact hunk index with line numbers (its first line says they are the file's own: `+` numbers are the new file's, which `lines` takes in code, flow and compare cells, and `-` numbers the old file's, for `oldLines` and a compare cell's old side), source files first, then tests, docs, config and routine. `--working` diffs the merge base against uncommitted changes. `--description` reads the merge request's title and text from a file you saved; mr-cast never calls `gh` or `glab`. Running it again on the same branch keeps the storyboard and the snippets. The change map is described under [The change map](#the-change-map). |
| `mr-cast hunk <id>...` | Prints the named hunks of the current run in full, with line numbers. When a diff has more than 600 changed lines, `extract` prints each hunk's header and first two changed lines only (unless you pass `--max-lines`), and this prints the rest. |
| `mr-cast map` | Prints the current run's change map again, from `map.json`. |
| `mr-cast init --title text [--reset] [--quick]` | Starts a walkthrough of an explanation in `.mr-cast/<title-slug>/`, in the git repository or in the current directory outside one, and prints its path. A slug already in use gets a numbered suffix such as `-2`. The same title reopens the walkthrough and keeps its storyboard and snippets. `--reset` deletes them. `--quick` starts a quick video in `.mr-cast/quick-<title-slug>/`, and needs `--title`. The player ends a quick video on three phrases to say to Claude next: "go deeper", "the whole branch" and "save it". A later `init` of the same title without `--quick` starts the full video from the quick one's storyboard, snippets and voice, unless the full video already has a storyboard or snippets, or `--reset` is given. |
| `mr-cast snippet <file>:<start>-<end> ...` | Adds those lines of unchanged source to `hunks.json` as snippets `s1`, `s2` and so on, and prints each with the file's own line numbers. Each snippet holds at most 80 lines. `<file> <start>-<end>` also works, and adding the same range again keeps its id. A later `extract` keeps the snippets. |
| `mr-cast plan [--port N] [--no-open] [--idle-exit minutes]` | Checks the run's `plan.json`, serves the plan page at `http://127.0.0.1:4747/plan`, and opens the browser. The page writes each pick into `plan.json`, and reloads when `plan.json` changes. It replaces a plan server already running for the run, and exits like `play` when no page is open. See [The plan](#the-plan). |
| `mr-cast schema [type...\|all]` | Prints the storyboard's TypeScript schema from `src/types.ts`. With a scene type such as `array`, it prints that scene's interface and the types only it uses, then one line naming the shared types it refers to. Several types at once print each scene once and the shared part never. Alone, it prints the storyboard and the shared types: what every scene has, and any type two or more scenes use. `all` prints everything. |
| `mr-cast validate` | Checks `storyboard.json` against the schema and `hunks.json`, and against `plan.json` when the run has one. Prints the length. Exits 1 on errors. `--read-only` writes nothing: no `review.md`, `reading.md`, `guide.md` or plan picks, and no remembered choice. For a branch video with a `brief`, it also prints one line on the six answers and writes `guide.md`, the brief in plain words. Every video gets a `scenes:` line with the count of each scene type. See [Checks on a branch video](#checks-on-a-branch-video). |
| `mr-cast outline` | Prints a short plan of a valid storyboard to show before rendering: the title, one line per scene with its type, chapter and contents, and the length, with the `brief:` and `scenes:` lines. |
| `mr-cast steps [sceneIndex...]` | Prints each step's words beside what it lights and what it changes on screen, with the highlight warnings. Code scenes are left out. |
| `mr-cast still [sceneIndex...] [--out dir] [--step k]` | Renders a PNG of each scene's end state, just before it fades out, into the run's `stills/`. Scene indexes start at 0. With `--step k`, it renders each scene as its step k ends, just before the next step starts, into `scene-NN-type-step-k.png`; every scene it renders must have that step. |
| `mr-cast voice` | Speaks each scene's narration and each step into the run's `audio/` and writes `voiceover.json`. Only changed text is spoken again. |
| `mr-cast play [--port N] [--no-open] [--idle-exit minutes]` | Serves the player at `http://127.0.0.1:4747` and prints its URL at once, voices the narration with its progress on one line, then opens the browser. See [The player](#the-player). |
| `mr-cast render [--out file.mp4]` | Voices the narration, then renders a 1920x1080, 30 fps MP4 with the voice, burned-in subtitles and chapter markers, and prints its path. See [Render](#render). |
| `mr-cast prune [id...] [options]` | Lists what mr-cast stored, with sizes, or deletes exactly what you pick. See [Prune](#prune). |
| `mr-cast ps [--json]` | Lists the mr-cast processes running: players, plan pages, renders, and their voice children. See [Running processes](#running-processes). |
| `mr-cast stop <pid\|run\|all> [options]` | Stops the processes you pick, with their children. See [Running processes](#running-processes). |
| `mr-cast upgrade [--check]` | Updates mr-cast to the latest version and reinstalls the skills. `--check` only reports the versions. See [Upgrade](#upgrade). |
| `mr-cast voices [--sample engine:name] [--out file.wav]` | Lists the voice engines, whether each model is downloaded, and their voices. `--sample` voices one sentence into a WAV file. See [The voice](#the-voice). |
| `mr-cast version` | Prints `mr-cast <version> (node <version>)`. Also `--version` and `-v`. |

`extract` also takes `--context N` (context lines per hunk, default 4), `--max-lines N` (changed lines shown per hunk in the index, default 14) and `--all-files`. Without `--all-files`, `extract` skips lockfiles, minified files and build output.

## The change map

`extract` prints the map before the hunk index and writes all of it to `map.json` in the run. It is read from git and the working tree; nothing needs a network.

- **Said by the author:** each commit's short sha, subject and body, oldest first, and the `--description` text.
- **Files by kind:** source, tests, docs, config and routine (lockfiles, generated files, snapshots, pure renames). Each file shows new or modified, `+` and `−`, and its hunk ids, largest first. Modified source files are listed apart from new ones.
- **Tests and the files they name or import:** for each changed test file, the changed source files it imports or names (or is named after; it may only mock one), and the test names it adds. Only tests are counted: `it(`, `test(` and their `.each`/`.only`/`.skip`/`.todo` forms, `def test_`, `func Test`, `#[test]` fns and `@Test` methods. Group names (`describe`, `context`, `suite`, `class Test…`) are listed apart as `groups` in `map.json` and are never counted. Changed source files that no changed test file names or imports are listed under "no changed test file names these; a test may still reach them". That list is a text match on file names and imports, and it is the `untested` key of `map.json`: a file on it is one no test file names, not one nothing tests, since a test can reach a file without naming it. Read the tests before saying a file is untested. `validate` warns the other way: when `brief.proof.untested` or a tests scene's gap names a file the map lists as covered, it says which test file names or imports it, and that it may mock it.
- **Used elsewhere:** for names declared on changed or removed lines of modified source files, the count of files outside the diff that use the name, and up to three paths. This is a text search (`git grep -w`), not a call graph, so it can list false matches. It searches at most 40 names, skips names under 4 characters, and gives each search 3 seconds.

## Checks on a branch video

`validate` warns about these, and none stops a render, so a storyboard written before the brief still passes. Each warning states a fact and what to look at; none says which scene to use. `validate`, `outline` and the skill's hook print three lines:

```
brief: why ✓ (description) · case ✓ · approach ✓ 3 decisions (2 stated, 1 mine) · parts 4, core 2 · proof ✓ 0 tested, 4 untested · check 3 · ask 1
core on screen: Finding and checking refs 14 of 386 changed lines · Chips and walkthrough 10 of 980
scenes: 12 · code 3, text 1, graph 1 · longest run: 3 code
```

An answer that is `"unknown"` reads `proof unknown`, and a missing one `proof ✗`. The second line is a fact, with no warning or threshold: for each `core` part, how many of the changed lines (added plus removed) of its hunks some scene draws. A code scene counts the lines its frames put on screen (lines its own steps crop away, or no frame reaches, do not count), a `flow` step's `code` the lines of its range, a compare hunk cell the lines it reads, and a code scene on a snippet (`mr-cast snippet`) the added lines of a hunk of the same file that sit on the snippet's lines, since the snippet keeps the file's line numbers; a tests scene or a reading item names a hunk but draws none of its lines. The hook prints all three lines after a write that passes, as context for Claude. When the write fails, it prints the errors instead.

- **The brief:** a branch video with no `brief`; a question with no answer and no `"unknown"`; a question no scene `answers`.
- **Places that do not exist:** a `cite`, a commit in `why.source`, a part's hunk, or a `check` line that is not in the diff or the repository.
- **Parts:** a hunk of a source or test file that is in no part and not in `skipped`; a modified source file no part holds; a `core` part none of whose hunks a scene shows or cites; a core or support part with no `does`; a `does` past 100 characters; an `after` that names no part.
- **Proof:** `proof.tested` empty (or `"unknown"`) while the map lists changed tests; `why.source` of `inferred` or `unknown` while the map has a commit body or a description.
- **The mix of scenes:** 4 or more scenes of one type in a row; a flow `payload` that reads as a sentence (6 or more words and no digit, quote, bracket, equals sign or colon); a diagram that repeats an earlier one (at least 3 labels, 70% of them in the earlier diagram); a `case` with a before and an after that no scene puts on screen; changed tests whose names no scene draws and no scene shows as a hunk.
- **Tests scene:** a test whose `name` is none of the test names the map says the branch adds ("no test this branch adds has this name"); a count of tests stated in the scene's narration, title, subject or a callout that is not the map's number. The scene's own footer reads "5 of 23 tests this branch adds" when the diff adds named tests, so nobody types it.
- **Code never seen:** a code scene whose hunk is longer than the frame draws and no step brings the rest into view. The lines never seen are named.

## Runs

Each walkthrough is a run: one directory in `.mr-cast/`, made by `extract` or `init`. The new run becomes the current one, recorded in `.mr-cast/.current`. Later commands work on the current run and print its name on stderr.

- `--name <slug>` on `extract` or `init` names the run. On a later command, it picks that run instead of the current one. A slug is lowercase letters, digits and dashes. `explain`, `audio` and `stills` are reserved for the folders of older versions.
- `--dir <path>` points a command at any other directory, such as a walkthrough made by mr-cast 0.11.

Several runs can render at once, in one repository or in several, and they share the voice models in `~/.cache/mr-cast`. A voice model download takes a lock, so a second voice-over waits for the first download.

## Settings flags

`extract`, `init`, `plan`, `validate`, `outline`, `steps`, `voice`, `play`, `render` and `still` take these flags. A command without a flag uses the default, so pass the same flags to each command of a walkthrough.

| Flag | What it does |
| --- | --- |
| `--audience preread` | Makes a [pre-read](storyboard.md#pre-read): no code on screen, and the reading order in `reading.md`. |
| `--pace slower\|normal\|faster` | The voice's speed and the pauses around it. The default is `normal`. |
| `--speed x` | The voice's speed alone, from 0.5 to 2. It overrides the speed that `--pace` sets. Chatterbox speaks at its own speed and refuses it. |
| `--voice engine:name` | The voice: `tiny-voca:m2` (the default), `tiny-voca:f2`, or `chatterbox:demo` ([ADR 55](adr/0055-chatterbox-turbo-voice-option.md)), more natural but about as slow to voice as the video is long, with a 0.5 GB download on first use. A name alone, such as `f2`, works too. `mr-cast voices` lists them. |
| `--engine tiny-voca\|chatterbox` | The voice engine. Alone, it picks its default voice, such as `tiny-voca:m2`. |
| `--no-voice` | A silent walkthrough, with subtitles timed for reading. |

`--audience` also accepts `familiar`, `new` and `overview`, and these commands also accept `--simple`, so skills from before 0.25 keep working. All four make the plain video, the same as no flag. Any other `--audience` value is an error.

Each of these commands records the audience it ran with in the run's `meta.json`, the plain video when no flag names one. The skill's hook validates `storyboard.json` with that audience, so it checks the run as its latest command did.

mr-cast remembers your last pace and voice in `~/.config/mr-cast/last-choices.json`, or under `$XDG_CONFIG_HOME` when that is set. `mr-cast status` prints them.

## The voice

`play`, `render` and `voice` read the narration aloud with a small text-to-speech model that runs offline on the CPU, inside mr-cast's own renderer:

| Engine | Model | First use downloads | Voices |
| --- | --- | --- | --- |
| `tiny-voca` | [tiny-voca](https://huggingface.co/n4ze3m/tiny-voca), Apache 2.0 | About 27 MB into `~/.cache/mr-cast/tiny-voca`, each file checked against a pinned sha256 | `m2` (male, the default) and `f2` (female), American English |

It reads English only. A sentence in another script is skipped.

- `mr-cast voices` lists each engine, its size and whether it is downloaded, then its voices with a description. It marks the default and the voice you chose last.
- `mr-cast voices --sample <engine:name>` voices one sentence into a WAV file and prints its path, so you can hear a voice before you choose it. `--out <file.wav>` names the file, and `--pace` or `--speed` sets its speed. The first sample downloads the model.
- `--voice <engine:name>` picks the voice, such as `--voice tiny-voca:f2` or just `--voice f2`. A voice of an older version, such as `kitten:luna` or `af_heart`, picks the closest one, the female or the male voice, and says so in one line.
- `--pace slower` is speed 0.85 with pauses 1.5 times as long. `--pace faster` is speed 1.15 with pauses 0.85 times as long. `play` and `render` print `mr-cast: pace: slower` when the pace is not `normal`.
- `--no-voice` makes every scene silent and timed for reading at 130 words a minute, scaled by the pace.

Each spoken text, a scene's narration or a step's `say`, is one clip in the run's `audio/`, named by a hash of the voice with its engine, the speed and the text. A rerun speaks only the texts that changed, and each voice and speed keeps its own clips. `voiceover.json` records when each sentence of a clip starts and ends and when each word starts, so the subtitles light each word as it is said.

The voice reads a few written forms as words. "e.g." becomes "for example", "5s" becomes "5 seconds", "200 ms" becomes "200 milliseconds", an arrow becomes "to", and "v0.14.0" becomes "version 0 point 14 point 0". The subtitles show the same words.

If the model cannot load, for example offline on the first run, `play` and `render` warn and continue without a voice, and `mr-cast voice` exits 1.

## The player

`mr-cast play` prints the URL at once and opens the browser when the voice is ready. A page opened earlier waits for the voice. If the voice fails, the page opens silent and says so.

A second `play` of the same run stops the first player and its voicing, then starts, so it runs with the new command's flags. A voice model download the first player started keeps running, and the second waits for it instead of starting over. A player exits by itself once no page has been open for 30 minutes, counted from the last page closing, or from the start when none opened. It does not count while any voicing runs, the first or an edit's, and counts from the start again once the voicing ends. `--idle-exit <minutes>` changes the limit, and `--idle-exit 0` keeps it running until stopped.

When `storyboard.json` changes, the page keeps playing its version and shows "Updating..." until the changed narration is voiced, then reloads once. The speed control goes from 0.75x to 1.5x. With a `plan.json`, the player has a **Plan** tab. For a pre-read, it has a **Reading order** panel. A branch video's reading panel lists its check-first places.

A branch video with a `brief` has a **guide panel** where the reading panel sits (a pre-read keeps its reading panel). It lists the six questions with the brief's short answer to each, marks the ones the video has reached, and jumps to the first scene that answers one when you click it. An answer that is `"unknown"` reads "Not stated". Under the questions are **What each part does**, one line for each part that has a `does`, then **Open first**, one line for each `check` place, which jumps to the scene that shows it, and **Ask the author**. It starts closed; the `G` key or **Show the guide** shows it, and `G` hides it again. It is part of the page and not of the video, so the MP4 never has it, and on a small screen it stacks under the chapter list. Each chapter in the sidebar carries a small label for the question its scene answers, unless the chapter is named for it: Why, One case, The idea, The parts, Proof or Check first.

## Render

`mr-cast render` writes the MP4 in the run's directory. It names the file after the storyboard title, or else the run's name, or else `walkthrough.mp4`. `--out file.mp4` writes it somewhere else. When the run has a `review.md`, a `reading.md` or a `guide.md`, `render --out` also writes a copy of each beside the MP4, named after it, such as `demo.review.md`, `demo.reading.md` and `demo.guide.md`.

mr-cast draws the frames itself, with a renderer that comes with it, and writes the MP4 itself too: the picture as H.264 and the voice as AAC, which every browser and video player plays. It needs no ffmpeg or other program. Frames that repeat the one before are left out of the file, which a video player shows as the earlier frame held; `MR_CAST_CFR=1` writes every frame instead. The voice-over and the chapter markers go into the same MP4. A scene type the renderer does not draw yet shows a card naming the type.

## Picture downloads

`mr-cast validate` downloads the http(s) URL of an image scene or a compare cell into the run's `images/` folder. It downloads only from the public internet. It resolves the host first and refuses the URL when any address of the host is loopback, private (RFC 1918 or IPv6 ULA), link-local (such as the cloud metadata address 169.254.169.254), `0.0.0.0`, `::` or another reserved block, IPv4-mapped IPv6 included. It then connects to the address it checked, so a second DNS answer cannot change it. It follows at most 5 redirects, and checks the scheme, host and address of each one again. A refused URL fails `validate` with the reason, such as `its host is a private, local or reserved address, which mr-cast does not download from`. To show a picture from your own network, save it in the run directory or the repository and give its path.

`MR_CAST_IMAGES_ALLOW_LOOPBACK=1` lets downloads reach `127.0.0.0/8` and `::1`. It is a testing switch for mr-cast's own test suite, which serves pictures from 127.0.0.1. Leave it unset otherwise.

## The plan

`plan.json` holds the topics of one walkthrough. Each topic has an `id`, a `title`, a one-line `summary`, its `files`, a suggested `depth` (`skip`, `brief` or `deep`), one to three `views` with the suggested one first, an optional `why`, and `seconds`: about how long it takes at `brief` and at `deep`. The schema is `Plan` in `src/types.ts`. `shared/views.mjs` lists the views, each with the label the page shows and the scene types that draw it.

The page writes your pick as the topic's `choice`, such as `{ "depth": "deep", "view": "compare" }`, and nothing else. The server accepts only a `choice` for a known topic, with a depth and a view that the topic offers. It writes `plan.json` by renaming a complete file into place.

Each scene names its topic in `topic`, and the storyboard records the picks it was written from in `plan`. `validate` fails on a topic that is not in the plan. It warns about a topic whose scenes do not draw its picked view, and about a pick that changed in `plan.json` since the storyboard was written.

## Prune

`mr-cast prune` lists everything mr-cast stored that you can delete: walkthroughs in `.mr-cast/` of the git repository (or of the current directory outside one), and the shared cache. Each line has an id, a size, an age and a description.

| Id | What it deletes |
| --- | --- |
| `run:<name>` | A walkthrough in `.mr-cast/<name>/`, of a branch (kind `run`) or an explanation (kind `explain`). Deleting the current run clears `.current`, so later commands need `--name` or a new `extract` or `init`. |
| `run:.`, `explain:<name>` | A walkthrough from mr-cast 0.11 or earlier: the default run's files in `.mr-cast/` (other runs stay), or an explanation in `.mr-cast/explain/<name>/`. |
| `video:<run>/<file>.mp4` | A rendered video. `<run>` is a run name, or `.` or `explain/<name>` for 0.11 data. |
| `stills:<run>`, `audio:<run>` | A run's PNG stills, or its voice clips and `voiceover.json`. `still` and `voice` make them again. |
| `cache:tiny-voca` | The voice model (about 27 MB). The next voice-over downloads it again. |
| `cache:chatterbox` | The Chatterbox voice model and onnxruntime (about 0.5 GB). The next Chatterbox voice-over downloads them again. |
| `cache:kitten`, `cache:models` | The Kitten and Kokoro voice models older versions spoke with; listed only when they are still there. Nothing needs them now, so delete them. |
| `cache:bundle`, `cache:remotion` | The player bundle and the browser (about 580 MB) that older versions used to draw videos; listed only when they are still there. Nothing needs them now, so delete them. |

Selectors pick what to delete, and they combine:

- Ids pick those artifacts.
- `--kind run,explain` picks every artifact of those kinds: `run`, `explain`, `video`, `stills`, `audio` or `cache`.
- `--all` picks everything.
- `--older-than <days>` keeps only what has not changed in that many days. Without another selector, it filters the listing.
- `--except <id>`, repeatable, keeps an artifact. Keeping a walkthrough keeps its parts, and keeping a part keeps its walkthrough.

`prune` makes the selection from a fresh listing. It never picks an artifact in use, such as a voice model while it downloads, and prints it as `in use, not removed`. An unknown id, or an id in use, makes it delete nothing. Deleting a run also deletes its videos, stills and clips, and their bytes count once.

`--dry-run` prints exactly what would be removed and the bytes, and removes nothing. `--json` prints the listing as JSON. With `--json`, a dry run or a deletion prints `dryRun`, the `artifacts` with their bytes, `inUse`, and the total `bytes`.

`mr-cast prune --choices --json` prints the menu the prune skill shows. It has up to four groups (rendered videos, stills and voice clips, walkthroughs, and cache), each with at most 4 options, and leaves out empty groups. Each option has a `label`, a `description` with its size and what deleting it means, the `ids` it deletes, and a `command`: the exact arguments that delete it, such as `["prune", "--kind", "video"]`.

## Running processes

play, plan, render, and the voice and download children of play record themselves while they run in `~/.local/state/mr-cast/procs`, or `$XDG_STATE_HOME/mr-cast/procs` when that is set. Each one removes its record as it exits.

`mr-cast ps` lists them, from any directory:

```
pid    kind     age  page                 url                                     run
39000  play     26h  ?                    http://127.0.0.1:4749                   unregistered · ~/code/api
41300  plan     3h   none · exits in 18m  http://127.0.0.1:4748/plan#token=51ab…  retry · ~/code/shop
41234  play     12m  1 open               http://127.0.0.1:4747/#token=9f2c…      rate-limit · ~/code/shop
41240    voice  12m                                                               with pid 41234

stop with `mr-cast stop <pid|run|all>`; --idle and --older-than 2h narrow it, --dry-run only prints
```

- `page` is the number of pages open on a server, or `none` with the time until it exits by itself, or `none · voicing` while a voicing holds that off. A process that wrote no record shows `?`.
- A process counts only while `ps` shows its pid owned by you, started at the recorded time and running the command line it recorded. A record is removed only when `ps` shows that pid gone or started at another time, for example after the process was killed or its pid reused. When `ps` fails, nothing is listed and nothing is removed. Start times are read in UTC, so a process started under another `TZ` still counts.
- `unregistered` marks an mr-cast process with no record: one started by mr-cast 0.27.0 or older, or one that records itself under another `XDG_STATE_HOME`. `ps` finds these in the process list: node running `bin/mr-cast.mjs play`, `plan` or `render`, or a voice child, as its script. A shell, `caffeinate` or `timeout` whose arguments name mr-cast is not one. A relative script path is resolved against the process's working directory, which `lsof` gives with its port. `MR_CAST_PROCS_SCAN=0` turns this scan off, so a test or sandbox sees only the processes in its own state directory.
- The records are in a directory of yours with mode 0700. If it is a symlink or another user's, nothing is recorded or read.
- `--json` prints `stateDir` and `processes`, each with `pid`, `ppid`, `kind`, `registered`, `parent`, `startedAt`, `url`, `repo`, `run`, `dir`, `version`, `viewers`, `idleSince`, `idleExit` and `exitsAt`.

`mr-cast stop` stops what its targets pick, and they combine:

- A pid, a run name such as `rate-limit`, or `all`. Several can be given. A run name matches only the processes of the current repository, or of the current directory outside one; `--any-repo` matches that run in every repository.
- `--idle` keeps only servers with no page open.
- `--older-than <30m|2h|1d>` keeps only processes started longer ago than that.

A process's voice and download children always go with it. `stop` sends SIGTERM, waits up to 5 seconds, and sends SIGKILL only to a process still running. Before each signal it checks the pid again, and it never signals a process that is not an mr-cast process of yours. A pid that has exited since it was listed prints `skipped pid <pid>: it has exited already`, and the other targets are still stopped. A pid that runs something other than an mr-cast process of yours, or a run that matches nothing, stops nothing and exits 1. Each line it prints says `stopped`, `killed` (SIGKILL was needed), `already gone` or `could not stop`. A render stopped this way stops its renderer before it exits.

`--dry-run` prints `would stop` lines and stops nothing. `--json` prints `dryRun`, the `processes`, each with its `outcome`, and the `exited` pids it skipped. `mr-cast stop --choices --json` prints a menu in the shape of prune's: one group, `Running processes`, with up to 4 options, such as every process, the servers with no page open, those running for over 2 hours, or each process. Each option's `command` is `stop` with the pids of the processes it names, and its `ids` are those pids. Their children are not in `ids`; `stop` takes them with each pid. An option stops only what ran when the menu was printed. `mr-cast prune --choices` adds the same group after its own.

`mr-cast status` adds a line such as `running: 2 players and 1 render` when anything is running.

## Upgrade

```bash
mr-cast upgrade --check   # prints the installed and the latest version
mr-cast upgrade           # installs the latest version, then reinstalls the skills
```

`mr-cast upgrade` updates mr-cast in place only when `npm install -g` or `pnpm add -g` installed it, and it uses that same package manager. In a clone it prints the update steps instead (`git pull`, `pnpm install`, `pnpm build`, `pnpm install-skill`). For any other install it prints the npm command. If npm cannot write to its global directory, follow [npm's guide to a user-owned prefix](https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally).

You can also run `npm install -g @shiyuphan/mr-cast@latest` yourself. The skills record which package installed them and its version. The next `mr-cast` command after an upgrade reinstalls them and prints `mr-cast: updated Claude Code skills to <version>`. Skills installed from another copy, such as a clone, stay as they are.

Once a day, a command checks npm for a newer version in the background, without waiting for the answer. When one is out, later commands print ``mr-cast <version> is available (you have <version>). Run `mr-cast upgrade`.`` on stderr. The result is cached in `~/.cache/mr-cast/update-check.json`, or under `$XDG_CACHE_HOME` when that is set. The check is off in a clone and when `CI`, `NO_UPDATE_NOTIFIER` or `MR_CAST_NO_UPDATE_CHECK` is set.
