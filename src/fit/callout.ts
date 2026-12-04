import { fitText, type Fit } from '../../shared/textfit.mjs';
import { testsCallouts } from '../../shared/tests.mjs';
import type { Scene, TestsScene } from '../types';
import { SLOTS, sized } from './slots';

/** The most header room a callout takes, at the right end of the header row; a shorter one takes less. */
const CALLOUT_W = 560;
const CALLOUT_PAD = { x: 22, y: 12 };

type WithCallout = Scene & { callout?: string; steps?: readonly { callout?: string }[] };

/** Whether any state of the scene shows a callout: its own, or one a step brings. */
export const hasCallout = (scene: Scene): boolean => {
  const s = scene as WithCallout;
  return Boolean(s.callout) || (s.steps ?? []).some((step) => Boolean(step?.callout));
};

/** A tests scene's step callouts that name the tests it focuses, which the author did not write (shared/tests.mjs). */
function namedTests(scene: Scene): (string | null)[] {
  if (scene.type !== 'tests' || !scene.steps) return [];
  const bare = { ...scene, steps: scene.steps.map(({ callout: _, ...step }) => step) } as TestsScene;
  return testsCallouts(bare).map((text) => text || null);
}

const NAMED_TESTS_FIX =
  'the step names the tests it focuses in its callout; give a long test a short "label", or write the step\'s own "callout"';

/** Every callout the scene shows, fitted, by its text; the first path that shows a text names it. */
export function calloutFits(scene: Scene): Map<string, Fit> {
  const s = scene as WithCallout;
  const named = namedTests(scene);
  const texts: [string, string, string | null][] = [];
  if (s.callout) texts.push([s.callout, 'callout', null]);
  (s.steps ?? []).forEach((step, k) => {
    if (!step?.callout) return;
    if (step.callout === named[k]) texts.push([step.callout, `steps[${k}].focus`, NAMED_TESTS_FIX]);
    else texts.push([step.callout, `steps[${k}].callout`, null]);
  });
  const out = new Map<string, Fit>();
  for (const [text, path, fix] of texts) {
    if (out.has(text)) continue;
    const slot = sized(SLOTS.headerCallout, CALLOUT_W - 2 * CALLOUT_PAD.x);
    out.set(text, fitText(text, fix ? { ...slot, fix } : slot, path));
  }
  return out;
}

/** Width of the callout's box: its widest text and padding, so the title keeps the rest of the header; 0 for none. */
export function calloutBoxWidth(scene: Scene): number {
  const fits = [...calloutFits(scene).values()];
  return fits.length ? Math.max(...fits.map((f) => f.width)) + 2 * CALLOUT_PAD.x : 0;
}
