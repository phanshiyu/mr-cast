# 54. Every video is drawn by hand, step by step, unless the user asks for slides

- Status: Accepted
- Date: 2026-12-04
- Amends: [50](0050-the-board-by-default-for-explanations.md), [38](0038-facts-about-the-mix.md)

## Context

ADR 50 drew explanations on the board and left videos of a branch plain, since their diffs and tests are slides by
nature. The user asked for the hand-drawn style as the default, and meant the drawing itself: a picture that appears
stroke by stroke as the voice explains it, without having to ask an agent for it each time. The handwriting alone does
not give that. Only svg scenes are drawn on, and the skill, the checks and the branch example all led agents to graph,
sequence, flow and compare scenes.

## Decision

- **The board is the default for every video.** `"look": "plain"` turns it off.
- **The skill tells agents to draw.** SKILL.md says it before the scene types: one picture, drawn part by part as the
  voice names each part, unless the user asks for slides. `references/pictures.md` says how.
- **Real things keep their scenes:** `code`, `terminal`, `files`, `tests`, `reading` and `review`. `validate` warns about
  any other scene type on the board, in a branch too, and about a longer video with no picture.
- **The checks accept a drawing.** An svg scene shows any view picked on the plan page except the code itself. Ink that
  strikes out the old and writes the new puts both states of the brief's `case` on screen. Svg scenes in a row are one
  drawing that grows, so they are not reported as a run of one type.
- **The branch, pre-read and review examples are redrawn**, since agents copy them. The demos of single scene types,
  `examples/gallery` and `examples/demo-simple` set `"look": "plain"`.

## Consequences

- Videos of a branch made before look different when rendered again, and get the slide warning.
- On the board, new and changed parts share a colour; the NEW and CHANGED badges tell them apart.
- Scene types other than svg appear on the board in handwriting, but are not drawn on stroke by stroke.
