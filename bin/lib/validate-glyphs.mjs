// Characters no bundled font draws. The engine draws text only in its own fonts (engine/assets/fonts), so a
// character none of them has, such as Chinese, Hebrew or an emoji, is drawn as a box (engine/core/src/text.rs).

import { GLYPH_COVERAGE } from '../../shared/glyph-coverage.mjs';

/** Whether `face`'s fonts draw code point `cp`: a binary search of its sorted ranges. */
function covers(face, cp) {
  const ranges = GLYPH_COVERAGE[face];
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < ranges[mid][0]) hi = mid - 1;
    else if (cp > ranges[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}

/** What draws nothing of its own, and is dropped rather than boxed when no font has it (text.rs `invisible`). */
const INVISIBLE = [
  [0xad, 0xad],
  [0x300, 0x36f],
  [0x61c, 0x61c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x1ab0, 0x1aff],
  [0x1dc0, 0x1dff],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x206f],
  [0x20d0, 0x20ff],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfe20, 0xfe2f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0x1f3fb, 0x1f3ff],
  [0xe0000, 0xe0fff],
];
const invisible = (cp) => INVISIBLE.some(([a, b]) => cp >= a && cp <= b);

/** The distinct characters of `text` that `face` draws as a box, in order. */
export function missingGlyphs(text, face) {
  const out = [];
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0) || /\s/u.test(ch) || invisible(cp)) continue;
    if (!covers(face, cp) && !out.includes(ch)) out.push(ch);
  }
  return out;
}

const named = (chars) =>
  chars
    .slice(0, 5)
    .map((ch) => `"${ch}" (U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`)
    .join(', ') + (chars.length > 5 ? ` and ${chars.length - 5} more` : '');

/**
 * "contains "中" (U+4E2D), which no font mr-cast draws with has, so it shows as a box; ..." for text with characters
 * the engine cannot draw, or null. `author` is false for text the storyboard cannot change, such as a line of code;
 * `shown` says where the box shows, such as " in burned-in captions".
 */
export function glyphProblem(chars, { author = true, shown = '' } = {}) {
  if (!chars.length) return null;
  const fix = author
    ? 'write it in words or in Latin, Greek or Cyrillic letters, and leave out emoji'
    : 'nothing in the storyboard can change it';
  return `contains ${named(chars)}, which no font mr-cast draws with has, so ${chars.length === 1 ? 'it shows' : 'they show'} as a box${shown}; ${fix}`;
}

/** The characters of a fit's lines that their font draws as a box: a code run of prose is drawn in the mono font. */
export function fitMissingGlyphs(fit) {
  const out = [];
  for (const line of fit.lines)
    for (const run of line)
      for (const ch of missingGlyphs(run.text, run.code ? 'mono' : fit.font.family))
        if (!out.includes(ch)) out.push(ch);
  return out;
}
