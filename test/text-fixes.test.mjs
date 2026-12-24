import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStoryboard } from '../bin/lib/validate.mjs';
import { missingGlyphs } from '../bin/lib/validate-glyphs.mjs';
import { walkStates } from '../shared/state-steps.mjs';

const check = (...scenes) => validateStoryboard({ title: 'Fixes', scenes }, {}, { mode: 'explain' });
const has = (list, text) =>
  assert.ok(
    list.some((m) => m.includes(text)),
    `no message with ${JSON.stringify(text)} in:\n${list.join('\n')}`,
  );
const lacks = (list, text) =>
  assert.ok(!list.some((m) => m.includes(text)), `a message with ${JSON.stringify(text)} in:\n${list.join('\n')}`);

test('a character no bundled font has fails validate, naming it and its field', async () => {
  const { errors, warnings } = await check({
    type: 'text',
    headline: 'Orders 注文 ship',
    items: ['Fast 🚀', 'Café → résumé ✓'],
    narration: 'Orders ship 🚀.',
  });
  has(errors, 'scenes[0].headline: contains "注" (U+6CE8), "文" (U+6587)');
  has(errors, 'scenes[0].items[0]: contains "🚀" (U+1F680)');
  lacks(errors, 'items[1]');
  has(
    warnings,
    'scenes[0].narration: contains "🚀" (U+1F680), which no font mr-cast draws with has, so it shows as a box in burned-in captions',
  );
});

test('joiners, variation selectors and spaces are not reported as missing', () => {
  assert.deepEqual(missingGlyphs('ok\u200d\ufe0f\u00a0 é', 'sans'), []);
  assert.deepEqual(missingGlyphs('a 👍🏽', 'sans'), ['👍']);
});

test('a text step shows and hides an "a-b" range of items, as hidden takes one', async () => {
  const scene = {
    type: 'text',
    headline: 'Six parts',
    items: ['one', 'two', 'three', 'four'],
    hidden: ['2-3'],
    narration: 'Four parts.',
    steps: [
      { show: ['2-3'], say: 'The last two.' },
      { hide: ['2-3'], focus: 0, say: 'Gone again.' },
    ],
  };
  assert.deepEqual((await check(scene)).errors, []);
  const both = { 'b:2': true, 'b:3': true };
  assert.deepEqual(
    walkStates(scene).states.map((s) => s.hidden),
    [both, {}, both],
  );
});

test('a terminal without steps whose narration is too short for its entries is warned about', async () => {
  const entries = Array.from({ length: 10 }, (_, k) => ({ command: `echo ${k}`, output: `${k}` }));
  const { warnings } = await check({ type: 'terminal', entries, narration: 'Ten commands.' });
  has(warnings, 'scenes[0].entries: 10 entries play during a narration of');
});

test('a terminal whose steps leave entries unnamed says "entries"', async () => {
  const entries = Array.from({ length: 4 }, (_, k) => ({ command: `echo ${k}` }));
  const { warnings } = await check({
    type: 'terminal',
    entries,
    narration: 'Four commands.',
    steps: [
      { focus: 0, say: 'The first.' },
      { focus: 3, say: 'The last.' },
    ],
  });
  has(warnings, 'no step names entries 1, 2,');
});
