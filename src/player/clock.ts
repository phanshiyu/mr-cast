// The player's timing: where each voice clip plays on the video's frame clock, how sharp to draw and how often.

import { FPS, WIDTH, type TimedScene } from '../utils/timing';

/** A voice clip on the video's timeline: it starts at frame `from` and is cut at frame `to`, as Walkthrough.tsx plays it. */
interface VoiceClip {
  src: string;
  from: number;
  to: number;
  seconds: number;
}

export function voiceClips(scenes: readonly TimedScene[]): VoiceClip[] {
  return scenes.flatMap((t) =>
    t.segments.flatMap((s) =>
      s.clip?.src
        ? [
            {
              src: s.clip.src,
              from: t.from + s.voiceFrom,
              to: t.from + s.from + s.durationInFrames,
              seconds: s.clip.seconds,
            },
          ]
        : [],
    ),
  );
}

/** How far into `clip` frame `frame` is, in seconds, or null when the clip is silent then. */
export function clipTime(clip: VoiceClip, frame: number): number | null {
  if (frame < clip.from || frame >= clip.to) return null;
  const t = (frame - clip.from) / FPS;
  return t < clip.seconds ? t : null;
}

/**
 * The scale to draw at to fill `cssWidth` CSS pixels at `dpr` device pixels each. Above half size it is the video's own
 * 1920: the engine resamples its pictures at a size between, which costs more than drawing them whole.
 */
export function fullScale(cssWidth: number, dpr: number): number {
  const scale = (cssWidth * dpr) / WIDTH;
  return scale > 0.5 ? 1 : Math.max(0.1, scale);
}

/** While playing, a drawn frame stands for this many at most: 3 draws 10 a second. */
const MAX_STRIDE = 3;

/** A draw's budget at 30 frames a second, of the 33 ms between frames. */
const BUDGET_MS = 28;

/**
 * How many video frames each drawn frame stands for while playing, from the stride now and a typical draw's time. A
 * picture too slow to draw drops frames and never loses sharpness.
 */
export function nextStride(stride: number, typicalMs: number): number {
  if (typicalMs > BUDGET_MS * stride) return Math.min(MAX_STRIDE, stride + 1);
  // Back up only with room to spare, so it does not flicker between two strides.
  if (typicalMs < BUDGET_MS * (stride - 1) * 0.85) return Math.max(1, stride - 1);
  return stride;
}
