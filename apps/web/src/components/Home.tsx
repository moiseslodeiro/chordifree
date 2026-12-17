import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppNotice, Preferences, Song, YoutubeSearchResult } from '../types';
import { songFromResult } from '../types';
import {
  ApiClientError,
  createUploadAnalysis,
  createYoutubeAnalysis,
  pollAnalysis,
  searchYoutube,
  sha256File,
} from '../lib/api';
import { isDesktopApp } from '../lib/platform';
import { useAnalysisRunner } from '../lib/useAnalysis';
import { createDemoSong, DEMO_AUDIO_URL } from '../demo';
import { useT, type MessageKey } from '../i18n';
import { localizeApiError } from '../i18n/errors';
import { isYoutubeRadio, videoIdFromUrl } from '../lib/youtube';
import { AnalysisCache } from '../storage/library';
import type { StorageLike } from '../storage/keys';
import { ErrorBanner, NoticeBanner } from './ErrorBanner';
import { ProgressPanel } from './ProgressPanel';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'webm', 'mp4'];

interface HomeProps {
  storage: StorageLike;
  preferences: Preferences;
  analyzerVersion: string;
  analyzerStatus: 'ok' | 'down' | 'unknown';
  extractorStatus?: 'ok' | 'down' | 'unknown';
  extractorVersion?: string;
  notice: AppNotice | null;
  onDismissNotice: () => void;
  onAnalyzed: (song: Song, audioUrl: string | null) => void;
  /** Saves a song from the batch queue without leaving the home screen. */
  onQueueAnalyzed?: (song: Song) => void;
  youtubeMode?: 'direct' | 'extractor' | 'hosted';
}

interface Problem {
  code: string;
  message: string;
}

type QueueStatus = 'pending' | 'running' | 'done' | 'error';

interface QueueItem {
  id: string;
  url: string;
  status: QueueStatus;
  error?: string;
}

const QUEUE_STATUS_LABEL: Record<QueueStatus, MessageKey> = {
  pending: 'home.queuePending',
  running: 'home.queueRunning',
  done: 'home.queueDone',
  error: 'home.queueError',
};

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toLowerCase() : '';
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function Home({
  storage,
  preferences,
  analyzerVersion,
  analyzerStatus,
  extractorStatus = 'unknown',
  extractorVersion,
  notice,
  onDismissNotice,
  onAnalyzed,
  onQueueAnalyzed,
  youtubeMode = 'direct',
}: HomeProps) {
  const t = useT();
  const desktop = isDesktopApp();
  const cache = useMemo(() => new AnalysisCache(storage), [storage]);
  const runner = useAnalysisRunner();
  const [mode, setMode] = useState<'youtube' | 'upload'>(desktop ? 'upload' : 'youtube');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YoutubeSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [batchInput, setBatchInput] = useState('');
  const [batchProblem, setBatchProblem] = useState<'invalid' | 'empty' | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [queueRunning, setQueueRunning] = useState(false);
  const queueRef = useRef<QueueItem[]>([]);
  const queueProcessing = useRef(false);
  const queueAbortRef = useRef<AbortController | null>(null);
  const retryRef = useRef<(() => void) | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      searchAbortRef.current?.abort();
      queueAbortRef.current?.abort();
    },
    [],
  );

  const applyQueue = (updater: (items: QueueItem[]) => QueueItem[]) => {
    const next = updater(queueRef.current);
    queueRef.current = next;
    setQueue(next);
  };

  const processQueue = async () => {
    if (queueProcessing.current) return;
    queueProcessing.current = true;
    setQueueRunning(true);
    const controller = new AbortController();
    queueAbortRef.current = controller;
    try {
      for (;;) {
        if (controller.signal.aborted) break;
        const next = queueRef.current.find((item) => item.status === 'pending');
        if (!next) break;
        const itemId = next.id;
        applyQueue((items) =>
          items.map((item) =>
            item.id === itemId ? { ...item, status: 'running', error: undefined } : item,
          ),
        );
        try {
          const videoId = videoIdFromUrl(next.url);
          if (!videoId) {
            applyQueue((items) =>
              items.map((item) =>
                item.id === itemId
                  ? { ...item, status: 'error', error: t('home.invalidYoutube') }
                  : item,
              ),
            );
            continue;
          }
          const cacheKey = `yt:${videoId}`;
          const cached = cache.get(cacheKey, analyzerVersion);
          let result = cached;
          if (!result) {
            const created = await createYoutubeAnalysis(next.url, controller.signal);
            result = await pollAnalysis(created.id, { signal: controller.signal });
            cache.set(cacheKey, analyzerVersion, result);
          }
          onQueueAnalyzed?.(songFromResult(result, preferences));
          applyQueue((items) =>
            items.map((item) => (item.id === itemId ? { ...item, status: 'done' } : item)),
          );
        } catch (error) {
          if (
            controller.signal.aborted ||
            (error instanceof DOMException && error.name === 'AbortError')
          ) {
            applyQueue((items) =>
              items.map((item) => (item.id === itemId ? { ...item, status: 'pending' } : item)),
            );
            break;
          }
          const message =
            error instanceof ApiClientError
              ? localizeApiError(error.code, error.message)
              : error instanceof Error
                ? error.message
                : t('error.unexpected');
          applyQueue((items) =>
            items.map((item) =>
              item.id === itemId ? { ...item, status: 'error', error: message } : item,
            ),
          );
        }
      }
    } finally {
      queueProcessing.current = false;
      setQueueRunning(false);
      if (queueAbortRef.current === controller) queueAbortRef.current = null;
    }
  };

  const addToQueue = () => {
    setBatchProblem(null);
    const lines = batchInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setBatchProblem('empty');
      return;
    }
    const known = new Set(
      queueRef.current
        .filter((item) => item.status === 'pending' || item.status === 'running')
        .map((item) => videoIdFromUrl(item.url))
        .filter((value): value is string => Boolean(value)),
    );
    const additions: QueueItem[] = [];
    let invalid = false;
    for (const line of lines) {
      const videoId = videoIdFromUrl(line);
      if (!videoId) {
        invalid = true;
        continue;
      }
      if (known.has(videoId)) continue;
      known.add(videoId);
      additions.push({ id: crypto.randomUUID(), url: line, status: 'pending' });
    }
    if (invalid) setBatchProblem('invalid');
    if (additions.length === 0) {
      if (!invalid) setBatchProblem('empty');
      return;
    }
    queueRef.current = [...queueRef.current, ...additions];
    setQueue(queueRef.current);
    setBatchInput('');
    void processQueue();
  };

  const retryQueueItem = (id: string) => {
    applyQueue((items) =>
      items.map((item) =>
        item.id === id ? { ...item, status: 'pending', error: undefined } : item,
      ),
    );
    void processQueue();
  };

  const removeQueueItem = (id: string) => {
    applyQueue((items) => items.filter((item) => item.id !== id));
  };

  const cancelQueue = () => {
    queueAbortRef.current?.abort();
  };

  const busy = runner.state.phase === 'starting' || runner.state.phase === 'polling';
  const radioHint = mode === 'youtube' && isYoutubeRadio(url);
  const runnerError = runner.state.error;

  const guideSteps = desktop
    ? [
        ['01', t('home.desktopStep1Title'), t('home.desktopStep1Body')],
        ['02', t('home.desktopStep2Title'), t('home.desktopStep2Body')],
        ['03', t('home.desktopStep3Title'), t('home.desktopStep3Body')],
      ]
    : [
        ['01', t('home.step1Title'), t('home.step1Body')],
        ['02', t('home.step2Title'), t('home.step2Body')],
        ['03', t('home.step3Title'), t('home.step3Body')],
      ];
  const showLegalNote = !desktop || mode === 'youtube';

  const submitYoutube = async (input = url) => {
    setProblem(null);
    retryRef.current = () => void submitYoutube(input);
    const videoId = videoIdFromUrl(input);
    if (!videoId) {
      setProblem({
        code: 'INVALID_URL',
        message: t('home.invalidYoutube'),
      });
      return;
    }

    const cacheKey = `yt:${videoId}`;
    const cached = cache.get(cacheKey, analyzerVersion);
    if (cached) {
      onAnalyzed(songFromResult(cached, preferences), null);
      return;
    }

    const result = await runner.run((signal) => createYoutubeAnalysis(input, signal));
    if (!result) return;
    cache.set(cacheKey, analyzerVersion, result);
    onAnalyzed(songFromResult(result, preferences), null);
  };

  const runSearch = async () => {
    const trimmed = query.trim();
    setProblem(null);
    if (!trimmed) {
      setProblem({ code: 'INVALID_REQUEST', message: t('home.searchRequired') });
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setResults(null);
    try {
      const found = await searchYoutube(trimmed, controller.signal);
      if (!controller.signal.aborted) setResults(found);
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem({
        code: error instanceof ApiClientError ? error.code : 'SEARCH_FAILED',
        message: error instanceof Error ? error.message : t('home.searchFailed'),
      });
    } finally {
      if (searchAbortRef.current === controller) setSearching(false);
    }
  };

  const loadSearchResult = async (result: YoutubeSearchResult) => {
    const input = `https://www.youtube.com/watch?v=${result.videoId}`;
    setUrl(input);
    setAnalyzingId(result.videoId);
    // Collapse the matches so the progress panel is visible while analyzing.
    setResults(null);
    try {
      await submitYoutube(input);
    } finally {
      setAnalyzingId(null);
    }
  };

  const submitUpload = async () => {
    setProblem(null);
    retryRef.current = () => void submitUpload();
    if (!file) {
      setProblem({ code: 'INVALID_AUDIO', message: t('home.selectFile') });
      return;
    }
    if (!ALLOWED_EXTENSIONS.includes(extensionOf(file.name))) {
      setProblem({
        code: 'INVALID_AUDIO',
        message: t('home.invalidFormat'),
      });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setProblem({
        code: 'FILE_TOO_LARGE',
        message: t('home.fileTooLarge'),
      });
      return;
    }

    const digest = await sha256File(file);
    const cacheKey = `upload:${file.name}:${digest}`;
    const cached = cache.get(cacheKey, analyzerVersion);
    if (cached) {
      const audioUrl = URL.createObjectURL(file);
      onAnalyzed(songFromResult(cached, preferences), audioUrl);
      return;
    }

    const result = await runner.run((signal) => createUploadAnalysis(file, signal));
    if (!result) return;
    cache.set(cacheKey, analyzerVersion, result);
    const audioUrl = URL.createObjectURL(file);
    onAnalyzed(songFromResult(result, preferences), audioUrl);
  };

  const submit = () => {
    if (mode === 'youtube') void submitYoutube();
    else void submitUpload();
  };

  return (
    <div className="space-y-6">
      {notice ? (
        <NoticeBanner message={notice.message} tone={notice.tone} onDismiss={onDismissNotice} />
      ) : null}

      <section className="grid overflow-hidden rounded-2xl border border-line bg-panel shadow-lg lg:grid-cols-[minmax(0,1.15fr)_minmax(17rem,0.55fr)]">
        <div className="p-6 sm:p-8 lg:p-10 lg:pr-12">
          <p className="eyebrow">{t('home.eyebrow')}</p>
          <h1 className="display mt-3 text-4xl sm:text-5xl">{t('home.title')}</h1>
          <p className="mt-4 max-w-[47ch] text-sm leading-relaxed text-ink2 sm:text-base">
            {t(desktop ? 'home.subtitleDesktop' : 'home.subtitle')}
          </p>

          <div hidden={busy}>
            <div className="mt-8 flex flex-wrap border-b border-line" role="tablist">
              {(desktop ? (['upload', 'youtube'] as const) : (['youtube', 'upload'] as const)).map(
                (value, index, list) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={mode === value}
                    className={`tab -mb-px pb-2 ${index < list.length - 1 ? 'mr-6' : ''}`}
                    onClick={() => setMode(value)}
                  >
                    {value === 'upload' ? t('home.uploadTab') : t('home.youtubeTab')}
                  </button>
                ),
              )}
            </div>

            <form
              className="mt-7 space-y-7"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              {mode === 'youtube' ? (
                <div className="space-y-6">
                  {youtubeMode === 'hosted' ? (
                    <p className="note note-warning text-xs leading-relaxed">
                      {t('home.youtubeHostedHint')}
                    </p>
                  ) : null}
                  <div className="space-y-2">
                    <label htmlFor="youtube-search" className="eyebrow block">
                      {t('home.searchLabel')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="youtube-search"
                        type="search"
                        className="field min-w-0"
                        placeholder={t('home.searchPlaceholder')}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            void runSearch();
                          }
                        }}
                        disabled={busy}
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        className="btn shrink-0"
                        onClick={() => void runSearch()}
                        disabled={busy || searching}
                      >
                        {searching ? t('home.searching') : t('home.searchAction')}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-ink3">{t('home.searchHelp')}</p>
                  </div>

                  <div aria-live="polite">
                    {results !== null ? (
                      results.length === 0 ? (
                        <p className="text-xs text-ink3">{t('home.searchEmpty')}</p>
                      ) : (
                        <ul className="space-y-2">
                          {results.map((item) => {
                            const analyzing = analyzingId === item.videoId;
                            const analyzed = item.analyzed === true;
                            const meta = [
                              item.uploader,
                              typeof item.duration === 'number'
                                ? formatDuration(item.duration)
                                : null,
                            ]
                              .filter((value): value is string => Boolean(value))
                              .join(' · ');
                            return (
                              <li
                                key={item.videoId}
                                className={`grid grid-cols-[auto_1fr] items-center gap-3 rounded-lg border p-2 sm:flex ${
                                  analyzing
                                    ? 'border-accent/50 bg-accent/5'
                                    : 'border-line bg-panel-2/60'
                                }`}
                              >
                                <img
                                  src={item.thumbnail}
                                  alt=""
                                  width={128}
                                  height={72}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="h-14 w-24 shrink-0 rounded-md bg-panel object-cover sm:h-[4.5rem] sm:w-32"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p
                                      className="truncate text-sm font-semibold leading-snug text-ink"
                                      title={item.title}
                                    >
                                      {item.title}
                                    </p>
                                    {analyzed ? (
                                      <span className="badge shrink-0 border-positive/60 text-positive">
                                        ✓ {t('home.analyzed')}
                                      </span>
                                    ) : null}
                                  </div>
                                  {meta ? (
                                    <p className="mt-0.5 truncate text-xs text-ink3">{meta}</p>
                                  ) : null}
                                </div>
                                <button
                                  type="button"
                                  className={`col-span-2 w-full justify-center sm:col-span-1 sm:w-auto ${
                                    analyzed ? 'btn' : 'btn btn-primary'
                                  }`}
                                  onClick={() => void loadSearchResult(item)}
                                  disabled={busy}
                                  aria-busy={analyzing || undefined}
                                  aria-label={
                                    analyzing
                                      ? t('home.analyzingVideo', { title: item.title })
                                      : analyzed
                                        ? t('home.openVideo', { title: item.title })
                                        : t('home.analyzeVideo', { title: item.title })
                                  }
                                >
                                  {analyzing ? (
                                    <>
                                      <span
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                                      />
                                      {t('home.analyzing')}
                                    </>
                                  ) : analyzed ? (
                                    t('home.openResult')
                                  ) : (
                                    t('home.analyzeResult')
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )
                    ) : null}
                  </div>

                  <div className="space-y-2 border-t border-line pt-5">
                    <p className="eyebrow">{t('home.orPasteLink')}</p>
                    <label htmlFor="youtube-url" className="block">
                      {t('home.youtubeLabel')}
                    </label>
                    <input
                      id="youtube-url"
                      type="url"
                      inputMode="url"
                      className="field"
                      placeholder="https://www.youtube.com/watch?v=…"
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                      disabled={busy}
                      autoComplete="off"
                    />
                    <p className="text-xs leading-relaxed text-ink3">{t('home.youtubeHelp')}</p>
                    {radioHint ? (
                      <p className="text-xs leading-relaxed text-warning">{t('home.radioHint')}</p>
                    ) : null}
                  </div>

                  <details className="border-t border-line pt-5">
                    <summary className="cursor-pointer font-mono text-[0.7rem] uppercase tracking-[0.12em] text-ink3">
                      {t('home.queueTitle')}
                    </summary>
                    <div className="mt-3 space-y-3">
                      <p className="text-xs leading-relaxed text-ink3">{t('home.queueHint')}</p>
                      <label htmlFor="youtube-batch" className="sr-only">
                        {t('home.queueLabel')}
                      </label>
                      <textarea
                        id="youtube-batch"
                        className="field min-h-[5.5rem] font-mono text-xs"
                        placeholder={t('home.queuePlaceholder')}
                        value={batchInput}
                        onChange={(event) => {
                          setBatchInput(event.target.value);
                          setBatchProblem(null);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="btn min-h-0 px-3 py-1.5 text-xs"
                          onClick={addToQueue}
                        >
                          {t('home.queueAdd')}
                        </button>
                        {queueRunning ? (
                          <button
                            type="button"
                            className="btn btn-ghost min-h-0 px-3 py-1.5 text-xs"
                            onClick={cancelQueue}
                          >
                            {t('progress.cancel')}
                          </button>
                        ) : null}
                        {!queueRunning && queue.some((item) => item.status === 'pending') ? (
                          <button
                            type="button"
                            className="btn min-h-0 px-3 py-1.5 text-xs"
                            onClick={() => void processQueue()}
                          >
                            {t('home.queueResume')}
                          </button>
                        ) : null}
                      </div>
                      {batchProblem ? (
                        <p className="text-xs text-warning" role="alert">
                          {t(
                            batchProblem === 'invalid'
                              ? 'home.queueInvalid'
                              : 'home.queueNoNew',
                          )}
                        </p>
                      ) : null}
                      {queue.length > 0 ? (
                        <ul className="space-y-1.5" aria-label={t('home.queueAria')} aria-live="polite">
                          {queue.map((item) => (
                            <li
                              key={item.id}
                              data-testid={`queue-item-${item.id}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p
                                  className="truncate font-mono text-[0.66rem] text-ink2"
                                  title={item.url}
                                >
                                  {item.url}
                                </p>
                                {item.error ? (
                                  <p className="mt-0.5 text-xs text-warning">{item.error}</p>
                                ) : null}
                              </div>
                              <span
                                className={`badge shrink-0 ${
                                  item.status === 'done'
                                    ? 'border-positive/60 text-positive'
                                    : item.status === 'error'
                                      ? 'border-warning/60 text-warning'
                                      : ''
                                }`}
                              >
                                {t(QUEUE_STATUS_LABEL[item.status])}
                              </span>
                              {item.status === 'error' ? (
                                <button
                                  type="button"
                                  className="tool-chip"
                                  onClick={() => retryQueueItem(item.id)}
                                >
                                  {t('home.queueRetry')}
                                </button>
                              ) : null}
                              {item.status !== 'running' ? (
                                <button
                                  type="button"
                                  className="tool-chip"
                                  aria-label={t('home.queueRemove', { url: item.url })}
                                  onClick={() => removeQueueItem(item.id)}
                                >
                                  {t('home.queueRemoveLabel')}
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </details>
                </div>
              ) : (
                <div className="space-y-2">
                  <label htmlFor="audio-file" className="eyebrow block">
                    {t('home.uploadLabel')}
                  </label>
                  <input
                    id="audio-file"
                    type="file"
                    className="field file:mr-4 file:border file:border-line-strong file:bg-panel-2 file:px-3 file:py-1.5 file:font-mono file:text-[0.7rem] file:uppercase file:tracking-[0.12em] file:text-ink2"
                    accept=".mp3,.wav,.m4a,.ogg,.flac,.webm,.mp4,audio/*"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                    disabled={busy}
                  />
                  <p className="text-xs leading-relaxed text-ink3">{t('home.uploadHelp')}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? t('home.analyzing') : t('home.detect')}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onAnalyzed(createDemoSong(preferences), DEMO_AUDIO_URL)}
                >
                  {t('home.demo')}
                </button>
              </div>
            </form>
          </div>

          <div className="mt-7 space-y-4 empty:mt-0">
            <ProgressPanel state={runner.state} onCancel={runner.cancel} />

            {problem ? (
              <ErrorBanner
                code={problem.code}
                message={problem.message}
                onDismiss={() => setProblem(null)}
              />
            ) : null}

            {runnerError ? (
              <ErrorBanner
                code={runnerError.code}
                message={runnerError.message}
                onRetry={() => retryRef.current?.()}
                onDismiss={runner.reset}
              />
            ) : null}
          </div>
        </div>

        <aside
          className="flex flex-col gap-8 border-t border-line bg-panel-2/50 p-6 sm:p-8 lg:border-l lg:border-t-0 lg:p-10"
          data-testid="home-sidebar"
        >
          {desktop ? (
            <div>
              <p className="eyebrow">{t('home.desktopLocalTitle')}</p>
              <p className="mt-3 flex items-center gap-2 font-display text-xl font-bold leading-none text-ink">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-positive" />
                {t('home.desktopLocalStatus')}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink3">{t('home.desktopLocalBody')}</p>
            </div>
          ) : (
            <div>
              <p className="eyebrow">{t('home.analyzerStatus')}</p>
              <p className="mt-3 flex items-center gap-2 font-display text-xl font-bold leading-none text-ink">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    analyzerStatus === 'ok'
                      ? 'bg-positive'
                      : analyzerStatus === 'down'
                        ? 'bg-accent'
                        : 'bg-ink3'
                  }`}
                />
                {analyzerStatus === 'ok'
                  ? t('home.available')
                  : analyzerStatus === 'down'
                    ? t('home.unavailable')
                    : t('home.checking')}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer font-mono text-[0.62rem] uppercase tracking-[0.14em] text-ink3">
                  {t('home.analyzerDetails')}
                </summary>
                <p className="mt-1 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-ink3">
                  Essentia · {analyzerVersion}
                </p>
              </details>
              {analyzerStatus === 'down' ? (
                <a
                  className="mt-2 inline-block text-xs text-accent underline decoration-line-strong underline-offset-4"
                  href="https://github.com/moiseslodeiro/chordifree#quick-start-with-docker"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('home.analyzerHelp')}
                </a>
              ) : null}
              {youtubeMode === 'extractor' ? (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="eyebrow">{t('home.extractorStatus')}</p>
                  <p className="mt-3 flex items-center gap-2 font-display text-xl font-bold leading-none text-ink">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        extractorStatus === 'ok'
                          ? 'bg-positive'
                          : extractorStatus === 'down'
                            ? 'bg-accent'
                            : 'bg-ink3'
                      }`}
                    />
                    {extractorStatus === 'ok'
                      ? t('home.available')
                      : extractorStatus === 'down'
                        ? t('home.unavailable')
                        : t('home.checking')}
                  </p>
                  <p className="mt-2 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-ink3">
                    {t('home.extractorRemote', { version: extractorVersion ?? '—' })}
                  </p>
                </div>
              ) : null}
            </div>
          )}

          <div data-testid="home-how">
            <p className="eyebrow">{t('home.howItWorks')}</p>
            <ol className="mt-3 space-y-3">
              {guideSteps.map(([number, title, body]) => (
                <li key={number} className="flex gap-3">
                  <span className="mt-0.5 font-mono text-[0.62rem] tracking-[0.1em] text-accent">
                    {number}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-snug text-ink">{title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink3">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {showLegalNote ? (
            <div
              className="note note-info mt-auto text-xs leading-relaxed"
              data-testid="home-legal"
            >
              <strong className="font-semibold text-ink">{t('home.legalTitle')}</strong>{' '}
              {t('home.legalBody')}
            </div>
          ) : null}
        </aside>
      </section>
    </div>
  );
}
