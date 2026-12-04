# A video of a branch

The six questions and the `brief` are in SKILL.md. This file says what the change map holds and what each scene that suits an answer can carry.

## The change map

`extract` prints it and writes `map.json`; `mr-cast map` prints it again.

- **What the author said:** every commit message, oldest first, and the description passed with `--description`. This is where `why` and the decisions in `approach` come from.

Give each decision its `source`: `"description"` or `"commit <sha>"` when the author wrote it, `"code"` with a `cite` when the choice shows in the code, and `"mine"` for a way not taken that nobody names. A `"mine"` decision is shown to the reviewer as not the author's, so do not invent one to fill the list; a short list is fine. Read every commit body before you settle on `"mine"`. A compare in `"mode": "options"` that draws such a way takes `"alternative": "mine"`, and its label then reads "Another way".
- **The files by kind:** existing code that changed first, then new files, tests, docs, config and routine files such as lockfiles. Changed behaviour of existing code is what a reviewer misses most.
- **Tests and the files they name or import:** for each changed test file, the changed source files it names or imports (it may only mock one) and the test names it adds, with the group names (`describe`, `context`) listed apart, since a group is not a test; and the changed source files that no changed test file names or imports (`untested` in `map.json`). That last list is a text match on file names and imports: a test can reach a file without naming it, so read the tests before you write that nothing tests a file. This is where `proof` comes from.
- **Used elsewhere:** names from changed code and the files outside the diff that use them. It is a text search, so check a match before you rely on it. This is where much of `check` comes from.

## What a scene can hold

Draw `why`, `case` and `approach` on one picture with [svg scenes](pictures.md), step by step. For `case`, write the old outcome with ink, strike it out, and write the new one beside it. Code, files, tests and reading scenes show the real change. The other types below are for a user who asks for slides.

- **compare** puts two states side by side. A cell can show real lines of a hunk, old or new: `{ "hunk": "h11", "side": "old", "lines": "4-6" }` (`old` numbers by the old file's lines and `new` by the new file's: old `4-6` against new `4-5` can be the same code before and after), up to 8 lines, each up to about 86 characters (fewer beside a row label or verdict marks; `validate` says how many). With `"mode": "options"` it is a decision beside the way not taken.
- **A case from a test** uses the test's own settings, which are often not the code's: a test may set a limit of three attempts and a delay of two seconds where the code's defaults are 8 attempts and a 5 second base. Read the defaults in the code (the config, the constants) and have the video name which numbers are the test's and which are the defaults; never present a test's numbers as how the code behaves.
- **tests** is a grid of situations against outcomes, with the named tests that check each and the gaps nothing checks.
- **files** with `"parts": "brief"` draws the brief's parts as a map of cards: each part's name and weight, its `does` line, its file and line counts and its largest files, with "+ N more"; parts follow the parts their `after` names, with a link between them, and a part holding a `check` file is marked.
- **flow** is a rail of stops. A stop's `code` shows real lines of any hunk or snippet, lines up to about 120 characters and 20 or more of them, so one request can be followed through several files. A stop's `payload` is drawn as one line of code: a value, not a sentence.
- **code** shows one hunk or snippet, about 28 lines at a time. Steps bring lines into view; lines no step reaches are never seen.
- **reading** with no items draws the brief's `check` list.
- **tests** draws each test's `name` whole, wrapped onto a second line and shrunk to the readable size, and its footer says "5 of 23 tests this branch adds" by itself when the map lists added tests. Give a test a short `label` only when its name still cannot fit; `name` stays the title the map has, and `validate` warns on one that is no test the branch adds.
- **graph**, **sequence**, **state** and **table** carry change marks, so what is new or changed stands out from what was there.

## What validate reports

- `brief:` shows which questions have an answer and a scene, and where `why` comes from.
- `core on screen:` says, for each core part, how many of its changed lines some scene draws, such as `Finding and checking refs 14 of 386 changed lines`. It is a fact, not a warning: a core part that is the point of the change and shows 14 lines of 386 is a choice to make on purpose. A code scene on a snippet counts the hunk's added lines that sit on its lines.
- `scenes:` counts the scenes by type and names the longest run of one type.
- A question with no answer or no scene; an `untested` item or a tests-scene gap that names a file a changed test names or imports, with that test file named; a core or support part with no `does`, or an `after` naming no part; a cite, a hunk or a line that does not exist; a hunk of source or tests in no part; a core part no scene shows; changed tests with no test named on screen; a before and after that is spoken and never drawn; a test name that is none the branch adds, or a count of tests that is not the map's; a diagram that repeats an earlier one; a flow `payload` that is a sentence; lines of a code scene that never come into view.
