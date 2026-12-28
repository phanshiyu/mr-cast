import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowedLicences, notices, permits } from '../scripts/lib/notices.mjs';

const allowed = allowedLicences(readFileSync(new URL('../engine/deny.toml', import.meta.url), 'utf8'));
const pkg = (changes) => ({
  kind: 'crate',
  name: 'a',
  version: '1.0.0',
  licence: 'MIT',
  source: 'https://example.invalid',
  texts: [{ file: 'LICENSE', text: 'Copyright A' }],
  ...changes,
});

test('a licence expression needs one side of OR and both sides of AND', () => {
  assert.ok(permits('GPL-3.0 OR MIT', ['MIT']));
  assert.ok(permits('MIT/Apache-2.0', ['Apache-2.0']));
  assert.ok(permits('(MIT OR Apache-2.0) AND Unicode-3.0', ['MIT', 'Unicode-3.0']));
  assert.ok(!permits('(MIT OR Apache-2.0) AND Unicode-3.0', ['MIT']));
  assert.ok(!permits('', ['MIT']));
});

test('the notices refuse a package with no licence text or a licence not allowed for it', () => {
  assert.throws(() => notices([pkg({ texts: [] })], allowed), /a 1\.0\.0: no licence text/);
  assert.throws(() => notices([pkg({ licence: 'GPL-3.0' })], allowed), /"GPL-3\.0" is not allowed/);
  assert.throws(() => notices([pkg({ licence: 'EPL-2.0' })], allowed), /not allowed/);
  assert.match(notices([pkg({ name: 'merman-elk-layered', licence: 'EPL-2.0' })], allowed), /Copyright A/);
});
