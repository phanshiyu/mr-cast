import { Check, Copy, ListChecks } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { parseMarkup, plainText } from '../shared/markup.mjs';
import { alsoText, flagText, readingChecklist, type ReadingOrder } from '../shared/reading.mjs';
import { severityInk } from './components/theme';

type Copied = 'idle' | 'copied' | 'failed';

/**
 * A pre-read's reading order beside the video, to follow in the editor once it ends: every item with its file and
 * lines, what to check, the finding it carries and the chapter that explains it, which seeks the video there.
 */
export const ReadingPanel: React.FC<{ order: ReadingOrder; onScene: (scene: number) => void }> = ({
  order,
  onScene,
}) => {
  const [copied, setCopied] = useState<Copied>('idle');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(`${readingChecklist(order)}\n`);
      setCopied('copied');
      timer.current = window.setTimeout(() => setCopied('idle'), 2000);
    } catch {
      // A browser that refuses the clipboard gets the checklist to copy by hand; it stays until the next copy.
      setCopied('failed');
    }
  };
  return (
    <section aria-label="Reading order" className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          <ListChecks size={15} className="text-indigo-300" />
          Reading order
        </h2>
        <button
          type="button"
          onClick={() => void copy()}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200 hover:bg-white/10"
        >
          {copied === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {copied === 'copied' ? 'Copied' : 'Copy as checklist'}
        </button>
      </div>
      {copied === 'failed' ? (
        <div className="mb-3">
          <p className="mb-1 text-xs text-amber-200">
            The browser blocked the clipboard. Copy the checklist from here:
          </p>
          <textarea
            readOnly
            // biome-ignore lint/a11y/noAutofocus: the box appears only after the copy button failed, so focus goes to the text to copy
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            value={`${readingChecklist(order)}\n`}
            rows={6}
            className="w-full rounded-lg border border-white/10 bg-black/30 p-2 font-mono text-xs text-slate-200"
          />
        </div>
      ) : null}
      {order.groups.map((group, g) => (
        <div key={g} className="mb-3 last:mb-0">
          {group.title ? (
            <div className="mb-1.5 text-xs font-medium text-slate-400">{plainText(group.title)}</div>
          ) : null}
          <ol className="flex flex-col gap-1.5">
            {group.items.map((item) => (
              <li key={item.hunkId} className="flex gap-3 text-sm">
                <span className="w-5 shrink-0 text-right font-mono text-slate-400">{item.number}.</span>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-mono text-slate-200">
                    {item.where}
                    {alsoText(item)}
                  </span>
                  <span className="text-slate-300">
                    {' '}
                    <Markup text={item.check} />
                  </span>
                  {item.why ? (
                    <div className="text-xs text-slate-400">
                      <Markup text={item.why} />
                    </div>
                  ) : null}
                  {item.finding ? (
                    <div className="text-xs" style={{ color: severityInk[item.finding.severity] }}>
                      {flagText(item.finding)}
                    </div>
                  ) : null}
                  {item.explainedIn ? (
                    <button
                      type="button"
                      onClick={() => onScene(item.explainedIn!.scene)}
                      className="block text-xs text-slate-400 hover:text-indigo-300"
                    >
                      Explained in: {item.explainedIn.chapter}
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {order.skim.length ? (
        <div className="mt-3 border-t border-white/5 pt-3 text-xs text-slate-400">
          {order.skim.map((group, g) => (
            <div key={g}>
              Skim{group.title ? ` (${plainText(group.title)})` : ''}:{' '}
              <span className="font-mono [overflow-wrap:anywhere]">
                {group.items.map((item) => item.where).join(', ')}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
};

/** Text with its inline markup as the scene draws it: code in a monospace chip, bold kept; the rest plain. */
const Markup: React.FC<{ text: string }> = ({ text }) => (
  <>
    {parseMarkup(text).runs.map((run, i) =>
      run.code ? (
        <code key={i} className="rounded bg-white/10 px-1 font-mono text-[0.9em] text-slate-100">
          {run.text}
        </code>
      ) : run.bold ? (
        <strong key={i} className="font-semibold text-slate-100">
          {run.text}
        </strong>
      ) : (
        <span key={i}>{run.text}</span>
      ),
    )}
  </>
);
