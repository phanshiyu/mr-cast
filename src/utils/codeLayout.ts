import { lineFocusRanges } from '../../shared/focus.mjs';
import { expandTerminalTabs } from '../../shared/terminal.mjs';
import { fitLines, fitText, fitTextAt, measure, type Fit } from '../../shared/textfit.mjs';
import { CODE_READABLE_MIN, CODE_TAB_SIZE, contentBox } from '../components/theme';
import { SLOTS, sized } from '../fit/slots';
import type { CodeScene, Hunk } from '../types';
import { splitRows, type SplitRow } from './diffRows';
import { CHANGE_WORD } from './marks';
import { layoutSteps, type FlowSteps, type StepLayout } from './stepsLayout';

export type View = 'split' | 'morph';

const SIGN_W = 26;
/** The narrowest line number column, with one number per row (split, or a source snippet) and with two (morph). */
const SPLIT_NUMBER_W = 66;
const MORPH_NUMBER_W = 58;
/** Room right of a line number, and the least left of it. */
const NUMBER_PAD = { right: 14, left: 8 };
export const SPLIT_GUTTER_W = SPLIT_NUMBER_W + SIGN_W;
/** Code sizes: the readable range, largest first. Past the smallest, code still shrinks to HARD_MIN rather than lose a character. */
const FONT_RANGE: Record<View, { min: number; max: number }> = {
  split: { min: 14, max: 20 },
  morph: { min: CODE_READABLE_MIN, max: 23 },
};
const HARD_MIN = 10;
/** Room kept between the end of the longest line and the edge of its panel. */
const CODE_RIGHT_PAD = 14;
const PANEL_PAD = 18;
const HEADER_H = 92;
const HEADER_GAP = 22;
const CALLOUT_W = 420;
const CALLOUT_GAP = 56;
const CALLOUT_BELOW_H = 112;
/** Padding of a callout card, across and down. */
const CALLOUT_PAD = { x: 52, y: 44 };
/** With a flow the code keeps this share of the width; the step diagram takes the rest. */
const FLOW_CODE_SHARE = 0.6;
const FLOW_GAP = 72;
const FLOW_CALLOUT_GAP = 36;
/** Unfocused rows kept above the first step and below the last; the rest of the hunk is cropped away. */
const CONTEXT_ROWS = 3;

const STATUS_LABEL: Record<Hunk['status'], string> = {
  added: CHANGE_WORD.added,
  modified: CHANGE_WORD.modified,
  deleted: CHANGE_WORD.removed,
  renamed: 'renamed',
  source: 'source',
};

/** Morph numbers each row with its old and new line like a unified diff; a source snippet has only its own numbers. */
const twoNumbers = (hunk: Hunk, view: View) => view === 'morph' && hunk.status !== 'source';

/** Width of a line number column: wide enough for the hunk's longest number at the largest size the view draws numbers. */
function numberW(hunk: Hunk, view: View): number {
  const digits = Math.max(
    0,
    ...hunk.lines.flatMap((l) => [l.oldLine, l.newLine].flatMap((n) => (n === null ? [] : [String(n).length]))),
  );
  const size = Math.round(FONT_RANGE[view].max * 0.85);
  const widest = measure('0'.repeat(digits), { family: 'mono', weight: 400, size });
  const base = twoNumbers(hunk, view) ? MORPH_NUMBER_W : SPLIT_NUMBER_W;
  return Math.max(base, Math.ceil(widest) + NUMBER_PAD.right + NUMBER_PAD.left);
}

/** Width of the line numbers and the change sign before a row's code. */
const gutterW = (hunk: Hunk, view: View) => numberW(hunk, view) * (twoNumbers(hunk, view) ? 2 : 1) + SIGN_W;

/** A code line with its tabs turned into spaces at CODE_TAB_SIZE stops, as the code is drawn. */
export function expandTabs(text: string): string {
  let out = '';
  for (const ch of text) out += ch === '\t' ? ' '.repeat(CODE_TAB_SIZE - (out.length % CODE_TAB_SIZE)) : ch;
  return out;
}

/** Code font and row height, sized so the longest shown line fits the code column. */
export interface CodeMetrics {
  fontSize: number;
  rowH: number;
  /** The shown lines at the smallest readable size, and at the size they are drawn, for the report. */
  readable: Fit;
  drawn: Fit;
}

function codeMetrics(hunk: Hunk, texts: readonly string[], view: View, panelW: number): CodeMetrics {
  const inner = panelW - 2;
  const column = (view === 'split' ? (inner - 1) / 2 : inner) - gutterW(hunk, view) - CODE_RIGHT_PAD;
  const lines = texts.map(expandTabs);
  const { min, max } = FONT_RANGE[view];
  const slot = { ...sized(SLOTS.code, column), size: max, min };
  const readable = fitLines(
    lines,
    view === 'split'
      ? slot
      : { ...slot, severity: 'warning', fix: 'the source line is long, so the code is drawn smaller' },
    Infinity,
    'hunkId',
  );
  const drawn = fitLines(
    lines,
    {
      ...slot,
      min: HARD_MIN,
      fix: 'a line is too long to show at all; leave this hunk out with "skipped", or show other lines of it',
    },
    Infinity,
    'hunkId',
  );
  return { fontSize: drawn.size, rowH: Math.round(drawn.size * 1.65), readable, drawn };
}

/**
 * Split view halves the code width, so it is the default only when the focus is mostly a before/after
 * comparison: removed lines beside the added lines that replace them. A focus on new code gets morph.
 */
function defaultView(hunk: Hunk, scene: CodeScene): View {
  const focus = lineFocusRanges(scene, hunk);
  const changed = (i: number | null) => i !== null && hunk.lines[i]!.type !== 'context';
  const focused = splitRows(hunk.lines).filter((row) =>
    [row.left, row.right].some((i) => changed(i) && focus[i!] !== null),
  );
  const paired = focused.filter((row) => changed(row.left) && changed(row.right)).length;
  return paired > 0 && 2 * paired >= focused.length ? 'split' : 'morph';
}

/**
 * One displayed row: a side-by-side pair of hunk.lines indices, or the same index twice in morph view.
 * `step` is the focus step the row belongs to, numbered top to bottom.
 */
export interface Slot extends SplitRow {
  step: number | null;
}

/**
 * The rows to show: the hunk cropped to CONTEXT_ROWS around its focus, plus how many steps they hold.
 * A scene with `steps` numbers rows by step, so step k always plays with its own spoken segment;
 * a focus-range scene numbers its ranges in the order they appear top to bottom.
 */
function cropSlots(hunk: Hunk, view: View, scene: CodeScene): { slots: Slot[]; stepCount: number } {
  const rangeOf = lineFocusRanges(scene, hunk);
  // Typing writes the new code, so removed lines are not drawn.
  const lines = hunk.lines.flatMap((line, i) => (scene.typing && line.type === 'del' ? [] : [i]));
  const rows = view === 'split' ? splitRows(hunk.lines) : lines.map((i) => ({ left: i, right: i }));
  const stepped = scene.steps?.length ?? 0;
  const order: number[] = [];
  const slots = rows.map((row) => {
    const ids = [row.left, row.right]
      .flatMap((i) => (i === null ? [] : [rangeOf[i] ?? null]))
      .filter((id) => id !== null);
    if (!ids.length) return { ...row, step: null };
    const id = Math.min(...ids);
    if (stepped) return { ...row, step: id };
    if (!order.includes(id)) order.push(id);
    return { ...row, step: order.indexOf(id) };
  });
  const focused = slots.flatMap((slot, i) => (slot.step === null ? [] : [i]));
  if (!focused.length) return { slots, stepCount: stepped };
  const from = Math.max(0, Math.min(...focused) - CONTEXT_ROWS);
  const to = Math.min(slots.length, Math.max(...focused) + 1 + CONTEXT_ROWS);
  return { slots: slots.slice(from, to), stepCount: stepped || order.length };
}

/** Width of the status pill and the line counts on either side of a code scene's path. */
function headerChrome(hunk: Hunk): number {
  const pill =
    measure(STATUS_LABEL[hunk.status], { family: 'sans', weight: 700, size: 20, letterSpacing: 1.5, upper: true }) +
    2 * 16 +
    2;
  const mono = { family: 'mono', weight: 600, size: 24 } as const;
  const range = hunk.status === 'deleted' ? `L${hunk.oldStartLine}` : `L${hunk.startLine}–${hunk.endLine}`;
  const counts =
    hunk.status === 'source' ? 0 : measure(`+${hunk.additions}`, mono) + measure(`−${hunk.deletions}`, mono) + 2 * 14;
  return pill + 2 * 22 + counts + 8 + measure(range, mono);
}

/** The smallest size a path too long for one line wraps at, to stay inside the header. */
const PATH_WRAP_MIN = 14;
const PATH_CUT_FIX =
  'the path is too long for the header even wrapped, so it is cut short; nothing to change unless the end matters';
const HEADER_CUT_FIX = 'the hunk header is too long for one line, so it is cut short; nothing to change';

/** JetBrains Mono's `line-height: normal` at `size` (ascent 1.02 em and descent 0.3 em, each rounded), as the header draws. */
const monoLine = (size: number) => Math.round(size * 1.02) + Math.round(size * 0.3);

/**
 * The header's path and hunk header: the hunk header on one line, cut short when it is too long; the path on one
 * line, else wrapped at the largest size from its smallest down to PATH_WRAP_MIN whose lines fit the header's
 * height with the hunk header, else cut short at that size. Each fit is false when it is cut short.
 */
function headerFits(pathText: string, header: string | undefined, width: number): { path: Fit; header: Fit | null } {
  const headerFit = header ? fitText(header, sized(SLOTS.hunkHeader, width), 'hunkId') : null;
  const head = headerFit && headerFit.lines.length > 1 ? { ...headerFit, fits: false, fix: HEADER_CUT_FIX } : headerFit;
  const room = HEADER_H - (head ? 6 + monoLine(head.size) : 0);
  const slot = sized(SLOTS.codePath, width);
  const one = fitText(pathText, slot, 'hunkId');
  if (one.fits) return { path: one, header: head };
  for (let size = slot.min; size >= PATH_WRAP_MIN; size--) {
    const lines = Math.max(1, Math.floor(room / monoLine(size)));
    const fit = fitTextAt(pathText, { ...slot, lines }, 'hunkId', size);
    if (fit.fits) return { path: fit, header: head };
    if (size === PATH_WRAP_MIN) return { path: { ...fit, fix: PATH_CUT_FIX }, header: head };
  }
  return { path: one, header: head };
}

type CalloutAt = 'beside' | 'below' | 'flow';

/** The output pane steps print into, beside the code: its window and every step's lines, wrapped as a terminal wraps them. */
export interface OutputPaneLayout {
  x: number;
  width: number;
  title: Fit;
  font: number;
  rowH: number;
  lines: { step: number; fit: Fit; y: number; h: number }[];
}

const OUTPUT_PAD = { x: 24, y: 18 };
const OUTPUT_GAP = 40;
/** With an output pane the code keeps this share of the width. */
const OUTPUT_CODE_SHARE = 0.58;
const OUTPUT_FONT = 22;

function layoutOutput(scene: CodeScene, x: number, width: number): OutputPaneLayout {
  const rowH = Math.round(OUTPUT_FONT * 1.5);
  const inner = width - 2 * OUTPUT_PAD.x;
  let y = OUTPUT_PAD.y;
  const lines = (scene.steps ?? []).flatMap((step, k) =>
    typeof step.output !== 'string'
      ? []
      : step.output.split('\n').map((raw) => {
          const fit = fitText(
            expandTerminalTabs(raw).trimEnd(),
            { ...sized(SLOTS.terminalOutput, inner), size: OUTPUT_FONT, min: OUTPUT_FONT },
            `steps[${k}].output`,
          );
          // A terminal wraps a long line rather than shrink it, so only its markup can be wrong.
          const placed = {
            step: k,
            fit: { ...fit, fits: true, styled: 0 },
            y,
            h: Math.max(1, fit.lines.length) * rowH,
          };
          y += placed.h;
          return placed;
        }),
  );
  return {
    x,
    width,
    title: fitText(scene.outputTitle ?? 'Output', sized(SLOTS.terminalWindow, width - 140), 'outputTitle'),
    font: OUTPUT_FONT,
    rowH,
    lines,
  };
}

export interface CodeLayout {
  view: View;
  flow: FlowSteps | null;
  slots: Slot[];
  stepCount: number;
  metrics: CodeMetrics;
  panelW: number;
  panelH: number;
  viewportH: number;
  path: Fit;
  header: Fit | null;
  /** Where the callout goes: beside a morph, below a split, under a step diagram, or nowhere. */
  callout: { at: CalloutAt; text: Fit; height: number } | null;
  steps: StepLayout | null;
  output: OutputPaneLayout | null;
  diagramLeft: number;
  diagramW: number;
  diagramTop: number;
}

/** Everything a code scene places before it animates: its view, rows, fonts, header, callout and step diagram. */
export function layoutCode(scene: CodeScene, hunk: Hunk): CodeLayout {
  const box = contentBox(false);
  const steps = scene.steps?.length ? scene.steps : null;
  const flow: FlowSteps | null = steps
    ? steps.every((step) => step.label)
      ? steps.map((step) => ({ label: step.label!, outcome: step.outcome }))
      : null
    : scene.flow?.length
      ? scene.flow
      : null;
  const flowPath = (k: number) => (steps ? `steps[${k}]` : `flow[${k}]`);
  const view: View =
    hunk.status === 'source' || scene.typing ? 'morph' : (scene.view ?? (flow ? 'morph' : defaultView(hunk, scene)));
  const { slots, stepCount } = cropSlots(hunk, view, scene);
  const calloutText = scene.calloutText?.trim() || null;
  const printing = !flow && Boolean(steps?.some((step) => typeof step.output === 'string'));
  const at: CalloutAt | null =
    calloutText === null ? null : flow ? 'flow' : view === 'morph' && !printing ? 'beside' : 'below';

  const panelW = flow
    ? Math.round(box.width * FLOW_CODE_SHARE)
    : printing
      ? Math.round(box.width * OUTPUT_CODE_SHARE)
      : at === 'beside'
        ? box.width - CALLOUT_W - CALLOUT_GAP
        : box.width;
  const panelH = box.height - HEADER_H - HEADER_GAP - (at === 'below' ? CALLOUT_BELOW_H + 28 : 0);
  const shown = slots
    .flatMap((slot) => [slot.left, slot.right])
    .flatMap((i) => (i === null ? [] : [hunk.lines[i]!.text]));
  const metrics = codeMetrics(hunk, [...new Set(shown)], view, panelW);

  const diagramLeft = panelW + FLOW_GAP;
  const diagramW = box.width - diagramLeft;
  const calloutWidth = at === 'flow' ? diagramW : at === 'beside' ? CALLOUT_W : box.width;
  const calloutFit = calloutText
    ? fitText(
        calloutText,
        { ...sized(SLOTS.callout, calloutWidth - CALLOUT_PAD.x), lines: at === 'beside' ? 5 : at === 'flow' ? 4 : 2 },
        'calloutText',
      )
    : null;
  const callout = calloutFit && at ? { at, text: calloutFit, height: calloutFit.height + CALLOUT_PAD.y } : null;
  const flowCalloutBlock = callout?.at === 'flow' ? callout.height + FLOW_CALLOUT_GAP : 0;
  const stepLayout = flow ? layoutSteps(flow, diagramW, panelH - flowCalloutBlock, flowPath) : null;

  const pathText = hunk.status === 'renamed' && hunk.oldFile ? `${hunk.oldFile} → ${hunk.file}` : hunk.file;
  const textW = box.width - headerChrome(hunk);
  const header = headerFits(pathText, hunk.header || undefined, textW);
  return {
    view,
    flow,
    slots,
    stepCount,
    metrics,
    panelW,
    panelH,
    viewportH: panelH - PANEL_PAD * 2,
    path: header.path,
    header: header.header,
    callout,
    steps: stepLayout,
    output: printing ? layoutOutput(scene, panelW + OUTPUT_GAP, box.width - panelW - OUTPUT_GAP) : null,
    diagramLeft,
    diagramW,
    diagramTop: stepLayout ? Math.max(0, (panelH - stepLayout.height - flowCalloutBlock) / 2) : 0,
  };
}

/**
 * Each changed line of the scene's hunk as the player draws it: "seen" when some frame has it on screen, "unseen"
 * when it is cropped in but no frame brings it into view, and absent when the scene's own focus crops it away. The
 * scene crops the hunk to its focus and a few rows around it, and its camera then centres each step in turn, planned
 * on the settled layout (src/components/CodeDiff.tsx), so rows that are cropped in but taller than the frame, or
 * between two steps far apart, stay out of every frame. Lines the focus crops away are left out on purpose, and
 * neither are the context rows the crop keeps around the focus. A removed line of a morph is on screen while its step
 * plays, so it counts as seen once cropped in.
 */
function changedLineViews(hunk: Hunk, layout: CodeLayout, every = false): { index: number; seen: boolean }[] {
  const { slots, stepCount, metrics, viewportH, view } = layout;
  const rowOf = new Map<number, number>();
  slots.forEach((slot, r) => {
    for (const i of [slot.left, slot.right]) if (i !== null) rowOf.set(i, r);
  });
  const heights = slots.map((slot) => (view === 'morph' && hunk.lines[slot.left!]!.type === 'del' ? 0 : metrics.rowH));
  const tops: number[] = [];
  let y = 0;
  for (const h of heights) {
    tops.push(y);
    y += h;
  }
  const maxScroll = Math.max(0, y - viewportH);
  const stops: number[] = [];
  for (let k = 0; k < stepCount; k++) {
    const rows = slots.flatMap((slot, r) => (slot.step === k ? [r] : []));
    const previous = stops[k - 1] ?? 0;
    if (!rows.length) {
      stops.push(previous);
      continue;
    }
    const top = tops[rows[0]!]!;
    const bottom = tops[rows.at(-1)!]! + heights[rows.at(-1)!]!;
    stops.push(Math.max(previous, Math.min(maxScroll, Math.max(0, (top + bottom) / 2 - viewportH / 2))));
  }
  if (!stops.length) stops.push(0);
  const seenRow = (r: number) =>
    heights[r] === 0 ||
    stops.some((s) => Math.min(tops[r]! + heights[r]!, s + viewportH) - Math.max(tops[r]!, s) > heights[r]! / 2);
  // With a focus, the few rows the crop keeps around it belong to no step; the camera does not aim at them, so
  // they are context, not lines the writer asked to show. Without a focus every row is drawn and counts.
  const focused = slots.some((slot) => slot.step !== null);
  return hunk.lines.flatMap((line, index) => {
    if (line.type === 'context' && !every) return [];
    const r = rowOf.get(index);
    // A line cropped away by a focus the scene chose is left out on purpose; only a line cropped in can be missed.
    if (r === undefined || (focused && slots[r]!.step === null)) return [];
    return [{ index, seen: seenRow(r) }];
  });
}

/** The indexes into `hunk.lines` of the changed lines the scene draws but never brings into view, ascending. */
export function unseenLines(scene: CodeScene, hunk: Hunk, layout: CodeLayout = layoutCode(scene, hunk)): number[] {
  return changedLineViews(hunk, layout).flatMap((l) => (l.seen ? [] : [l.index]));
}

/**
 * The indexes into `hunk.lines` of the changed lines some frame of the scene has on screen, ascending. A snippet has
 * no changed line of its own, so for one every line it draws counts: the lines of the diff that sit on them are shown.
 */
export function shownLines(scene: CodeScene, hunk: Hunk, layout: CodeLayout = layoutCode(scene, hunk)): number[] {
  return changedLineViews(hunk, layout, hunk.status === 'source').flatMap((l) => (l.seen ? [l.index] : []));
}

/** How many rows of code the frame draws at once for this scene, so a step's lines can be sized to fit. */
export function frameRows(layout: CodeLayout): number {
  return Math.max(1, Math.floor(layout.viewportH / layout.metrics.rowH));
}
