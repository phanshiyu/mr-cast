# 57. On the board, one hand draws everything

- Status: Accepted
- Date: 2026-12-25
- Amends: [48](0048-a-hand-drawn-board-look.md), [49](0049-everything-drawn-on-the-board.md)

## Context

A visual audit of the board found it half drawn by hand. Sharp rects and lines wobbled, while rounded boxes, circles,
curved arrows, arrow heads and every card border stayed machine perfect. Card scenes kept navy panels, shadows and a
neon glow from the plain look. Titles used the orange that means a problem, green meant both "good" and "any line",
dimmed parts and many labels could not be read, and written notes landed on top of the drawing.

## Decision

- **One pen for every outline.** A drawing's rects, circles, polygons, paths and lines, and every card border, are
  redrawn by the same hand (`rough.rs`). The pen strays by a smooth field over the shape, seeded by its key, so a
  finished shape holds still between frames, one that grows or morphs changes smoothly, and a small shape keeps its
  form. Drawn-on shapes are drawn pass after pass, as a pen would. Arrow head markers become two strokes of the pen.
- **Colours.** Plain linework and grey words are chalk, and green is left to `good`. Titles are chalk. A card's panel
  is left open, what a step lights is drawn over in a heavier line, and nothing glows.
- **Readable.** A drawing's words are written `HAND_SCALE` times larger, what is out of focus stays at 62%, and a
  drawing is scaled by what it paints (up to 1.6 times its viewBox) and centred between the title and the captions.
- **Notes keep clear.** A note keeps off every word and shape, slides along its side, tries the other sides and last
  goes off with a leader arrow. A ring round a word in a line is an underline, a cross on a box breaks round its label.
- **`validate` reports what only layout can tell.** With an engine at hand, it lays the video out
  (`mr-cast-engine check`) and warns about a note still written over something, and about a label under 30 px.
- The plain look is unchanged.

## Consequences

- Videos on the board look different when rendered again. A drawing may be larger than its viewBox fit, so a place
  given as fractions of the area is mapped with the drawing.
- The pen's work costs a little time in each frame.
- `validate` takes a few seconds longer, and without a built engine it reports neither layout warning.

## Alternatives considered

- **A displacement filter over the frame.** ADR 48 tried it: thin lines broke into pixel steps, and text would move too.
- **A separate wobble for card boxes.** Two hands would be visible where cards and drawings meet.
- **Leaving icons out on the board.** A card lays out room for its icon, so it would leave a hole; the icons are drawn
  by the same pen instead, a little heavier.
