import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelStemJob,
  cancelStemsInstall,
  clearStemCache,
  downloadStem,
  getStemsSetup,
  getStemsStatus,
  installStems,
  listStemCache,
  listStemJobs,
  prepareStemAudio,
  removeStemCache,
  startStems,
  uninstallStems,
  type StemCacheEntry,
  type StemJobView,
  type StemSetupStatus,
  type StemsStatus,
} from '../lib/api';
import type { SongSummary } from '../types';
import { useT } from '../i18n';
import type { MessageKey } from '../i18n/messages';
import { StemMixerAdapter } from '../player/stem-mixer';
import { stemLabel } from '../lib/stem-labels';
import { StemsSetup } from './StemsSetup';
import { useConfirm } from './ConfirmDialog';

interface StemsLibraryProps {
  onBack: () => void;
  songs?: SongSummary[];
  onOpenSong?: (id: string) => void;
}

const STATUS_KEYS: Record<StemJobView['status'], MessageKey> = {
  queued: 'stems.statusQueued',
  processing: 'stems.statusProcessing',
  done: 'stems.statusDone',
  cancelled: 'stems.statusCancelled',
  error: 'stems.statusError',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StemsLibraryHeader({
  setup,
  status,
  setupBusy,
  hasRunningJob,
  busy,
  onUninstall,
  onRefresh,
  onBack,
}: {
  setup: StemSetupStatus | null;
  status: StemsStatus | null;
  setupBusy: boolean;
  hasRunningJob: boolean;
  busy: boolean;
  onUninstall: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onBack: () => void;
}) {
  const t = useT();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line p-6 sm:p-8">
      <div>
        <p className="eyebrow">{t('stemsLibrary.eyebrow')}</p>
        <h1 className="display mt-2 text-3xl">{t('stemsLibrary.title')}</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-ink2">
          {t('stemsLibrary.description')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {setup?.installed && status?.available ? (
          <button
            type="button"
            className="btn btn-danger"
            disabled={setupBusy || hasRunningJob}
            title={hasRunningJob ? t('stemsSetup.uninstallRunning') : undefined}
            onClick={() => void onUninstall()}
          >
            {setupBusy ? t('stemsSetup.uninstalling') : t('stemsSetup.uninstall')}
          </button>
        ) : null}
        <button type="button" className="btn" onClick={() => void onRefresh()} disabled={busy}>
          {t('stemsLibrary.refresh')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          {t('song.back')}
        </button>
      </div>
    </header>
  );
}

function StemJobRow({
  job,
  busy,
  downloading,
  songIdFor,
  onCancelJob,
  onDownloadJob,
  onOpenSong,
}: {
  job: StemJobView;
  busy: boolean;
  downloading: string | null;
  songIdFor: (videoId: string) => string | undefined;
  onCancelJob: (job: StemJobView) => Promise<void>;
  onDownloadJob: (job: StemJobView) => Promise<void>;
  onOpenSong?: (id: string) => void;
}) {
  const t = useT();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{job.title ?? job.videoId}</p>
        <p className="mt-0.5 font-mono text-[0.58rem] uppercase tracking-[0.08em] text-ink3">
          {t(STATUS_KEYS[job.status])} · {job.videoId}
        </p>
      </div>
      {job.status === 'queued' || job.status === 'processing' ? (
        <button
          type="button"
          className="btn min-h-0 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={() => void onCancelJob(job)}
        >
          {t('stemsLibrary.cancel')}
        </button>
      ) : job.status === 'done' && job.stems.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {songIdFor(job.videoId) ? (
            <button
              type="button"
              className="btn min-h-0 px-3 py-1.5 text-xs"
              onClick={() => {
                const id = songIdFor(job.videoId);
                if (id) onOpenSong?.(id);
              }}
            >
              {t('stemsLibrary.openSong')}
            </button>
          ) : null}
          <button
            type="button"
            className="btn min-h-0 px-3 py-1.5 text-xs"
            disabled={Boolean(downloading)}
            onClick={() => void onDownloadJob(job)}
          >
            {downloading === job.id
              ? t('stemsLibrary.downloading')
              : t('stemsLibrary.download')}
          </button>
        </div>
      ) : null}
    </li>
  );
}

function StemsJobsSection({
  jobs,
  busy,
  downloading,
  songIdFor,
  onCancelJob,
  onDownloadJob,
  onOpenSong,
}: {
  jobs: StemJobView[];
  busy: boolean;
  downloading: string | null;
  songIdFor: (videoId: string) => string | undefined;
  onCancelJob: (job: StemJobView) => Promise<void>;
  onDownloadJob: (job: StemJobView) => Promise<void>;
  onOpenSong?: (id: string) => void;
}) {
  const t = useT();
  return (
    <div className="p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">{t('stemsLibrary.jobs')}</h2>
        <span className="badge">{jobs.length}</span>
      </div>
      {jobs.length === 0 ? (
        <p className="mt-3 text-sm text-ink3">{t('stemsLibrary.emptyJobs')}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {jobs.map((job) => (
            <StemJobRow
              key={job.id}
              job={job}
              busy={busy}
              downloading={downloading}
              songIdFor={songIdFor}
              onCancelJob={onCancelJob}
              onDownloadJob={onDownloadJob}
              onOpenSong={onOpenSong}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function StemCacheEntryRow({
  entry,
  busy,
  downloading,
  loadingPlayback,
  playing,
  songIdFor,
  onRemoveEntry,
  onPlayEntry,
  onDownloadEntry,
  onOpenSong,
}: {
  entry: StemCacheEntry;
  busy: boolean;
  downloading: string | null;
  loadingPlayback: string | null;
  playing: { key: string; mode: 'mix' | string } | null;
  songIdFor: (videoId: string) => string | undefined;
  onRemoveEntry: (entry: StemCacheEntry) => Promise<void>;
  onPlayEntry: (entry: StemCacheEntry, mode: 'mix' | string) => Promise<void>;
  onDownloadEntry: (entry: StemCacheEntry) => Promise<void>;
  onOpenSong?: (id: string) => void;
}) {
  const t = useT();
  return (
    <li className="rounded-lg border border-line bg-panel-2/40 px-3 py-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">
            {entry.title ?? entry.videoId}
          </p>
          <p className="mt-0.5 font-mono text-[0.58rem] uppercase tracking-[0.08em] text-ink3">
            {entry.videoId} · {entry.plugin} · {formatBytes(entry.bytes)}
            {entry.midi.length > 0 ? ' · MIDI' : ''}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-danger min-h-0 px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={() => void onRemoveEntry(entry)}
        >
          {t('stemsLibrary.remove')}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className="tool-chip"
          aria-label={t('stemsLibrary.playMix')}
          aria-pressed={playing?.key === entry.key && playing.mode === 'mix'}
          disabled={Boolean(loadingPlayback)}
          onClick={() => void onPlayEntry(entry, 'mix')}
        >
          {loadingPlayback === `${entry.key}:mix`
            ? t('stemsLibrary.loading')
            : `▶ ${t('stemsLibrary.playMix')}`}
        </button>
        {entry.stems.map((stem) => {
          const label = stemLabel(stem, t);
          return (
            <button
              key={stem}
              type="button"
              className="tool-chip"
              aria-label={t('stemsLibrary.playStem', { stem: label })}
              aria-pressed={playing?.key === entry.key && playing.mode === stem}
              disabled={Boolean(loadingPlayback)}
              onClick={() => void onPlayEntry(entry, stem)}
            >
              {`▶ ${label}`}
            </button>
          );
        })}
        {songIdFor(entry.videoId) ? (
          <button
            type="button"
            className="btn min-h-0 px-2.5 py-1 text-[0.65rem]"
            onClick={() => {
              const id = songIdFor(entry.videoId);
              if (id) onOpenSong?.(id);
            }}
          >
            {t('stemsLibrary.openSong')}
          </button>
        ) : null}
        <button
          type="button"
          className="btn min-h-0 px-2.5 py-1 text-[0.65rem]"
          disabled={Boolean(downloading)}
          onClick={() => void onDownloadEntry(entry)}
        >
          {downloading === entry.key
            ? t('stemsLibrary.downloading')
            : t('stemsLibrary.download')}
        </button>
      </div>
    </li>
  );
}

function StemsCacheSection({
  entries,
  busy,
  downloading,
  loadingPlayback,
  playing,
  songIdFor,
  onClear,
  onRemoveEntry,
  onPlayEntry,
  onDownloadEntry,
  onOpenSong,
}: {
  entries: StemCacheEntry[];
  busy: boolean;
  downloading: string | null;
  loadingPlayback: string | null;
  playing: { key: string; mode: 'mix' | string } | null;
  songIdFor: (videoId: string) => string | undefined;
  onClear: () => Promise<void>;
  onRemoveEntry: (entry: StemCacheEntry) => Promise<void>;
  onPlayEntry: (entry: StemCacheEntry, mode: 'mix' | string) => Promise<void>;
  onDownloadEntry: (entry: StemCacheEntry) => Promise<void>;
  onOpenSong?: (id: string) => void;
}) {
  const t = useT();
  return (
    <div className="p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">{t('stemsLibrary.cache')}</h2>
          <p className="mt-1 text-xs text-ink3">
            {t('stemsLibrary.cacheSize', {
              count: entries.length,
              size: formatBytes(entries.reduce((sum, entry) => sum + entry.bytes, 0)),
            })}
          </p>
          <p className="mt-1 text-xs text-ink3">{t('stemsLibrary.playHint')}</p>
        </div>
        <button
          type="button"
          className="btn btn-danger min-h-0 px-3 py-1.5 text-xs"
          disabled={busy || entries.length === 0}
          onClick={() => void onClear()}
        >
          {t('stemsLibrary.clear')}
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-ink3">{t('stemsLibrary.emptyCache')}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {entries.map((entry) => (
            <StemCacheEntryRow
              key={entry.key}
              entry={entry}
              busy={busy}
              downloading={downloading}
              loadingPlayback={loadingPlayback}
              playing={playing}
              songIdFor={songIdFor}
              onRemoveEntry={onRemoveEntry}
              onPlayEntry={onPlayEntry}
              onDownloadEntry={onDownloadEntry}
              onOpenSong={onOpenSong}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function StemsLibraryBody({
  problem,
  showSetup,
  setup,
  status,
  setupBusy,
  jobs,
  entries,
  busy,
  downloading,
  playing,
  loadingPlayback,
  songIdFor,
  onInstall,
  onCancelInstall,
  onRefreshSetup,
  onUninstall,
  onCancelJob,
  onDownloadJob,
  onRemoveEntry,
  onClear,
  onPlayEntry,
  onDownloadEntry,
  onOpenSong,
}: {
  problem: string | null;
  showSetup: boolean;
  setup: StemSetupStatus | null;
  status: StemsStatus | null;
  setupBusy: boolean;
  jobs: StemJobView[];
  entries: StemCacheEntry[];
  busy: boolean;
  downloading: string | null;
  playing: { key: string; mode: 'mix' | string } | null;
  loadingPlayback: string | null;
  songIdFor: (videoId: string) => string | undefined;
  onInstall: () => Promise<void>;
  onCancelInstall: () => Promise<void>;
  onRefreshSetup: () => Promise<void>;
  onUninstall: () => Promise<void>;
  onCancelJob: (job: StemJobView) => Promise<void>;
  onDownloadJob: (job: StemJobView) => Promise<void>;
  onRemoveEntry: (entry: StemCacheEntry) => Promise<void>;
  onClear: () => Promise<void>;
  onPlayEntry: (entry: StemCacheEntry, mode: 'mix' | string) => Promise<void>;
  onDownloadEntry: (entry: StemCacheEntry) => Promise<void>;
  onOpenSong?: (id: string) => void;
}) {
  const t = useT();
  if (problem) {
    return (
      <p className="p-6 text-sm text-danger sm:p-8" role="alert">
        {problem}
      </p>
    );
  }
  if (showSetup && setup) {
    return (
      <div className="p-6 sm:p-8">
        <StemsSetup
          setup={setup}
          busy={setupBusy}
          available={Boolean(status?.available)}
          onInstall={() => void onInstall()}
          onCancel={() => void onCancelInstall()}
          onRefresh={() => void onRefreshSetup()}
          onUninstall={() => void onUninstall()}
        />
      </div>
    );
  }
  if (status && !status.available) {
    return <p className="p-6 text-sm text-ink2 sm:p-8">{t('stemsLibrary.unavailable')}</p>;
  }
  return (
    <div className="divide-y divide-line">
      <StemsJobsSection
        jobs={jobs}
        busy={busy}
        downloading={downloading}
        songIdFor={songIdFor}
        onCancelJob={onCancelJob}
        onDownloadJob={onDownloadJob}
        onOpenSong={onOpenSong}
      />
      <StemsCacheSection
        entries={entries}
        busy={busy}
        downloading={downloading}
        loadingPlayback={loadingPlayback}
        playing={playing}
        songIdFor={songIdFor}
        onClear={onClear}
        onRemoveEntry={onRemoveEntry}
        onPlayEntry={onPlayEntry}
        onDownloadEntry={onDownloadEntry}
        onOpenSong={onOpenSong}
      />
    </div>
  );
}

/**
 * Local management page for separated stems: running jobs, the persistent
 * cache and its cleanup. It is only reachable from the header when the plugin
 * is available, and it never talks to a cloud instance.
 */
export function StemsLibrary({ onBack, songs, onOpenSong }: StemsLibraryProps) {
  const t = useT();
  const confirm = useConfirm();
  const [status, setStatus] = useState<StemsStatus | null>(null);
  const [jobs, setJobs] = useState<StemJobView[]>([]);
  const [entries, setEntries] = useState<StemCacheEntry[]>([]);
  const [setup, setSetup] = useState<StemSetupStatus | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [playing, setPlaying] = useState<{ key: string; mode: 'mix' | string } | null>(null);
  const [loadingPlayback, setLoadingPlayback] = useState<string | null>(null);
  const mixRef = useRef<StemMixerAdapter | null>(null);
  const singleRef = useRef<HTMLAudioElement | null>(null);
  const urlsRef = useRef<string[]>([]);

  const stopAudio = useCallback(() => {
    mixRef.current?.destroy();
    mixRef.current = null;
    const single = singleRef.current;
    if (single) {
      single.pause();
      single.removeAttribute('src');
      single.load();
      singleRef.current = null;
    }
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
  }, []);

  const songIdFor = (videoId: string): string | undefined =>
    songs?.find((song) => song.source.type === 'youtube' && song.source.videoId === videoId)?.id;

  const saveStems = async (jobId: string, stems: string[], title?: string) => {
    const base =
      (title ?? 'chordifree').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') ||
      'chordifree';
    for (const stem of stems) {
      await downloadStem(jobId, stem, `${base}-${stem}.wav`);
      // Give the browser a moment between automatic downloads.
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  };

  const downloadEntry = async (entry: StemCacheEntry) => {
    if (downloading) return;
    setDownloading(entry.key);
    setProblem(null);
    try {
      const job = await startStems(entry.videoId, entry.title);
      await saveStems(job.id, job.stems, entry.title ?? entry.videoId);
    } catch {
      setProblem(t('stemsLibrary.downloadFailed'));
    } finally {
      setDownloading(null);
    }
  };

  const downloadJob = async (job: StemJobView) => {
    if (downloading || job.stems.length === 0) return;
    setDownloading(job.id);
    setProblem(null);
    try {
      await saveStems(job.id, job.stems, job.title ?? job.videoId);
    } catch {
      setProblem(t('stemsLibrary.downloadFailed'));
    } finally {
      setDownloading(null);
    }
  };

  const hasRunningJob = jobs.some((job) => job.status === 'queued' || job.status === 'processing');
  const installing = setup?.job?.status === 'running';
  const showSetup = Boolean(setup?.supported && (!status?.available || installing));

  const stopPlayback = useCallback(() => {
    stopAudio();
    setPlaying(null);
  }, [stopAudio]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const load = useCallback(async () => {
    try {
      const [nextStatus, nextJobs, nextEntries, nextSetup] = await Promise.all([
        getStemsStatus().catch(() => ({ available: false }) as StemsStatus),
        listStemJobs().catch(() => []),
        listStemCache().catch(() => []),
        getStemsSetup().catch(() => null),
      ]);
      setStatus(nextStatus);
      setJobs(nextJobs);
      setEntries(nextEntries);
      setSetup(nextSetup);
      setProblem(null);
    } catch {
      setProblem(t('stemsLibrary.error'));
    }
  }, [t]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [load]);

  // While an installation is running, poll faster so the progress bar and the
  // console follow pip instead of jumping every four seconds.
  useEffect(() => {
    if (setup?.job?.status !== 'running') return;
    const timer = window.setInterval(() => void load(), 1000);
    return () => window.clearInterval(timer);
  }, [load, setup?.job?.status]);

  const cancel = async (job: StemJobView) => {
    setBusy(true);
    try {
      await cancelStemJob(job.id);
      await load();
    } catch {
      setProblem(t('stemsLibrary.error'));
    } finally {
      setBusy(false);
    }
  };

  const installPlugin = async () => {
    setSetupBusy(true);
    setProblem(null);
    try {
      const job = await installStems();
      setSetup((current) => (current ? { ...current, job } : current));
      await load();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : t('stemsLibrary.error'));
    } finally {
      setSetupBusy(false);
    }
  };

  const cancelInstall = async () => {
    try {
      await cancelStemsInstall();
      await load();
    } catch {
      setProblem(t('stemsLibrary.error'));
    }
  };

  const uninstallPlugin = async () => {
    const accepted = await confirm({
      title: t('stemsSetup.uninstall'),
      description: t('stemsSetup.uninstallConfirm'),
      confirmLabel: t('stemsSetup.uninstall'),
      tone: 'danger',
    });
    if (!accepted) return;
    setSetupBusy(true);
    try {
      await uninstallStems();
      await load();
    } catch {
      setProblem(t('stemsLibrary.error'));
    } finally {
      setSetupBusy(false);
    }
  };

  const remove = async (entry: StemCacheEntry) => {
    if (playing?.key === entry.key) stopPlayback();
    setBusy(true);
    try {
      await removeStemCache(entry.videoId);
      await load();
    } catch {
      setProblem(t('stemsLibrary.error'));
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    const accepted = await confirm({
      title: t('stemsLibrary.clear'),
      description: t('stemsLibrary.clearConfirm'),
      confirmLabel: t('stemsLibrary.clear'),
      tone: 'danger',
    });
    if (!accepted) return;
    stopPlayback();
    setBusy(true);
    try {
      await clearStemCache();
      await load();
    } catch {
      setProblem(t('stemsLibrary.error'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Plays a cached separation without leaving the management page: either the
   * synchronized mix of every stem or a single stem. Only one playback runs at
   * a time, and the blob URLs are revoked when it stops.
   */
  const playEntry = async (entry: StemCacheEntry, mode: 'mix' | string) => {
    if (loadingPlayback) return;
    if (playing?.key === entry.key && playing.mode === mode) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const token = `${entry.key}:${mode}`;
    setLoadingPlayback(token);
    try {
      const job = await startStems(entry.videoId, entry.title);
      const sources = await Promise.all(
        job.stems.map(async (stem) => ({
          name: stem,
          url: await prepareStemAudio(job.id, stem),
        })),
      );
      urlsRef.current = sources.map((source) => source.url);
      if (mode === 'mix') {
        const adapter = new StemMixerAdapter(sources);
        mixRef.current = adapter;
        adapter.onStateChange((isPlaying) => {
          if (!isPlaying && mixRef.current === adapter) setPlaying(null);
        });
        adapter.play();
      } else {
        const source = sources.find((candidate) => candidate.name === mode);
        if (!source) throw new Error('The stem is not in the cache');
        const audio = new Audio(source.url);
        audio.preservesPitch = true;
        audio.addEventListener('ended', () => setPlaying(null), { once: true });
        singleRef.current = audio;
        void audio.play().catch(() => setPlaying(null));
      }
      setPlaying({ key: entry.key, mode });
    } catch {
      stopPlayback();
      setProblem(t('stemsLibrary.error'));
    } finally {
      setLoadingPlayback(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel shadow-lg">
      <StemsLibraryHeader
        setup={setup}
        status={status}
        setupBusy={setupBusy}
        hasRunningJob={hasRunningJob}
        busy={busy}
        onUninstall={uninstallPlugin}
        onRefresh={load}
        onBack={onBack}
      />

      <StemsLibraryBody
        problem={problem}
        showSetup={showSetup}
        setup={setup}
        status={status}
        setupBusy={setupBusy}
        jobs={jobs}
        entries={entries}
        busy={busy}
        downloading={downloading}
        playing={playing}
        loadingPlayback={loadingPlayback}
        songIdFor={songIdFor}
        onInstall={installPlugin}
        onCancelInstall={cancelInstall}
        onRefreshSetup={load}
        onUninstall={uninstallPlugin}
        onCancelJob={cancel}
        onDownloadJob={downloadJob}
        onRemoveEntry={remove}
        onClear={clear}
        onPlayEntry={playEntry}
        onDownloadEntry={downloadEntry}
        onOpenSong={onOpenSong}
      />
    </section>
  );
}
