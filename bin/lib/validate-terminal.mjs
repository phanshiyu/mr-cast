// Checks for the terminal scene, mirroring src/types.ts. Pushes human/LLM-readable strings onto `errors`
// and `warnings`, like the checks in validate.mjs.

import { buildFrames, FPS, sceneSegments } from '../../shared/timing.mjs';

/** Frames the engine (scenes/terminal.rs) holds the last entry before the narration ends, and an entry's natural share. */
const HOLD = 30;
const ENTRY_FRAMES = 12;

/**
 * A terminal without steps plays its entries in turn during the narration; when the narration is too short for them,
 * the engine squeezes them, and they flash by.
 */
function checkTerminalPace(s, p, warnings) {
  if (Array.isArray(s.steps) && s.steps.length) return;
  const [narration] = sceneSegments(s);
  const from = Math.max(buildFrames('terminal'), narration.voiceFrom);
  const room = narration.from + narration.durationInFrames - HOLD - from;
  if (room >= s.entries.length * ENTRY_FRAMES) return;
  warnings.push(
    `${p}.entries: ${s.entries.length} entries play during a narration of ${(narration.durationInFrames / FPS).toFixed(1)} s, too fast to follow; walk them in steps, or say more in the narration`,
  );
}

export function checkTerminal(s, p, errors, warnings) {
  for (const k of ['title', 'window'])
    if (s[k] !== undefined && typeof s[k] !== 'string') errors.push(`${p}.${k}: must be a string`);
  if (!Array.isArray(s.entries) || s.entries.length === 0)
    return errors.push(`${p}.entries: required non-empty array of { command?, output?, prompt?, exit? }`);
  s.entries.forEach((entry, j) => {
    const q = `${p}.entries[${j}]`;
    if (!entry || typeof entry !== 'object')
      return errors.push(`${q}: must be an object { command?, output?, prompt?, exit? }`);
    if (entry.command === undefined && entry.output === undefined)
      errors.push(`${q}: give a command, an output, or both`);
    else if (entry.command === undefined && entry.output === '')
      errors.push(
        `${q}.output: empty, and the entry has no command, so it draws nothing; give a command or some output, or drop the entry`,
      );
    if (entry.command !== undefined) {
      if (typeof entry.command !== 'string' || !entry.command.trim())
        errors.push(`${q}.command: must be a non-empty string`);
      else if (entry.command.includes('\n')) errors.push(`${q}.command: one line; put each command in its own entry`);
    }
    if (entry.output !== undefined && typeof entry.output !== 'string')
      errors.push(`${q}.output: must be a string, lines separated by "\\n"`);
    if (entry.prompt !== undefined && typeof entry.prompt !== 'string')
      errors.push(`${q}.prompt: must be a string, e.g. "$" or "app=#"`);
    if (entry.exit !== undefined && !Number.isInteger(entry.exit))
      errors.push(`${q}.exit: must be a whole number, 0 for success`);
  });
  checkTerminalPace(s, p, warnings);
}
