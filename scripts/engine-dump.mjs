#!/usr/bin/env node
// Writes what the Rust engine (engine/) reads, from the TS and JS it ports, so the two cannot drift:
//
//   node scripts/engine-dump.mjs props <run dir> <out.json>   the composition's inputProps for a run, as
//                                                              bin/lib/render.mjs builds them, plus the
//                                                              syntax tokens of every hunk and payload
//   node scripts/engine-dump.mjs data                          engine/core/data: font metrics and text slots
//   node scripts/engine-dump.mjs fixtures                      engine/core/tests/fixtures: timing and text
//                                                              fitting as the JS computes them
//   node scripts/engine-dump.mjs icons                         engine/core/data/lucide.json: every Lucide icon
//                                                              as path data, by component name
//   node scripts/engine-dump.mjs glyphs                        shared/glyph-coverage.mjs: the characters each
//                                                              face's bundled fonts draw, for validate
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The TS modules the dump needs, bundled into one ES module so plain Node can run them. */
async function load() {
  const entry = `
    export { SLOTS } from './src/fit/slots';
    export { syntaxColours } from './src/engine/highlight';
    export * as textfit from './shared/textfit.mjs';
    export * as timing from './shared/timing.mjs';
    export * as voice from './shared/voice.mjs';
    export * as metrics from './shared/font-metrics.mjs';
    export { speechText } from './shared/speech.mjs';
    export { normalizeStoryboard } from './shared/normalize.mjs';
    export { parseStoryboard } from './shared/storyboard-json.mjs';
  `;
  const out = await build({
    stdin: { contents: entry, resolveDir: REPO, loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    // Packages load from node_modules as they are; bundled, their CommonJS cannot require Node's built-ins or React.
    packages: 'external',
    write: false,
    logLevel: 'error',
  });
  const file = path.join(fs.mkdtempSync(path.join(REPO, 'node_modules/.engine-dump-')), 'bundle.mjs');
  fs.writeFileSync(file, out.outputFiles[0].text);
  try {
    return await import(file);
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
}

const write = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value)}\n`);
  console.log(path.relative(process.cwd(), file));
};

/** The run's images.json, each copy's file made absolute so the engine finds it from any directory. */
function readImages(dir) {
  const file = path.join(dir, 'images.json');
  if (!fs.existsSync(file)) return {};
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const entry of Object.values(manifest)) entry.file = path.resolve(dir, entry.file);
  return manifest;
}

async function props(m, dir, out) {
  // An explanation run may have no hunks.json; it then shows no code.
  const hunksFile = path.join(dir, 'hunks.json');
  const hunks = fs.existsSync(hunksFile) ? JSON.parse(fs.readFileSync(hunksFile, 'utf8')) : {};
  const raw = m.parseStoryboard(fs.readFileSync(path.join(dir, 'storyboard.json'), 'utf8'));
  const storyboard = m.normalizeStoryboard(raw, hunks);
  const highlight = m.syntaxColours(storyboard, hunks);
  write(out, { storyboard, hunks, showCaptions: true, voiceover: null, images: readImages(dir), highlight });
}

async function data(m) {
  const dir = path.join(REPO, 'engine/core/data');
  const { MEASURED_CHARS, MEASURED_SIZES, MEASURED_WEIGHTS, ADVANCES, KERNING } = m.metrics;
  write(path.join(dir, 'font-metrics.json'), {
    chars: MEASURED_CHARS,
    sizes: MEASURED_SIZES,
    weights: MEASURED_WEIGHTS,
    advances: ADVANCES,
    kerning: KERNING,
  });
  write(path.join(dir, 'slots.json'), m.SLOTS);
  // The map scene's country outlines, as shared/world keeps them.
  for (const scale of ['110m', '50m'])
    write(path.join(dir, `world-${scale}.json`), (await import(`../shared/world/ne-${scale}.mjs`)).default);
}

/** Every storyboard in examples/, for timing fixtures. */
function storyboards() {
  const found = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'storyboard.json') found.push(p);
    }
  };
  walk(path.join(REPO, 'examples'));
  return found.sort();
}

const TEXTS = [
  'Limit POST /orders to 20 per minute per IP, price items from the pricing service, and publish order.created.',
  'Why this change',
  'A request, step by step',
  'Rate limiting for the Orders API, line by line',
  'The event is sent after the save, so a queue error fails a saved order',
  'The **key** expires with the `window`, so ==Redis== cleans it up.',
  '[Retry-After]{warn} tells the client how many seconds to wait.',
  'PaymentProviderClient.createIdempotentChargeWithRetries/handler_name',
  'Ünïcödé façade — naïve “quotes” → arrows… and €5 × 3',
  'line one\nline two after a written break',
  'src/services/orders/really/deep/path/to/a/file-with-a-long-name.ts',
  'x',
  '',
];

/** The frames of each scene at which the fixtures say which word is spoken. */
const SPOKEN_FRAMES = [0, 7, 45, 70, 90, 110, 130, 200];

function fixtures(m) {
  const dir = path.join(REPO, 'engine/core/tests/fixtures');
  const voiceovers = [null, { voice: 'tiny-voca:m2', speed: 0.85, pauses: 1.5, clips: {} }];
  /** A voiceover with a clip for each text the scene speaks: two sentences, the second with each word timed. */
  const timed = (scene) => {
    const voiceover = { voice: 'tiny-voca:m2', speed: 1, pauses: 1, clips: {} };
    for (const text of m.timing.spokenTexts(scene)) {
      if (typeof text !== 'string' || !text.trim()) continue;
      const words = m.timing.wordCount(text);
      const first = Math.floor(words / 2);
      const times = Array.from({ length: words - first }, (_, k) => 1.6 + k * 0.31 + (k % 3) * 0.05);
      voiceover.clips[m.voice.narrationKey(text, voiceover.voice, 1)] = {
        src: 'audio/00000000.wav',
        seconds: 2 + words * 0.4,
        sentences: [
          { words: first, start: 0.2, end: 1.3 },
          { words: words - first, start: 1.6, end: 1.6 + (words - first) * 0.33, times },
        ],
      };
    }
    return voiceover;
  };
  const timing = [];
  for (const file of storyboards()) {
    let sb;
    try {
      sb = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    for (const scene of sb.scenes ?? [])
      for (const voiceover of [...voiceovers, timed(scene)])
        timing.push({
          // Only what timing reads, to keep the fixture small.
          scene: {
            type: scene.type,
            narration: scene.narration,
            steps: scene.steps?.map((step) => ({ say: step?.say, mark: step?.mark, flag: step?.flag })),
          },
          voiceover,
          segments: m.timing.sceneSegments(scene, voiceover).map(({ clip, ...s }) => s),
          duration: m.timing.sceneDurationInFrames(scene, voiceover),
          spoken: SPOKEN_FRAMES.map((f) => m.timing.spokenAt(m.timing.sceneSegments(scene, voiceover), f)),
          // Where the voice says each segment's last word, as a cue.
          cues: m.timing.sceneSegments(scene, voiceover).map((s) =>
            m.timing.cueFrame(
              s,
              String(s.text ?? '')
                .trim()
                .split(/\s+/)
                .at(-1) ?? '',
            ),
          ),
        });
  }
  write(path.join(dir, 'timing.json'), timing);

  const fits = [];
  for (const [name, base] of Object.entries(m.SLOTS))
    for (const width of [180, 420, 900, 1712])
      for (const text of TEXTS) {
        const slot = { ...base, width };
        const f = m.textfit.fitText(text, slot, name);
        fits.push({
          slot,
          text,
          fit: { size: f.size, lines: f.lines, widths: f.widths, height: f.height, fits: f.fits },
        });
      }
  const lines = [];
  for (const name of ['code', 'payload', 'flowCode'])
    for (const width of [300, 800, 1600])
      lines.push({
        slot: { ...m.SLOTS[name], width },
        lines: ['export const db = {', '  async insert(table: string, row: Record<string, unknown>) {', '};'],
        height: 400,
        fit: (({ size, widths, fits }) => ({ size, widths, fits }))(
          m.textfit.fitLines(
            ['export const db = {', '  async insert(table: string, row: Record<string, unknown>) {', '};'],
            { ...m.SLOTS[name], width },
            400,
            'x',
          ),
        ),
      });
  const measures = [];
  for (const family of ['sans', 'mono'])
    for (const weight of [400, 450, 550, 650, 800])
      for (const size of [11, 15, 22, 24, 30, 36, 50, 68, 120])
        for (const text of TEXTS.slice(0, 9))
          measures.push({
            text,
            font: { family, weight, size, letterSpacing: size > 40 ? -1.5 : 0, upper: size === 22 },
            width: m.textfit.measure(text, {
              family,
              weight,
              size,
              letterSpacing: size > 40 ? -1.5 : 0,
              upper: size === 22,
            }),
          });
  write(path.join(dir, 'textfit.json'), { fits, lines, measures });

  const phrases = [
    'wait 5ms, e.g. a → b',
    'in the 90s and 5s later',
    'it took 1.5s.',
    'mid-90s',
    '100s of',
    'v0.14 and 1.2.3',
    '/v1/orders',
    'version v2.1',
    '20 req/min and 5/s',
    'i.e., the end',
    'a -> b --> c <- d',
    '3 reqs',
    'v87 only',
    '10.0.0.1 and 1.2.3.4',
    'nothing to rewrite here',
  ];
  write(
    path.join(dir, 'speech.json'),
    phrases.map((text) => ({ text, spoken: m.speechText(text) })),
  );

  // anim.json and marks.json, recorded from Remotion's springs and the TypeScript pen and ink geometry before both
  // were removed, stay as recorded; the engine's tests compare against them.
}

/** An icon element as SVG path data, so the engine draws every Lucide icon with one primitive. */
function elementPath(tag, a) {
  const n = (k, d = 0) => Number(a[k] ?? d);
  const pts = (s) =>
    String(s)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
  const poly = (close) => {
    const p = pts(a.points);
    let d = '';
    for (let i = 0; i + 1 < p.length; i += 2) d += `${i ? 'L' : 'M'}${p[i]} ${p[i + 1]}`;
    return close ? `${d}Z` : d;
  };
  switch (tag) {
    case 'path':
      return a.d;
    case 'line':
      return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
    case 'polyline':
      return poly(false);
    case 'polygon':
      return poly(true);
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = [n('cx'), n('cy')];
      const [rx, ry] = tag === 'circle' ? [n('r'), n('r')] : [n('rx'), n('ry')];
      return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
    }
    case 'rect': {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      const rx = Math.min(n('rx', a.ry ?? 0), w / 2);
      const ry = Math.min(n('ry', a.rx ?? 0), h / 2);
      if (!rx && !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
      return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${-(w - 2 * rx)}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${-(h - 2 * ry)}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
    }
    default:
      throw new Error(`icon element <${tag}>`);
  }
}

/** Every Lucide icon, by component name, as a list of path data; aliases share one entry. */
function icons() {
  const require = createRequire(path.join(REPO, 'package.json'));
  const { icons: all } = require('lucide-react');
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const shapes = [];
  const seen = new Map();
  const names = {};
  for (const [name, Icon] of Object.entries(all).sort(([a], [b]) => a.localeCompare(b))) {
    const html = renderToStaticMarkup(React.createElement(Icon));
    const paths = [...html.matchAll(/<(path|line|polyline|polygon|circle|ellipse|rect)\b([^>]*)>/g)].map(
      ([, tag, attrs]) =>
        elementPath(tag, Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]))),
    );
    const key = JSON.stringify(paths);
    if (!seen.has(key)) seen.set(key, shapes.push(paths) - 1);
    names[name] = seen.get(key);
  }
  write(path.join(REPO, 'engine/core/data/lucide.json'), { names, shapes });
}

/** The code points a TrueType font maps to a glyph, from the Unicode subtables (formats 4 and 12) of its cmap. */
function cmapPoints(file) {
  const b = fs.readFileSync(file);
  const tables = b.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < tables; i++)
    if (b.toString('latin1', 12 + 16 * i, 16 + 16 * i) === 'cmap') cmap = b.readUInt32BE(12 + 16 * i + 8);
  const points = new Set();
  for (let i = 0; i < b.readUInt16BE(cmap + 2); i++) {
    const platform = b.readUInt16BE(cmap + 4 + 8 * i);
    const encoding = b.readUInt16BE(cmap + 6 + 8 * i);
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const at = cmap + b.readUInt32BE(cmap + 8 + 8 * i);
    const format = b.readUInt16BE(at);
    if (format === 4) {
      const segs = b.readUInt16BE(at + 6) / 2;
      const [ends, starts, deltas, offsets] = [0, 1, 2, 3].map((k) => at + 14 + k * 2 * segs + (k > 0 ? 2 : 0));
      for (let s = 0; s < segs; s++) {
        const [end, start, delta, offset] = [ends, starts, deltas, offsets].map((t) => b.readUInt16BE(t + 2 * s));
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const raw = offset === 0 ? c : b.readUInt16BE(offsets + 2 * s + offset + 2 * (c - start));
          if ((offset === 0 || raw !== 0) && (raw + delta) % 0x10000 !== 0) points.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < b.readUInt32BE(at + 12); g++) {
        const [start, end, glyph] = [0, 4, 8].map((k) => b.readUInt32BE(at + 16 + 12 * g + k));
        for (let c = start; c <= end; c++) if (glyph + c - start !== 0) points.add(c);
      }
    }
  }
  return points;
}

/**
 * shared/glyph-coverage.mjs: the code points each face can draw, from the bundled fonts it falls back through
 * (engine/core/src/text.rs `chain`), as sorted [first, last] ranges. engine/core/tests check it against the engine.
 */
function glyphs() {
  const fonts = (names) => names.map((n) => path.join(REPO, 'engine/assets/fonts', `${n}.ttf`));
  const symbols = ['noto-sans-symbols', 'noto-sans-math', 'noto-sans-symbols-2'];
  const chains = {
    sans: fonts(['inter-latin', 'inter-extra', ...symbols]),
    mono: fonts(['jetbrains-mono-latin', 'jetbrains-mono-extra', 'inter-extra', ...symbols]),
    hand: fonts(['caveat-latin-600', 'inter-extra', ...symbols]),
  };
  const coverage = {};
  for (const [face, files] of Object.entries(chains)) {
    const points = [...new Set(files.flatMap((f) => [...cmapPoints(f)]))].sort((a, b) => a - b);
    const ranges = [];
    for (const p of points) {
      const last = ranges.at(-1);
      if (last && last[1] === p - 1) last[1] = p;
      else ranges.push([p, p]);
    }
    coverage[face] = ranges;
  }
  const file = path.join(REPO, 'shared/glyph-coverage.mjs');
  fs.writeFileSync(
    file,
    `// Generated by \`node scripts/engine-dump.mjs glyphs\` from the fonts the engine bundles (engine/assets/fonts):
// the code points each face draws, through the fonts it falls back to, as sorted [first, last] ranges.
// Do not edit by hand; rerun the script when a bundled font or a face's fallbacks change.

export const GLYPH_COVERAGE = ${JSON.stringify(coverage)};
`,
  );
  console.log(path.relative(process.cwd(), file));
}

const [cmd, ...args] = process.argv.slice(2);
const m = await load();
if (cmd === 'props' && args.length === 2) await props(m, path.resolve(args[0]), path.resolve(args[1]));
else if (cmd === 'data') await data(m);
else if (cmd === 'fixtures') fixtures(m);
else if (cmd === 'icons') icons();
else if (cmd === 'glyphs') glyphs();
else {
  console.error('usage: engine-dump.mjs props <run dir> <out.json> | data | fixtures | icons | glyphs');
  process.exit(2);
}
