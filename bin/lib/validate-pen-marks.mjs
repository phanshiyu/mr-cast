// Checks pen marks: a step's `mark`, its `note`, a code step's `token`, and the ink a step draws and erases. What a
// mark draws on lives in shared/pen-marks.mjs and the ink board in shared/ink.mjs, which the scenes draw from.

import { inkBoard } from '../../shared/ink.mjs';
import { NOTE_MAX, PEN_MARKS, tokenHits } from '../../shared/pen-marks.mjs';
import { FOCUS_TYPES } from '../../shared/targets.mjs';
import { FPS, sceneSegments } from '../../shared/timing.mjs';
import { didYouMean } from './suggest.mjs';
import { aType } from '../../shared/words.mjs';

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

export function checkPenMarks(s, p, hunks, errors) {
  if (!Array.isArray(s.steps)) return;
  const code = s.type === 'code';
  const hunk = code && typeof s.hunkId === 'string' && Object.hasOwn(hunks, s.hunkId) ? hunks[s.hunkId] : undefined;
  s.steps.forEach((step, i) => {
    if (!step || typeof step !== 'object') return;
    const q = `${p}.steps[${i}]`;
    // A flagged step draws its finding's mark, a circle unless it names another.
    if (step.mark === undefined && (step.flag === undefined || !code)) {
      if (step.note !== undefined)
        errors.push(`${q}.note: needs a mark to sit beside; add "mark": "arrow" to point the note at the step's focus`);
      if (step.token !== undefined) errors.push(`${q}.token: needs a mark to draw on it, such as "mark": "circle"`);
      return;
    }
    if (!code && !FOCUS_TYPES.includes(s.type))
      return errors.push(
        `${q}.mark: ${aType(s.type)} step has no focus to draw on; marks go on code steps and on diagram steps with a focus`,
      );
    if (step.mark !== undefined && !PEN_MARKS.includes(step.mark))
      errors.push(
        `${q}.mark: must be one of ${PEN_MARKS.join(', ')}${typeof step.mark === 'string' ? didYouMean(step.mark, PEN_MARKS) : ''}`,
      );
    if (step.note !== undefined) {
      if (!isStr(step.note)) errors.push(`${q}.note: must be a non-empty string`);
      else if (step.note.trim().length > NOTE_MAX)
        errors.push(
          `${q}.note: ${step.note.trim().length} characters; a note is written on one line, so keep it to ${NOTE_MAX}`,
        );
    }
    if (step.token === undefined) return;
    if (!code)
      return errors.push(`${q}.token: only code steps take a token; ${aType(s.type)} step marks its first focus ref`);
    if (!isStr(step.token))
      return errors.push(`${q}.token: must be a non-empty string, text on the step's lines such as "max: 20"`);
    if (!hunk) return;
    const hits = tokenHits(hunk, step).length;
    const lines = step.lines === undefined ? `old lines ${step.oldLines}` : `lines ${step.lines}`;
    if (hits === 0)
      errors.push(
        `${q}.token: ${JSON.stringify(step.token)} is not on ${lines}; copy it exactly from the code, spaces included`,
      );
    else if (hits > 1)
      errors.push(
        `${q}.token: ${JSON.stringify(step.token)} occurs ${hits} times on ${lines}; lengthen it until it names one place`,
      );
  });
}

/**
 * Every problem the walk over a scene's ink board finds, such as a ref or id that names nothing yet, or a cue the say
 * lacks; and a warning for a step whose ink, drawn one item after another, takes well past its words.
 */
export function checkInk(s, p, hunks, errors, warnings) {
  const { items, problems } = inkBoard(s, hunks);
  for (const { step, index, field, message, suggest } of problems) {
    const at = `${p}.steps[${step}]${index === null ? '' : `.draw[${index}]`}${field ? `.${field}` : ''}`;
    errors.push(`${at}: ${message}${suggest ? didYouMean(suggest.name, suggest.names) : ''}`);
  }
  if (problems.length) return;
  const segments = sceneSegments(s);
  const needs = new Map();
  for (const { step, item, verb } of items) {
    if (item.when !== undefined) continue;
    const words = typeof item.write === 'string' ? item.write : typeof item.note === 'string' ? item.note : '';
    const frames = Math.max(8, (INK_STROKE_FRAMES[verb] ?? 0) + words.length * INK_FRAMES_PER_CHAR) + 4;
    needs.set(step, (needs.get(step) ?? 0) + frames);
  }
  for (const [step, need] of needs) {
    const segment = segments[step + 1];
    if (!segment) continue;
    const room = segment.from + segment.durationInFrames - segment.markFrom;
    if (need <= room) continue;
    const secs = (frames) => (frames / FPS).toFixed(1);
    warnings.push(
      `${p}.steps[${step}].draw: its ink takes about ${secs(need)} s to draw, but the step lasts about ${secs(room)} s, so it is drawn faster to fit; say more in this step or move some ink to the next`,
    );
  }
}

/** Roughly how long the engine takes to draw each verb's strokes and each character of its words, in frames. */
const INK_STROKE_FRAMES = { circle: 12, box: 12, underline: 6, strike: 6, cross: 6, tick: 3, brace: 15, arrow: 20 };
const INK_FRAMES_PER_CHAR = 2.2;
