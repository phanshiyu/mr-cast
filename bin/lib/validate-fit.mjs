// Checks that every text a scene draws fits where the scene draws it, and that its markup is well formed.
// It runs the player's own layout code (src/utils/report.ts, built into the package, or bundled here with esbuild in
// a checkout), so `validate` and the rendered video can never disagree about which text fits.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inkBoard } from '../../shared/ink.mjs';
import { hasMarkup } from '../../shared/markup.mjs';
import { focusRanges } from '../../shared/focus.mjs';
import { sceneSteps } from '../../shared/steps.mjs';
import { refNames, resolveRef } from '../../shared/targets.mjs';
import { READABLE_PX } from '../../shared/textfit.mjs';
import { checkCameraCrops } from './validate-camera.mjs';
import { fitMissingGlyphs, glyphProblem, missingGlyphs } from './validate-glyphs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = path.join(ROOT, 'src/utils/report.ts');

let loaded;
/** The report module: built into the package, bundled from the player's source on first use in a checkout. */
async function reportModule() {
  loaded ??= (async () => {
    // As for the highlighter in engine.mjs: only a checkout has the lock file, and esbuild.
    if (!fs.existsSync(path.join(ROOT, 'pnpm-lock.yaml'))) {
      return import(pathToFileURL(path.join(ROOT, 'dist/cli/report.mjs')).href);
    }
    const { build } = await import('esbuild');
    const result = await build({
      entryPoints: [ENTRY],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node22',
      logLevel: 'silent',
    });
    const code = result.outputFiles[0].text;
    return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  })();
  return loaded;
}

const quote = (text) => JSON.stringify(text);

/** "scenes[2].nodes[1].label" and the scene's chapter, so the author finds it on screen too. */
function where(scene, i, fitPath) {
  const chapter = scene.chapter ? ` (${quote(scene.chapter)})` : '';
  return `scenes[${i}]${chapter}${fitPath ? `.${fitPath}` : ''}`;
}

/**
 * Text that does not fit at its slot's smallest readable size, and markup errors. `storyboard` is normalized and otherwise valid.
 */
export async function checkFit(storyboard, hunks, errors, warnings, images = {}) {
  if (!fs.existsSync(ENTRY)) return;
  let reports;
  let stages;
  let upscaled;
  try {
    const { fitReport, imageScales, inkStages, loadWorld, needsWorld } = await reportModule();
    if (needsWorld(storyboard)) await loadWorld();
    reports = fitReport(storyboard, hunks, images);
    stages = inkStages(storyboard, hunks, images);
    upscaled = imageScales(storyboard, images);
  } catch (err) {
    warnings.push(
      `could not check that the text fits (${err.message}); run \`mr-cast still\` and look for text running past its box`,
    );
    return;
  }
  checkInkPoints(storyboard, hunks, stages, warnings);
  checkCameraCrops(storyboard, hunks, stages, warnings);
  for (const { scene: i, natural, drawn, scale } of upscaled) {
    warnings.push(
      `${where(storyboard.scenes[i], i, 'src')}: the picture is ${natural.width}×${natural.height} and is drawn ${drawn.width}×${drawn.height}, ${scale.toFixed(1)} times its size, so it looks soft; use a larger image`,
    );
  }
  for (const { scene: i, fits, scaled } of reports) {
    const scene = storyboard.scenes[i];
    for (const part of scaled) {
      const message = unreadable(part);
      if (message) warnings.push(`${where(scene, i, '')}: ${message}`);
    }
    const seen = new Set();
    const boxed = new Set();
    for (const fit of fits) {
      const at = where(scene, i, fit.path);
      for (const e of fit.markupErrors) errors.push(`${at}: ${quote(fit.text)} column ${e.at}: ${e.message}`);
      // Text the author did not write, such as a line of code, only warns: nothing in the storyboard changes it.
      const boxes = fit.text && !boxed.has(fit.path) ? fitMissingGlyphs(fit) : [];
      if (boxes.length) {
        boxed.add(fit.path);
        if (fit.severity === 'warning') warnings.push(`${at}: ${glyphProblem(boxes, { author: false })}`);
        else errors.push(`${at}: ${glyphProblem(boxes)}`);
      }
      if (!fit.fits) {
        const key = `${fit.path}\n${fit.slot}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const message = fit.text
          ? `${at}: ${quote(fit.text)} does not fit its ${fit.slot}, even at ${fit.min}px; ${fit.fix}`
          : `${at}: the ${fit.slot} does not fit the screen at the smallest readable size; ${fit.fix}`;
        (fit.severity === 'warning' ? warnings : errors).push(message);
      }
    }
  }
}

/** Handwriting's size and an upper estimate of its width a character, as the player writes it (src/components/Ink.tsx). */
const WRITE_PX = 42;
const WRITE_ADVANCE = 0.42;

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Text written `at` a point that lands on something the scene draws while the text is up. Only the scene types whose
 * layout gives each step's boxes without rendering are checked: graph, table, array, memory, svg, state and tests.
 */
function checkInkPoints(storyboard, hunks, stages, warnings) {
  storyboard.scenes.forEach((scene, i) => {
    const steps = stages[i];
    if (!steps) return;
    // Each key by the narrowest ref that names it: a cell's index rather than a range over every cell.
    const named = new Map();
    const width = new Map();
    const names = [
      ...refNames(scene, hunks),
      ...(Array.isArray(scene.values) ? scene.values.map((_, n) => String(n)) : []),
    ];
    for (const name of names) {
      const keys = resolveRef(scene, name, hunks) ?? [];
      for (const key of keys)
        if (!named.has(key) || keys.length < width.get(key)) [named.set(key, name), width.set(key, keys.length)];
    }
    for (const { step, index, item, until } of inkBoard(scene, hunks).items) {
      if (!item.at || typeof item.write !== 'string') continue;
      const lines = item.write.split('\n');
      const { area } = steps[step];
      const width = Math.max(...lines.map((l) => l.length)) * WRITE_PX * WRITE_ADVANCE + 10;
      const height = lines.length * Math.round(WRITE_PX * 1.2);
      const x = Math.min(Math.max(area.x + item.at[0] * area.width, area.x), area.x + area.width - width);
      const y = Math.min(Math.max(area.y + item.at[1] * area.height, area.y), area.y + area.height - height);
      const text = { x, y, width, height };
      const hit = steps.slice(step, Math.min(until, steps.length)).flatMap((s, j) =>
        // A chart series' box (s:) spans all its bars and the space above the short ones; each bar has a box of its own.
        s.boxes
          .filter(([key, b]) => !(scene.type === 'chart' && key.startsWith('s:')) && overlaps(text, b))
          .map(([key]) => ({ key, at: step + j })),
      )[0];
      if (hit)
        warnings.push(
          `scenes[${i}].steps[${step}].draw[${index}].at: the text lands on ${named.has(hit.key) ? JSON.stringify(named.get(hit.key)) : 'part of the drawing'}${hit.at === step ? '' : ` once step ${hit.at} shows it`}; move it to free space, or write it near a ref`,
        );
    }
  });
}

/** A size to one decimal, rounded down so a size under the minimum never prints as the minimum: 14.96 is "14.9". */
export const tenths = (px) => (Math.floor(px * 10) / 10).toFixed(1);

/**
 * "unreadable: the graph is scaled to 0.52, so it draws its card title at 11.4 px (22 px unscaled), ..." when the
 * scale puts a text under both the readable size and its slot's own smallest size. Null when every text
 * reads, or when the part already fails to fit at its smallest size, which the fit check reports.
 */
function unreadable({ name, scale, fits }) {
  if (fits.some((f) => !f.text && !f.fits)) return null;
  const largest = new Map();
  for (const f of fits) {
    if (!f.text || f.size * scale >= Math.min(READABLE_PX, f.min)) continue;
    if ((largest.get(f.slot) ?? 0) < f.size) largest.set(f.slot, f.size);
  }
  if (!largest.size) return null;
  const parts = [...largest]
    .sort((a, b) => b[1] - a[1])
    .map(([slot, size]) => `${slot} at ${tenths(size * scale)} px (${size} px unscaled)`);
  return `unreadable: the ${name} is scaled to ${scale.toFixed(2)}, so it draws its ${parts.join(', ')}, under the ${READABLE_PX} px readable minimum`;
}

/** Markup in spoken text and pen notes is not drawn as styling: the voice reads the words and notes are handwritten. */
export function checkSpokenMarkup(scene, p, warnings) {
  const spoken = [
    [`${p}.narration`, scene.narration],
    ...sceneSteps(scene).map((step, j) => [`${p}.steps[${j}].say`, step?.say]),
  ];
  for (const [at, text] of spoken) {
    // Spoken text is drawn only in burned-in captions, so a character no font has only warns.
    const boxes = typeof text === 'string' ? missingGlyphs(text, 'sans') : [];
    if (boxes.length) warnings.push(`${at}: ${glyphProblem(boxes, { shown: ' in burned-in captions' })}`);
    if (typeof text === 'string' && hasMarkup(text))
      warnings.push(
        `${at}: markup in spoken text is read as plain words and shown plain in the subtitles; remove it, and style the text on screen instead`,
      );
  }
  if (!Array.isArray(scene.steps)) return;
  scene.steps.forEach((step, j) => {
    if (typeof step?.note === 'string' && hasMarkup(step.note))
      warnings.push(
        `${p}.steps[${j}].note: a pen note is handwritten, so its markup is dropped and the words drawn plain; remove the markup`,
      );
    (Array.isArray(step?.draw) ? step.draw : []).forEach((item, k) => {
      for (const field of ['note', 'write'])
        if (typeof item?.[field] === 'string' && hasMarkup(item[field]))
          warnings.push(
            `${p}.steps[${j}].draw[${k}].${field}: ink is handwritten, so its markup is dropped and the words drawn plain; remove the markup`,
          );
    });
  });
}

const rangeText = (numbers) =>
  focusRanges(numbers)
    .map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`))
    .join(', ');

/**
 * Changed lines of a code scene's hunk that no frame draws: the player crops the hunk to its focus and centres
 * each step in turn, so a long hunk with too few steps leaves lines off screen. `storyboard` is normalized and valid.
 */
export async function checkUnseenCode(storyboard, hunks, warnings) {
  if (!fs.existsSync(ENTRY)) return;
  let found;
  try {
    found = (await reportModule()).unseenCode(storyboard, hunks);
  } catch {
    return;
  }
  for (const { scene: i, file, added, removed, rows } of found) {
    const parts = [
      added.length ? `${file} line${added.length === 1 ? '' : 's'} ${rangeText(added)}` : '',
      removed.length
        ? `removed line${removed.length === 1 ? '' : 's'} ${rangeText(removed)} of ${file} (old file numbers)`
        : '',
    ].filter(Boolean);
    warnings.push(
      `${where(storyboard.scenes[i], i, '')}: the frame draws ${rows} lines at once, and no step's lines bring ${parts.join(' and ')} into view, so the video never shows them; a step's lines must fit in ${rows} to be seen whole, so split a longer step, add a step for these lines, or split the hunk`,
    );
  }
}

/**
 * The changed lines of each code scene's hunk that some frame draws, by scene index, from the player's own layout;
 * an empty map when the layout cannot be loaded, so every line of a code scene's hunk then counts as drawn.
 */
export async function codeLinesOnScreen(storyboard, hunks) {
  if (!fs.existsSync(ENTRY)) return new Map();
  try {
    return (await reportModule()).shownCodeLines(storyboard, hunks);
  } catch {
    return new Map();
  }
}
