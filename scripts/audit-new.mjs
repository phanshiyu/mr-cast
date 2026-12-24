// Lists the advisories a dependency tree has that another does not, and exits 1 when there are any.
//   node scripts/audit-new.mjs <head audit.json> [<base audit.json>] [--plain]
// --plain leaves out the GitHub annotations, for a report that goes into an issue.
// The files are the output of `pnpm audit --json` or `npm audit --json`. Without a base, every advisory counts, which
// is the check of main itself. Exits 2 when an audit did not run, so a registry error never reads as a clean tree.
import { readFileSync } from 'node:fs';
import { newAdvisories, readAudit } from './lib/audit.mjs';
import { commandData, commandProperty, markdown, oneLine } from './lib/escape.mjs';

const plain = process.argv.includes('--plain');
const [headFile, baseFile] = process.argv.slice(2).filter((arg) => arg !== '--plain');
if (!headFile) {
  console.error('usage: node scripts/audit-new.mjs <head audit.json> [<base audit.json>] [--plain]');
  process.exit(2);
}

try {
  const head = readAudit(readFileSync(headFile, 'utf8'));
  const base = baseFile ? readAudit(readFileSync(baseFile, 'utf8')) : undefined;
  const found = newAdvisories(head, base);
  const scope = base ? 'not on the base branch' : 'moderate or worse';
  if (!found.length) {
    console.log(`No advisories ${scope}. ${head.size} moderate or worse in the tree.`);
  } else {
    console.log(`${found.length} advisories ${scope}:`);
    // An advisory's text is whatever its registry holds, so it is escaped for where it goes: the log, or an issue.
    const show = plain ? markdown : oneLine;
    for (const { id, name, severity, title } of found) {
      console.log(`- ${severity}: ${show(name)}, ${show(title)} (${show(id)})`);
    }
    for (const { id, name, severity, title } of found) {
      if (plain) continue;
      const heading = commandProperty(`${severity} advisory in ${name}`);
      console.log(`::error title=${heading}::${commandData(`${title} (${id})`)}`);
    }
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`::error title=The audit did not run::${commandData(error.message)}`);
  process.exitCode = 2;
}
