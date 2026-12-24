import { Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sceneChapter } from '../shared/chapters.mjs';
import { loadWorld, needsWorld } from '../shared/map.mjs';
import { normalizeStoryboard } from '../shared/normalize.mjs';
import { parseStoryboard } from '../shared/storyboard-json.mjs';
import { checkPlan } from '../shared/plan.mjs';
import { PlanPage, type BuiltPicks } from './PlanPage';
import { GuidePanel } from './GuidePanel';
import { ReadingPanel } from './ReadingPanel';
import { guidePanel, sceneQuestions } from '../shared/guide.mjs';
import { readingOrder } from '../shared/reading.mjs';
import type { HunkMap, ImageManifest, Plan, Voiceover, WalkthroughProps } from './types';
import type { SpokenSegment } from '../shared/timing.mjs';
import { captionPage } from './utils/captions';
import { CanvasPlayer } from './player/CanvasPlayer';
import type { PlayerHandle } from './player/types';
import { formatTime, spokenAt, timeline, totalDurationInFrames, type TimedScene } from './utils/timing';
import { QuickEndCard, VoiceFailed } from './QuickParts';

interface Meta {
  mode?: 'diff' | 'explain';
  base?: string;
  head?: string;
  branch?: string;
  quick?: boolean;
}

/** plan.json as the page can use it, or the problems Claude still has to fix in it. */
type PlanData = { status: 'ok'; plan: Plan; built: BuiltPicks | null } | { status: 'invalid'; errors: string[] };

/** What the command serving the page was run with (`settings.json`). */
interface ServedSettings {
  audience?: string;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; file: string; message: string }
  // One `walkthrough` object per load: the Player restarts its frame clock whenever `inputProps` changes
  // identity, and this component re-renders on every frame. It is null before Claude writes the storyboard.
  | {
      status: 'ready';
      walkthrough: WalkthroughProps | null;
      meta: Meta | null;
      plan: PlanData | null;
      settings: ServedSettings | null;
    };

type Tab = 'video' | 'plan';

class DataError extends Error {
  constructor(
    readonly file: string,
    message: string,
  ) {
    super(message);
  }
}

async function fetchJson<T>(file: string): Promise<T> {
  const found = await fetchOptional<T>(file);
  if (found === null) throw new DataError(file, 'HTTP 404 Not Found');
  return found;
}

/** The data file, or null when the run has none. */
async function fetchOptional<T>(file: string, parse: (text: string) => unknown = JSON.parse): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`./data/${file}`, { cache: 'no-store' });
  } catch (err) {
    throw new DataError(file, `network error: ${(err as Error).message}`);
  }
  // The server answers a run's missing optional file with 204, so the console shows no error for it.
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new DataError(file, `HTTP ${res.status} ${res.statusText}`);
  try {
    return parse(await res.text()) as T;
  } catch (err) {
    throw new DataError(file, `invalid JSON: ${(err as Error).message}`);
  }
}

async function loadPlan(preread: boolean): Promise<PlanData | null> {
  let plan: unknown;
  try {
    plan = await fetchOptional<unknown>('plan.json');
  } catch (err) {
    return { status: 'invalid', errors: [err instanceof DataError ? err.message : String(err)] };
  }
  if (plan === null) return null;
  // A pre-read's plan may not offer the code view, as the terminal checks it.
  const { errors } = checkPlan(plan, { preread });
  if (errors.length) return { status: 'invalid', errors };
  const built = await fetchOptional<{ topics?: BuiltPicks }>('plan-built.json').catch(() => null);
  return { status: 'ok', plan: plan as Plan, built: built?.topics ?? null };
}

async function loadAll(): Promise<LoadState> {
  try {
    const settings = await fetchOptional<ServedSettings>('settings.json').catch(() => null);
    const [storyboard, plan, meta] = await Promise.all([
      fetchOptional<{ scenes?: unknown }>('storyboard.json', parseStoryboard).catch((err: unknown) => {
        // On the plan page a storyboard Claude is still writing (empty or half written) leaves the plan on screen.
        if (onPlanPath()) return null;
        throw err;
      }),
      loadPlan(settings?.audience === 'preread'),
      fetchJson<Meta>('meta.json').catch(() => null),
    ]);
    // Before Claude writes the storyboard, the run has only the plan, and the page shows only the plan.
    const unfinished =
      storyboard !== null && (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) && onPlanPath();
    if ((storyboard === null || unfinished) && (plan || onPlanPath()))
      return { status: 'ready', walkthrough: null, meta, plan, settings };
    if (storyboard === null) throw new DataError('storyboard.json', 'HTTP 404 Not Found');
    if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
      throw new DataError('storyboard.json', 'expected a non-empty "scenes" array');
    }
    const [hunks, voiceover, images] = await Promise.all([
      fetchJson<HunkMap>('hunks.json'),
      fetchJson<Voiceover>('voiceover.json').catch(() => null),
      fetchOptional<ImageManifest>('images.json').catch(() => null),
      needsWorld(storyboard) ? loadWorld() : null,
    ]);
    return {
      status: 'ready',
      walkthrough: {
        storyboard: normalizeStoryboard(storyboard, hunks),
        hunks,
        showCaptions: false,
        preread: settings?.audience === 'preread',
        voiceover,
        audioBaseUrl: './data/',
        images: images ?? {},
        imageBaseUrl: './data/',
      },
      meta,
      plan,
      settings,
    };
  } catch (err) {
    if (err instanceof DataError) return { status: 'error', file: err.file, message: err.message };
    return { status: 'error', file: 'unknown', message: String(err) };
  }
}

const onPlanPath = () => /\/plan\/?$/.test(window.location.pathname);

/** The write token mr-cast put in the URL it opened, as `#token=<hex>`. */
const urlToken = () => /token=([0-9a-f]{32})/.exec(window.location.hash)?.[1] ?? null;

function activeIndex(chapters: readonly TimedScene[], frame: number): number {
  const i = chapters.findIndex((c) => frame < c.from + c.durationInFrames);
  return i === -1 ? chapters.length - 1 : i;
}

export const App: React.FC = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const playerRef = useRef<PlayerHandle>(null);
  const resumeFrame = useRef<number | null>(null);
  const [frame, setFrame] = useState(0);
  const [rate, setRate] = useState(1);
  const [tab, setTab] = useState<Tab>(() => (onPlanPath() ? 'plan' : 'video'));
  const [updating, setUpdating] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  // Why the last edit was not taken: the page keeps the last good storyboard and says so.
  const [problems, setProblems] = useState<string[]>([]);
  const token = useMemo(urlToken, []);
  // Each load's number: a slow load that finishes after a newer one is dropped, so the newest data stays on screen.
  const loads = useRef(0);

  const reload = useCallback(async () => {
    const n = ++loads.current;
    const frameNow = playerRef.current?.getCurrentFrame() ?? null;
    const next = await loadAll();
    if (n !== loads.current) return;
    resumeFrame.current = frameNow;
    setState(next);
    setUpdating(false);
  }, []);

  useEffect(() => {
    void reload();
    // One stream per tab, since a browser opens at most six connections to a host.
    const events = new EventSource('./events');
    let lost = false;
    events.addEventListener('change', () => void reload());
    events.addEventListener('updating', () => setUpdating(true));
    events.addEventListener('problems', (e) => {
      try {
        const lines: unknown = JSON.parse((e as MessageEvent<string>).data);
        setProblems(Array.isArray(lines) ? lines.map(String) : []);
      } catch {
        setProblems([]);
      }
    });
    // The browser retries a dropped stream on its own; the page says live reload is off until it is back,
    // then loads again, since files may have changed while no one was told.
    events.addEventListener('error', () => {
      lost = true;
      setDisconnected(true);
    });
    events.addEventListener('open', () => {
      setDisconnected(false);
      if (lost) void reload();
      lost = false;
    });
    return () => events.close();
  }, [reload]);

  const ready = state.status === 'ready' ? state : null;
  const walk = ready?.walkthrough ?? null;
  // The tab names the walkthrough, so two players open side by side can be told apart.
  const pageTitle = walk?.storyboard.title;
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} · mr-cast` : 'mr-cast';
  }, [pageTitle]);
  const view: Tab = !walk ? 'plan' : !ready?.plan ? 'video' : tab;
  // `play` opens the page once the voice is ready, so only a page opened earlier finds it still being made.
  const voicing = Boolean(walk?.voiceover?.pending);
  const shown = voicing ? null : walk;
  const chapters = useMemo(() => (shown ? timeline(shown.storyboard, shown.voiceover) : []), [shown]);
  const total = shown ? totalDurationInFrames(shown.storyboard, shown.voiceover) : 1;
  const voiced = chapters.some((c) => c.segments.some((s) => s.clip));
  const [ended, setEnded] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the Player mounts only while a storyboard is shown, so the listeners go on again when shown changes
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (resumeFrame.current !== null) {
      player.seekTo(Math.min(resumeFrame.current, total - 1));
      resumeFrame.current = null;
    }
    const onFrame = (e: { detail: { frame: number } }) => setFrame(e.detail.frame);
    // A seek back from the end takes the end card away, so it does not cover the frame sought to.
    const onSeeked = (e: { detail: { frame: number } }) => {
      setFrame(e.detail.frame);
      if (e.detail.frame < total - 1) setEnded(false);
    };
    const onEnded = () => setEnded(true);
    const onPlay = () => setEnded(false);
    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('seeked', onSeeked);
    player.addEventListener('ended', onEnded);
    player.addEventListener('play', onPlay);
    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('seeked', onSeeked);
      player.removeEventListener('ended', onEnded);
      player.removeEventListener('play', onPlay);
    };
  }, [shown, total]);

  const current = activeIndex(chapters, frame);
  const planData = ready?.plan?.status === 'ok' ? ready.plan.plan : null;
  const reading = useMemo(
    () => (shown ? readingOrder(shown.storyboard, shown.hunks, planData) : null),
    [shown, planData],
  );
  // A branch video's brief; a pre-read keeps its reading panel as it is.
  // A reading scene with no items of its own draws the brief's check list, which the guide already shows.
  const readingFromBrief = useMemo(
    () => Boolean(shown?.storyboard.scenes.some((s) => s.type === 'reading' && !s.items?.length)),
    [shown],
  );
  // The guide is a branch video's: an explanation or a quick video has no brief that validate checked.
  const branchVideo = ready?.meta?.mode !== 'explain' && !ready?.meta?.quick;
  const guide = useMemo(
    () =>
      shown && branchVideo && ready?.settings?.audience !== 'preread'
        ? guidePanel(shown.storyboard, shown.hunks)
        : null,
    [shown, branchVideo, ready?.settings?.audience],
  );
  // Closed until asked for: open, it repeats what the video says and doubles the page's height.
  const [guideOpen, setGuideOpen] = useState(false);
  const guideRef = useRef<HTMLElement>(null);
  const showGuideRef = useRef<HTMLButtonElement>(null);
  /** Shows or hides the guide; focus inside the panel moves to the button that brings it back, not to the page. */
  const toggleGuide = useCallback(() => {
    const inside = Boolean(guideRef.current?.contains(document.activeElement));
    const onShow = document.activeElement === showGuideRef.current;
    setGuideOpen((open) => !open);
    // The focused control goes away either way: focus moves to the one that takes its place.
    if (inside) requestAnimationFrame(() => showGuideRef.current?.focus());
    else if (onShow)
      requestAnimationFrame(() => guideRef.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus());
  }, []);
  const seekChapter = useCallback(
    (index: number) => {
      const target = chapters[Math.max(0, Math.min(chapters.length - 1, index))];
      if (!target) return;
      // A chapter starts with its build, so the first frame is still empty: paused, the player shows the chapter
      // built, where its voice starts; playing, it starts from the beginning.
      const built = Math.max(0, (target.segments[0]?.voiceFrom ?? 0) - 1);
      const player = playerRef.current;
      player?.seekTo(player.isPlaying() ? target.from : target.from + Math.min(built, target.durationInFrames - 1));
    },
    [chapters],
  );

  const switchTab = useCallback((next: Tab) => {
    if (next === 'plan') playerRef.current?.pause();
    setTab(next);
    window.history.replaceState(null, '', `${next === 'plan' ? 'plan' : './'}${window.location.hash}`);
  }, []);

  useEffect(() => {
    if (view !== 'video') return;
    const onKey = (e: KeyboardEvent) => {
      // Alt+arrow is the browser's back and forward, and a modifier means some other shortcut.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      // A slider keeps its arrows (the seek bar moves five seconds, the volume its level), but Space still plays.
      const slider = t instanceof HTMLInputElement && t.type === 'range';
      if (t instanceof HTMLInputElement && !slider) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const arrow = key === 'ArrowLeft' || key === 'ArrowRight';
      if (arrow && (slider || e.shiftKey)) return;
      if (key === ' ') {
        e.preventDefault();
        // A held Space would toggle on every repeat.
        if (!e.repeat) playerRef.current?.toggle();
      } else if (e.repeat) {
        return;
      } else if (key === 'ArrowLeft' || key === 'j') {
        e.preventDefault();
        seekChapter(current - 1);
      } else if (key === 'ArrowRight' || key === 'k') {
        e.preventDefault();
        seekChapter(current + 1);
      } else if (key === 'g' && guide) {
        e.preventDefault();
        toggleGuide();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, seekChapter, view, guide, toggleGuide]);

  // The active chapter stays in view in the chapter list, however long it is.
  const chapterList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const item = chapterList.current?.children[current];
    if (item instanceof HTMLElement) item.scrollIntoView({ block: 'nearest' });
  }, [current]);

  if (state.status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-chalk-muted">Loading walkthrough…</div>
    );
  }
  if (voicing) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-2 p-8 text-center" aria-live="polite">
        {disconnected ? (
          <div className="mb-2 rounded-sm border border-warn/30 bg-warn/10 px-3 py-1 text-xs text-warn">
            Disconnected from mr-cast, live reload is off
          </div>
        ) : null}
        <div className="text-base">Making the voice-over…</div>
        <div className="text-sm text-chalk-muted">
          The video starts here once every scene is voiced. The terminal shows how far it is.
        </div>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="flex h-screen items-center justify-center p-8">
        <div className="max-w-xl rounded-lg border border-warn/30 bg-warn/10 p-6">
          <div className="text-xs font-semibold uppercase tracking-widest text-warn">Could not load {state.file}</div>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-sm">{state.message}</pre>
          <button
            type="button"
            onClick={() => void reload()}
            className="mt-5 rounded-sm bg-chalk/10 px-4 py-2 text-sm hover:bg-chalk/20"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { meta, plan, settings } = state;
  const branch = meta?.branch ?? meta?.head;
  const disconnectedNote = disconnected ? (
    <span className="rounded-sm border border-warn/30 bg-warn/10 px-3 py-1 text-warn" role="status">
      Disconnected from mr-cast, live reload is off
    </span>
  ) : null;
  const planView = (
    <PlanView
      plan={plan}
      token={token}
      hasVideo={Boolean(shown)}
      title={shown?.storyboard.title ?? 'What the video will cover'}
      branch={branch}
      explanation={meta?.mode === 'explain'}
      active={view === 'plan'}
      preread={settings?.audience === 'preread'}
    />
  );
  // The plan page has no header of its own for the note, so it floats at the top right.
  const floatingNote = disconnectedNote ? (
    <div className="fixed right-4 top-3 z-30 text-xs">{disconnectedNote}</div>
  ) : null;
  if (!shown)
    return (
      <Backdrop>
        {floatingNote}
        {planView}
      </Backdrop>
    );

  const { storyboard } = shown;
  const active = chapters[current]!;
  // Browsers block autoplay with sound, so a voiced walkthrough waits for a click; so does a viewer who asked for
  // less motion. Either way a Play poster covers the first frame, which is the fade-in, black.
  const still = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const playerProps = {
    walkthrough: shown,
    durationInFrames: total,
    autoPlay: !voiced && !still,
    initiallyMuted: !voiced,
    poster: voiced ? renderVoicedPoster : still ? renderSilentPoster : undefined,
    playbackRate: rate,
  };

  const many = chapters.length > 1;
  // The run's branch and base, unless the subtitle already names the branch.
  const branchLine =
    branch && !storyboard.subtitle?.includes(branch) ? `${branch}${meta?.base ? ` → ${meta.base}` : ''}` : null;
  // On a wide screen the chapter list stands left of the video; below it follows the subtitles.
  const column = many ? 'lg:col-start-2' : 'mx-auto w-full max-w-6xl';
  const endCard = Boolean(meta?.quick && ended);

  return (
    <Backdrop>
      {plan ? <Tabs tab={view} onChange={switchTab} /> : null}
      {view === 'plan' ? floatingNote : null}
      {view === 'plan' ? planView : null}
      <div className={view === 'video' ? 'flex flex-1 flex-col' : 'hidden'}>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-chalk/5 px-6 py-5">
          <div className="min-w-0">
            <h1
              className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:truncate"
              title={storyboard.title}
            >
              {storyboard.title}
            </h1>
            {/* The length follows the branch: the run's own line, or the subtitle where a storyboard writes it. */}
            {storyboard.subtitle ? (
              <p
                className="mt-1 text-sm text-chalk-muted [overflow-wrap:anywhere] sm:truncate"
                title={storyboard.subtitle}
              >
                {storyboard.subtitle}
                {branchLine ? null : <span className="font-mono text-xs"> · {formatTime(total)}</span>}
              </p>
            ) : null}
            {branchLine || !storyboard.subtitle ? (
              <p className="mt-1 font-mono text-xs text-chalk-muted [overflow-wrap:anywhere]">
                {branchLine ? `${branchLine} · ` : ''}
                {formatTime(total)}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-chalk-muted">
            {disconnectedNote}
            {updating ? <span aria-live="polite">Updating…</span> : null}
            {shown.voiceover?.failed ? <VoiceFailed /> : null}
          </div>
        </header>

        {problems.length ? (
          <div role="alert" className="mx-6 mt-4 rounded-lg border border-warn/30 bg-warn/10 px-4 py-2.5 text-sm">
            storyboard.json has errors, so this is the last good version.
            <ul className="mt-1 font-mono text-xs [overflow-wrap:anywhere]">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <main
          className={`grid flex-1 content-start gap-x-6 gap-y-4 p-6 ${many ? 'lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]' : ''}`}
        >
          {/* The video comes first in the page, so on a small screen it is on screen when the page opens and is the
              first thing Tab reaches. */}
          <div className={`flex min-w-0 flex-col gap-4 ${column}`}>
            <div className="relative overflow-hidden rounded-lg border border-chalk/10">
              <CanvasPlayer
                ref={playerRef}
                {...playerProps}
                help={<KeyHelp guide={Boolean(guide)} />}
                fullscreenOverlay={
                  <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center px-8">
                    <div className="w-full max-w-4xl rounded-lg bg-board/80">
                      <SubtitleHud segments={active.segments} frameInScene={frame - active.from} />
                    </div>
                  </div>
                }
              >
                {endCard ? <QuickEndCard className="hidden sm:flex" /> : null}
              </CanvasPlayer>
            </div>
            {/* A phone's video is too short to hold the end card, so it takes the subtitles' place. */}
            {endCard ? <QuickEndCard below className="sm:hidden" /> : null}
            <div className={endCard ? 'hidden sm:block' : ''}>
              <SubtitleHud segments={active.segments} frameInScene={frame - active.from} />
            </div>
          </div>

          {/* The list keeps beside the video and scrolls on its own, so picking a late chapter never scrolls the
              video off screen. */}
          {many ? (
            <nav
              aria-label="Chapters"
              className="lg:sticky lg:top-0 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-screen lg:self-start lg:overflow-y-auto"
            >
              <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-chalk-muted">Chapters</h2>
              <ol ref={chapterList} className="flex flex-col">
                {chapters.map((c) => {
                  const isActive = c.index === current;
                  const progress = isActive ? Math.min(1, (frame - c.from) / c.durationInFrames) : 0;
                  // The question the scene answers, unless the chapter is named for it.
                  const questions = sceneQuestions(c.scene);
                  const name = sceneChapter(c.scene);
                  const asked = guide ? questions.filter((q) => q.toLowerCase() !== name.toLowerCase()).join(', ') : '';
                  return (
                    <li key={c.index}>
                      <button
                        type="button"
                        onClick={() => seekChapter(c.index)}
                        aria-current={isActive ? 'true' : undefined}
                        title={[name, ...questions].join('\n')}
                        className={`relative flex h-10 w-full items-center gap-3 overflow-hidden rounded-sm px-3 text-left transition ${
                          isActive ? 'bg-accent/10' : 'hover:bg-chalk/5'
                        }`}
                      >
                        <span className="w-5 shrink-0 font-mono text-xs text-chalk-muted">{c.index + 1}</span>
                        <span
                          className={`min-w-0 flex-1 truncate text-sm ${isActive ? 'text-chalk' : 'text-chalk/80'}`}
                        >
                          {name}
                        </span>
                        {asked ? (
                          <span className="max-w-20 shrink-0 truncate text-[11px] text-chalk-muted">{asked}</span>
                        ) : null}
                        <span className="shrink-0 font-mono text-xs text-chalk-muted">{formatTime(c.from)}</span>
                        {isActive ? (
                          <span
                            className="absolute bottom-0 left-0 h-0.5 bg-accent"
                            style={{ width: `${progress * 100}%` }}
                          />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          ) : null}

          <div className={`flex min-w-0 flex-col gap-4 ${column}`}>
            {guide && guideOpen ? (
              <GuidePanel ref={guideRef} guide={guide} scene={current} onScene={seekChapter} onHide={toggleGuide} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {guide && !guideOpen ? (
                <button
                  ref={showGuideRef}
                  type="button"
                  onClick={toggleGuide}
                  aria-expanded={false}
                  className="min-h-7 rounded-sm border border-chalk/10 bg-chalk/5 px-3 text-xs text-chalk/80 hover:bg-chalk/10"
                >
                  Show the guide
                </button>
              ) : (
                <span />
              )}
              <PlaybackRate rate={rate} onChange={setRate} />
            </div>
            {reading && !(guide && guideOpen && readingFromBrief) ? (
              <ReadingPanel order={reading} onScene={seekChapter} />
            ) : null}
          </div>
        </main>
      </div>
    </Backdrop>
  );
};

const Backdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex min-h-screen flex-col">{children}</div>
);

// The tabs stand on the plan's column, so switching views never moves them.
const Tabs: React.FC<{ tab: Tab; onChange: (tab: Tab) => void }> = ({ tab, onChange }) => (
  <nav aria-label="View" className="border-b border-chalk/5 pt-3">
    <div className="mx-auto flex w-full max-w-[880px] gap-1 px-1 sm:px-3">
      {(['video', 'plan'] as const).map((t) => (
        <button
          type="button"
          key={t}
          onClick={() => onChange(t)}
          aria-current={t === tab ? 'page' : undefined}
          className={`-mb-px border-b-2 px-3 pb-2 text-sm transition ${t === tab ? 'border-accent text-chalk' : 'border-transparent text-chalk-muted hover:text-chalk'}`}
        >
          {t === 'video' ? 'Video' : 'Plan'}
        </button>
      ))}
    </div>
  </nav>
);

/** The plan page, or what stands in for it while plan.json is missing or has problems. */
const PlanView: React.FC<{
  plan: PlanData | null;
  token: string | null;
  hasVideo: boolean;
  title: string;
  branch?: string;
  explanation: boolean;
  active: boolean;
  preread: boolean;
}> = ({ plan, ...props }) => {
  if (!plan) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <div className="text-base">Claude is reading the change…</div>
        <div className="text-sm text-chalk-muted">The topics show up here as soon as Claude writes the plan.</div>
      </div>
    );
  }
  if (plan.status === 'invalid') {
    return (
      <div className="mx-auto mt-16 w-full max-w-[880px] px-4 sm:px-6">
        <div className="rounded-lg border border-warn/30 bg-warn/10 p-6">
          <div className="text-xs font-semibold uppercase tracking-widest text-warn">The plan has problems</div>
          <p className="mt-2 text-sm text-chalk/80">Claude is fixing plan.json. This page reloads when it does.</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 font-mono text-xs [overflow-wrap:anywhere]">
            {plan.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  return <PlanPage plan={plan.plan} built={plan.built} {...props} />;
};

const RATES = [0.75, 1, 1.25, 1.5];

const PlaybackRate: React.FC<{ rate: number; onChange: (rate: number) => void }> = ({ rate, onChange }) => (
  // biome-ignore lint/a11y/useSemanticElements: a row of rate buttons, not form fields, so a fieldset adds nothing
  <div role="group" aria-label="Playback speed" className="flex items-center gap-1 text-xs text-chalk-muted">
    <span className="mr-1">Speed</span>
    {RATES.map((r) => (
      <button
        type="button"
        key={r}
        onClick={() => onChange(r)}
        aria-pressed={r === rate}
        className={`min-h-7 rounded-sm px-2 font-mono ${r === rate ? 'bg-accent/20 text-accent' : 'hover:bg-chalk/5'}`}
      >
        {r}x
      </button>
    ))}
  </div>
);

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="rounded-sm border border-chalk/10 bg-chalk/5 px-1.5 py-0.5 font-mono text-[11px] text-chalk/80">
    {children}
  </kbd>
);

/** The keys the video page answers to, behind the control bar's `?`. */
const KeyHelp: React.FC<{ guide: boolean }> = ({ guide }) => (
  <ul className="flex flex-col gap-1.5">
    <li>
      <Kbd>Space</Kbd> play / pause
    </li>
    <li>
      <Kbd>←</Kbd> <Kbd>→</Kbd> or <Kbd>J</Kbd> <Kbd>K</Kbd> previous / next chapter
    </li>
    {guide ? (
      <li>
        <Kbd>G</Kbd> show / hide the guide
      </li>
    ) : null}
  </ul>
);

const PlayPoster: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex h-full w-full cursor-pointer items-center justify-center bg-board/40">
    <div className="flex items-center gap-3 rounded-full bg-accent px-5 py-3 text-base font-semibold text-board sm:px-7 sm:py-4 sm:text-lg">
      <Play size={24} fill="currentColor" />
      {label}
    </div>
  </div>
);
const renderVoicedPoster = () => <PlayPoster label="Play with voice-over" />;
const renderSilentPoster = () => <PlayPoster label="Play" />;

/** The words being said, one line at a time, the current one in the accent. */
const SubtitleHud: React.FC<{ segments: readonly SpokenSegment[]; frameInScene: number }> = ({
  segments,
  frameInScene,
}) => {
  const { index, text, word } = spokenAt(segments, frameInScene);
  // Before the first voice starts no word is being said, so none is marked.
  const current = frameInScene < (segments[index]?.voiceFrom ?? 0) ? -1 : word;
  // A page is as long as one line of the bar, so a narrow bar pages sooner rather than wrapping.
  const bar = useRef<HTMLDivElement>(null);
  const [chars, setChars] = useState(80);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      // About half the text's size a character: 15px text on a phone, 20px wider.
      const width = entry?.contentRect.width;
      if (width) setChars(Math.max(20, Math.min(80, Math.floor(width / (width < 600 ? 8 : 10.5)))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Pages of about one length, so a narration's end is not left as a word on its own.
  const even = Math.ceil(text.length / Math.max(1, Math.ceil(text.length / chars))) + 6;
  const { words, lines } = captionPage(text, current, Math.min(chars, even), 1);
  return (
    <div ref={bar} className="flex min-h-12 items-center justify-center px-3 text-center text-[15px] sm:text-xl">
      <div>
        {(lines[0] ?? []).map((wi) => (
          <span key={wi} className={wi === current ? 'text-accent' : wi < current ? 'text-chalk' : 'text-chalk-muted'}>
            {words[wi]}{' '}
          </span>
        ))}
      </div>
    </div>
  );
};
