import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** Shown when `play` could not make the voice, so the walkthrough plays silent with subtitles. */
export const VoiceFailed: React.FC = () => (
  <span className="rounded-sm border border-warn/30 bg-warn/10 px-3 py-1 text-warn" aria-live="polite">
    Voice failed, see the terminal
  </span>
);

const NEXT_STEPS = [
  { say: 'go deeper', what: 'A full walkthrough of the same code, keeping these scenes.' },
  { say: 'the whole branch', what: "A full walkthrough of the branch's changes." },
  { say: 'save it', what: 'This video as an MP4.' },
];

/**
 * What a quick video can become next, as phrases to type to Claude: over the video's last frame, or, `below`, as a card
 * under a video too short to hold it.
 */
export const QuickEndCard: React.FC<{ below?: boolean; className: string }> = ({ below = false, className }) => {
  const [copied, setCopied] = useState<{ text: string; ok: boolean } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = (text: string) => {
    const done = (ok: boolean) => {
      setCopied({ text, ok });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 2000);
    };
    // A browser that refuses the clipboard shows a cross; the phrase stays on screen to type by hand.
    if (!navigator.clipboard) return done(false);
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(false),
    );
  };
  return (
    <div
      className={`${className} justify-center ${below ? 'flex' : 'absolute inset-0 items-center overflow-y-auto bg-board/80 p-6 pb-14'}`}
    >
      <div className="w-full max-w-md rounded-lg border border-chalk/10 bg-panel p-3 sm:p-5">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-chalk-muted">Next, say to Claude</div>
        <ul className="mt-2 divide-y divide-chalk/10">
          {NEXT_STEPS.map(({ say, what }) => (
            <li key={say} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm">"{say}"</div>
                <div className="text-xs text-chalk-muted">{what}</div>
              </div>
              <button
                type="button"
                onClick={() => copy(say)}
                aria-label={
                  copied?.text === say ? (copied.ok ? 'Copied' : 'Could not copy; type it to Claude') : `Copy "${say}"`
                }
                className="rounded-sm p-1.5 text-chalk-muted hover:bg-chalk/10 hover:text-chalk"
              >
                {copied?.text === say ? copied.ok ? <Check size={14} /> : <X size={14} /> : <Copy size={14} />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
