import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStoryboard } from '../bin/lib/validate.mjs';

async function check(code) {
  const storyboard = { title: 't', scenes: [{ type: 'mermaid', narration: 'A diagram.', code }] };
  const { errors, warnings } = await validateStoryboard(storyboard, [], { mode: 'explain' });
  const about = (list) => list.filter((m) => m.startsWith('scenes[0].code:'));
  return { errors: about(errors), warnings: about(warnings) };
}

test('validate reports Mermaid it cannot parse on one line', async () => {
  const { errors } = await check('flowchart TD\n  A[Start --> B');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^scenes\[0\]\.code: invalid Mermaid: [^\n]*line 2[^\n]*$/);
});

test('validate rejects what Mermaid parses and the video cannot draw', async () => {
  const many = Array.from({ length: 501 }, (_, i) => `  a --> b${i}`).join('\n');
  for (const code of ['json\n{"a": 1}', 'c4-beta\n person a "A"', `flowchart LR\n${many}`]) {
    const { errors } = await check(code);
    assert.equal(errors.length, 1, code.split('\n')[0]);
  }
});

test('validate warns on a flowchart too wide to read once it fits the frame, and not on a small one', async () => {
  const chain = Array.from({ length: 14 }, (_, i) => `  n${i}[Step number ${i}] --> n${i + 1}`).join('\n');
  const wide = await check(`flowchart LR\n${chain}`);
  assert.deepEqual(wide.errors, []);
  assert.equal(wide.warnings.length, 1);
  assert.match(wide.warnings[0], /too small to read/);
  assert.deepEqual(await check('flowchart LR\n  a --> b'), { errors: [], warnings: [] });
});
