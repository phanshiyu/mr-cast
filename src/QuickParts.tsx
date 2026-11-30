import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/** Shown when `play` could not make the voice, so the walkthrough plays silent with subtitles. */
export const VoiceFailed: React.FC = () => (
  <span className="rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-rose-200" aria-live="polite">
    Voice failed, see the terminal
  </span>
);

const NEXT_STEPS = [
  { say: 'go deeper', what: 'A full walkthrough of the same code, keeping these scenes.' },
  { say: 'the whole branch', what: "A full walkthrough of the branch's changes." },
  { say: 'save it', what: 'This video as an MP4.' },
];

/** What a quick video can become next, as phrases to type to Claude. */
export const QuickEndCard: React.FC = () => {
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
    // On a phone the player is short, so the card scrolls inside it and drops the descriptions.
    <div className="absolute inset-x-0 top-0 bottom-20 flex justify-center overflow-y-auto bg-black/75 p-2 sm:items-center sm:p-6">
      <div className="my-auto w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1018] p-3 sm:p-5">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Next, say to Claude</div>
        <ul className="mt-2 flex flex-col gap-1.5 sm:mt-3 sm:gap-2">
          {NEXT_STEPS.map(({ say, what }) => (
            <li
              key={say}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1 sm:py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm text-white">"{say}"</div>
                <div className="hidden text-xs text-slate-400 sm:block">{what}</div>
              </div>
              <button
                type="button"
                onClick={() => copy(say)}
                aria-label={
                  copied?.text === say ? (copied.ok ? 'Copied' : 'Could not copy; type it to Claude') : `Copy "${say}"`
                }
                className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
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
