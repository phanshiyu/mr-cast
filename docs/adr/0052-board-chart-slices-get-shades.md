# 52. On the board, a chart's slices get shades of the board's colours

- Status: Accepted
- Date: 2026-12-01
- Amends: [48](0048-a-hand-drawn-board-look.md)

## Context

ADR 48 remaps the palette to two colours on the board: the accent and `good` become green, `warn` and `bad` orange.
A pie, a donut or a one-series chart colours each slice or row by its own palette colour, so on the board the third
slice took the first one's green and the fourth the second one's orange. Neighbouring slices and their legend entries
could not be told apart, which a UI bug hunt found in the board example.

## Decision

- A chart's slices, and the rows of a one-series chart, take their colours from a fixed list of eight board shades
  (`look::SLICES`): green, orange, the chalk, the muted chalk, then a deeper and a lighter green, orange and chalk.
  Each is told apart from the one before it.
- Everything else on the board keeps ADR 48's two colours. The shades are for categories that must differ, not a
  third meaning.

## Consequences

- A board chart with up to eight slices has no two the same colour; a ninth repeats the first.
- The plain look is unchanged.
