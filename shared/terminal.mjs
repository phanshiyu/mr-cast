// The terminal scene's entries, shared by the scene (which draws them) and the CLI (which checks them).

/** Columns between a terminal's tab stops. */
const TAB_STOP = 8;

/** A line of terminal output with each tab turned into spaces to the next tab stop, as a terminal shows it. */
export function expandTerminalTabs(line) {
  let out = '';
  for (const ch of line) out += ch === '\t' ? ' '.repeat(TAB_STOP - (out.length % TAB_STOP)) : ch;
  return out;
}

/** A terminal entry's output, one string per line as written. */
export const outputLines = (entry) =>
  typeof entry?.output === 'string' && entry.output !== '' ? entry.output.split('\n') : [];
