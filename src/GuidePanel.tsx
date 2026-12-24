import { BookOpenCheck, Check, ChevronUp, Circle } from 'lucide-react';
import { NOT_STATED, type GuidePanel as Guide } from '../shared/guide.mjs';

/**
 * A branch video's brief beside the video (docs/adr/0037-reviewer-brief.md): the six questions a reviewer has with
 * their short answers, a mark for the ones the video has reached, and a click that seeks to the first scene that
 * tells each; then the places to open first, and the questions for the author. It is part of the page, not of the
 * composition, so the rendered MP4 never has it.
 */
export const GuidePanel: React.FC<{
  guide: Guide;
  scene: number;
  onScene: (scene: number) => void;
  /** Hides the panel; the G key does the same, and a Show button takes its place. */
  onHide: () => void;
  ref?: React.Ref<HTMLElement>;
}> = ({ guide, scene, onScene, onHide, ref }) => (
  <section
    ref={ref}
    aria-label="Guide to this change"
    className="rounded-lg border border-chalk/10 bg-chalk/[0.03] px-5 py-4"
  >
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-chalk-muted">
        <BookOpenCheck size={15} className="text-accent" />
        Guide
      </h2>
      <button
        type="button"
        onClick={onHide}
        aria-expanded={true}
        className="flex min-h-7 items-center gap-1 rounded-sm px-2 text-xs text-chalk-muted hover:bg-chalk/5 hover:text-chalk"
      >
        <ChevronUp size={13} /> Hide
      </button>
    </div>
    <div className="grid gap-x-8 gap-y-4 xl:grid-cols-2">
      <ol className="flex flex-col gap-1">
        {/* With the places to open first listed beside them, a question that only counts them says nothing. */}
        {guide.questions
          .filter((q) => !(q.id === 'check' && guide.check.length))
          .map((q) => {
            const reached = q.scene !== null && q.scene <= scene;
            return (
              <li key={q.id}>
                <button
                  type="button"
                  disabled={q.scene === null}
                  onClick={() => (q.scene === null ? undefined : onScene(q.scene))}
                  className="-mx-2 flex w-[calc(100%+1rem)] gap-3 rounded-sm px-2 py-1.5 text-left enabled:hover:bg-chalk/5"
                >
                  {reached ? (
                    <Check size={14} className="mt-1 shrink-0 text-accent" aria-label="The video has reached this" />
                  ) : (
                    <Circle size={14} className="mt-1 shrink-0 text-chalk-faint" aria-label="Not reached yet" />
                  )}
                  <span className="min-w-0 text-sm">
                    <span className={reached ? 'block font-medium text-chalk' : 'block font-medium text-chalk/80'}>
                      {q.label}
                    </span>
                    <span className={q.answer ? 'block text-chalk/80' : 'block text-chalk-muted'}>
                      {q.answer ?? NOT_STATED}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
      </ol>
      <div className="flex flex-col gap-4">
        {guide.parts.length ? (
          <div>
            <h3 className="mb-1.5 text-xs font-medium text-chalk-muted">What each part does</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {guide.parts.map((p) => (
                <li key={p.name}>
                  <span className={p.weight === 'routine' ? 'font-medium text-chalk-muted' : 'font-medium text-chalk'}>
                    {p.name}
                  </span>
                  <span className="text-chalk-muted"> {p.does}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {guide.check.length ? (
          <div>
            <h3 className="mb-1.5 text-xs font-medium text-chalk-muted">Open first</h3>
            <ul className="flex flex-col gap-1.5">
              {guide.check.map((c) => (
                <li key={c.where}>
                  <button
                    type="button"
                    disabled={c.scene === null}
                    onClick={() => (c.scene === null ? undefined : onScene(c.scene))}
                    className="-mx-2 w-[calc(100%+1rem)] rounded-sm px-2 py-1 text-left text-sm enabled:hover:bg-chalk/5"
                  >
                    <span className="break-all font-mono">{c.where}</span>
                    <span className="text-chalk/80"> {c.what}</span>
                    {c.why ? <span className="block text-xs text-chalk-muted">{c.why}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {guide.decisions.length ? (
          <div>
            <h3 className="mb-1.5 text-xs font-medium text-chalk-muted">Decisions</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {guide.decisions.map((d) => (
                <li key={d.text}>
                  <span
                    className={`block text-xs [overflow-wrap:anywhere] ${d.kind === 'mine' ? 'text-warn' : 'text-chalk-muted'}`}
                  >
                    {d.lead}
                  </span>
                  <span className="text-chalk/80">{d.text}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {guide.ask.length ? (
          <div>
            <h3 className="mb-1.5 text-xs font-medium text-chalk-muted">Ask the author</h3>
            <ul className="flex list-disc flex-col gap-1 pl-4 text-sm text-chalk/80">
              {guide.ask.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  </section>
);
