# 58. On the board, card scenes are drawn by the same hand

- Status: Accepted
- Date: 2026-12-25
- Amends: [57](0057-one-hand-one-pen.md)

## Context

After ADR 57, drawings and card borders were drawn by hand, but what the card scenes put inside the cards was not. Lines
between states, flow steps and graph nodes stayed ruler-straight, charts filled their bars with smooth gradients, the
map stayed a navy panel, and Mermaid kept its own font and sharp boxes. A still from a card scene did not look like it
came from the same video as a drawing.

## Decision

- **The board redraws every path a scene puts in its display list** (`look::swap_list`). A line is sampled every
  16 px and moved by the pen's field, which depends on the place alone, so a line drawn on by length keeps what it has
  drawn. A curve of many points, such as data, strays less, or its wander would read as values. A small filled triangle
  is an arrow head and becomes two strokes; a small dot moves with the line under it. A box no thicker than 4 px is a
  line. Paths the pen has already drawn, such as ink and icons, are marked `penned` and left alone.
- **Data is shaded.** Bars, pie slices, areas and lit hexagons are hatched at fixed places on the board and outlined,
  so a growing bar uncovers strokes without moving them. The strokes break round the numbers written inside.
- **Pictures the display list never reaches are drawn from the start:** the map takes the board's colours and the hand
  face, and Mermaid is lettered in the hand face with its boxes and straight lines redrawn.
- **Each card is laid out for reading small:** a panel ends under its content, a lone figure or heading is centred, a
  long chain of states folds into two rows, and what would repeat on every row is said once.
- The plain look is unchanged.

## Consequences

- A new scene type takes the look without any board code of its own, as long as it draws through the display list. A
  shape that must stay exact marks itself `penned`.
- Videos on the board look different when rendered again.
- A line may sit up to a few pixels from where the layout put it.

## Alternatives considered

- **Each scene roughing its own shapes.** Every scene type would need the same code, and a new one would start out
  ruler-straight.
- **A displacement filter.** ADR 48 rejected it: thin lines break into pixel steps and text moves too.
