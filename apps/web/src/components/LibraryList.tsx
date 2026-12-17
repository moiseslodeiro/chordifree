import { useMemo, useRef, useState } from 'react';
import { formatTime } from '@chordifree/chords';
import type { SongHistory, SongSummary } from '../types';
import { useLanguage, useT, type MessageKey } from '../i18n';
import { isDesktopApp } from '../lib/platform';
import { NoticeBanner } from './ErrorBanner';
import { useConfirm } from './ConfirmDialog';

type SourceFilter = 'all' | 'youtube' | 'upload' | 'sheet';

const SOURCE_FILTERS: { value: SourceFilter; label: MessageKey }[] = [
  { value: 'all', label: 'library.filterAll' },
  { value: 'youtube', label: 'library.filterYoutube' },
  { value: 'upload', label: 'library.filterUpload' },
  { value: 'sheet', label: 'library.filterSheet' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase();
}

interface LibraryNotice {
  message: string;
  tone: 'info' | 'warning' | 'success';
}

interface LibraryListProps {
  songs: SongSummary[];
  history?: Record<string, SongHistory>;
  notice?: LibraryNotice | null;
  onDismissNotice?: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  cache?: { entries: number; bytes: number };
  onClearCache?: () => void;
  audioCache?: { entries: number; bytes: number; ttlMinutes: number };
  onClearAudioCache?: () => void;
  cloud?: { status: 'idle' | 'syncing' | 'saved' | 'error'; onSync: () => void };
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
  onHome: () => void;
}

function formatDate(value: string, language: 'en' | 'es'): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(language === 'es' ? 'es-ES' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function LibraryHeader({
  cloud,
  desktop,
  songs,
  onExport,
  onImport,
  onBack,
  onHome,
}: {
  cloud: LibraryListProps['cloud'];
  desktop: boolean;
  songs: SongSummary[];
  onExport: () => void;
  onImport: (file: File) => void;
  onBack: () => void;
  onHome: () => void;
}) {
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <header className="flex flex-wrap items-end justify-between gap-5 border-b border-line p-6 sm:p-8">
      <div>
        <p className="eyebrow">{t('library.eyebrow')}</p>
        <h1 className="display mt-2 text-3xl sm:text-4xl">{t('library.title')}</h1>
        <p className="mt-2 text-sm text-ink2">
          {t(
            cloud
              ? 'library.cloudBacked'
              : desktop
                ? 'library.localOnlyDesktop'
                : 'library.localOnly',
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onExport}
          disabled={songs.length === 0}
        >
          {t('library.export')}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => fileInput.current?.click()}
        >
          {t('library.import')}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.cho,.pro,.crd,.txt,application/json,text/plain"
          className="sr-only"
          aria-label={t('library.importFile')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onImport(file);
          }}
        />
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          {t('library.back')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onHome}>
          {t('library.analyzeAnother')}
        </button>
      </div>
    </header>
  );
}

function LibrarySearchBar({
  query,
  source,
  hasFilters,
  filteredCount,
  totalCount,
  onQueryChange,
  onSourceChange,
  onClearFilters,
}: {
  query: string;
  source: SourceFilter;
  hasFilters: boolean;
  filteredCount: number;
  totalCount: number;
  onQueryChange: (value: string) => void;
  onSourceChange: (value: SourceFilter) => void;
  onClearFilters: () => void;
}) {
  const t = useT();
  return (
    <div className="border-b border-line px-6 py-4 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[13rem] flex-1">
          <label htmlFor="library-search" className="sr-only">
            {t('library.searchLabel')}
          </label>
          <input
            id="library-search"
            type="search"
            className="field"
            placeholder={t('library.searchPlaceholder')}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            autoComplete="off"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label={t('library.filterAria')}
        >
          {SOURCE_FILTERS.map((filter) => {
            const active = source === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                className={active ? 'tool-chip-active' : 'tool-chip'}
                aria-pressed={active}
                onClick={() => onSourceChange(filter.value)}
              >
                {t(filter.label)}
              </button>
            );
          })}
        </div>

        {hasFilters ? (
          <button type="button" className="btn btn-ghost" onClick={onClearFilters}>
            {t('library.clear')}
          </button>
        ) : null}
      </div>

      <p
        className="mt-3 font-mono text-[0.62rem] uppercase tracking-[0.1em] text-ink3"
        aria-live="polite"
      >
        {t('library.results', {
          count: filteredCount,
          total: totalCount,
          label: totalCount === 1 ? t('common.song') : t('common.songs'),
        })}
      </p>
    </div>
  );
}

function LibraryEmptyState({ onHome }: { onHome: () => void }) {
  const t = useT();
  return (
    <div className="p-10 text-center sm:p-16">
      <p className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        {t('library.emptyTitle')}
      </p>
      <p className="mx-auto mt-2 max-w-[40ch] text-sm text-ink2">{t('library.emptyBody')}</p>
      <button type="button" className="btn btn-primary mt-5" onClick={onHome}>
        {t('library.emptyAction')}
      </button>
    </div>
  );
}

function LibraryNoResults({ onClearFilters }: { onClearFilters: () => void }) {
  const t = useT();
  return (
    <div className="p-10 text-center sm:p-16">
      <p className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
        {t('library.noResultsTitle')}
      </p>
      <p className="mx-auto mt-2 max-w-[40ch] text-sm text-ink2">{t('library.noResults')}</p>
      <button type="button" className="btn mt-5" onClick={onClearFilters}>
        {t('library.clearFilters')}
      </button>
    </div>
  );
}

function LibrarySongRow({
  song,
  index,
  history,
  language,
  confirm,
  onOpen,
  onDelete,
}: {
  song: SongSummary;
  index: number;
  history: Record<string, SongHistory>;
  language: 'en' | 'es';
  confirm: ReturnType<typeof useConfirm>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const t = useT();
  const lastOpened = history[song.id];
  return (
    <li className="group grid gap-3 px-6 py-4 transition-colors hover:bg-panel-2/40 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-8">
      <button type="button" className="min-w-0 text-left" onClick={() => onOpen(song.id)}>
        <span className="flex items-baseline gap-3">
          <span className="font-mono text-[0.62rem] tracking-[0.1em] text-ink3">
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="truncate font-display text-lg font-bold leading-tight text-ink transition group-hover:text-accent sm:text-xl">
            {song.title}
          </span>
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-8 text-xs text-ink3">
          <span className="badge">
            {song.source.type === 'youtube'
              ? 'YouTube'
              : song.source.type === 'sheet'
                ? t('library.sheetSource')
                : t('library.uploadSource')}
          </span>
          <span className="font-mono tabular-nums">{formatTime(song.duration)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {lastOpened
              ? t('history.lastPracticed', {
                  date: formatDate(lastOpened.lastOpenedAt, language),
                })
              : t('history.never')}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-8 sm:pl-0">
        <button type="button" className="btn" onClick={() => onOpen(song.id)}>
          {t('common.open')}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            void confirm({
              title: t('common.delete'),
              description: t('library.deleteConfirm', { title: song.title }),
              confirmLabel: t('common.delete'),
              tone: 'danger',
            }).then((accepted) => {
              if (accepted) onDelete(song.id);
            });
          }}
        >
          {t('common.delete')}
        </button>
      </div>
    </li>
  );
}

function LibraryContent({
  songs,
  filtered,
  history,
  language,
  confirm,
  query,
  source,
  hasFilters,
  onQueryChange,
  onSourceChange,
  onClearFilters,
  onOpen,
  onDelete,
}: {
  songs: SongSummary[];
  filtered: SongSummary[];
  history: Record<string, SongHistory>;
  language: 'en' | 'es';
  confirm: ReturnType<typeof useConfirm>;
  query: string;
  source: SourceFilter;
  hasFilters: boolean;
  onQueryChange: (value: string) => void;
  onSourceChange: (value: SourceFilter) => void;
  onClearFilters: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <>
      <LibrarySearchBar
        query={query}
        source={source}
        hasFilters={hasFilters}
        filteredCount={filtered.length}
        totalCount={songs.length}
        onQueryChange={onQueryChange}
        onSourceChange={onSourceChange}
        onClearFilters={onClearFilters}
      />

      {filtered.length === 0 ? (
        <LibraryNoResults onClearFilters={onClearFilters} />
      ) : (
        <ol className="divide-y divide-line">
          {filtered.map((song, index) => (
            <LibrarySongRow
              key={song.id}
              song={song}
              index={index}
              history={history}
              language={language}
              confirm={confirm}
              onOpen={onOpen}
              onDelete={onDelete}
            />
          ))}
        </ol>
      )}
    </>
  );
}

function CloudSyncRow({ cloud }: { cloud: NonNullable<LibraryListProps['cloud']> }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4 sm:px-8">
      <span role="status">
        {cloud.status === 'syncing'
          ? t('cloud.syncing')
          : cloud.status === 'error'
            ? t('cloud.error')
            : t('cloud.saved')}
      </span>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={cloud.status === 'syncing'}
        onClick={cloud.onSync}
      >
        {t('cloud.syncNow')}
      </button>
    </div>
  );
}

function CacheStatsRow({
  cache,
  onClearCache,
}: {
  cache: LibraryListProps['cache'];
  onClearCache: (() => void) | undefined;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 sm:px-8">
      <span>
        {t('library.cacheStats', {
          count: cache?.entries ?? 0,
          size: formatBytes(cache?.bytes ?? 0),
        })}
      </span>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={!cache?.entries}
        onClick={onClearCache}
      >
        {t('library.clearCache')}
      </button>
    </div>
  );
}

function AudioCacheRow({
  audioCache,
  onClearAudioCache,
}: {
  audioCache: NonNullable<LibraryListProps['audioCache']>;
  onClearAudioCache: (() => void) | undefined;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4 sm:px-8">
      <span>
        {t(
          audioCache.entries === 1
            ? 'library.audioCacheStatsOne'
            : 'library.audioCacheStatsOther',
          {
            count: audioCache.entries,
            size: formatBytes(audioCache.bytes),
            retention:
              audioCache.ttlMinutes > 0
                ? t('library.audioCacheKeepMinutes', {
                    minutes: audioCache.ttlMinutes,
                  })
                : t('library.audioCacheKeepForever'),
          },
        )}
      </span>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={audioCache.entries === 0}
        onClick={onClearAudioCache}
      >
        {t('library.clearAudioCache')}
      </button>
    </div>
  );
}

function LibraryFooter({
  cloud,
  cache,
  onClearCache,
  audioCache,
  onClearAudioCache,
}: {
  cloud: LibraryListProps['cloud'];
  cache: LibraryListProps['cache'];
  onClearCache: (() => void) | undefined;
  audioCache: LibraryListProps['audioCache'];
  onClearAudioCache: (() => void) | undefined;
}) {
  return (
    <div className="border-t border-line text-xs text-ink3">
      {cloud ? <CloudSyncRow cloud={cloud} /> : null}
      <CacheStatsRow cache={cache} onClearCache={onClearCache} />
      {audioCache ? (
        <AudioCacheRow audioCache={audioCache} onClearAudioCache={onClearAudioCache} />
      ) : null}
    </div>
  );
}

export function LibraryList({
  songs,
  history = {},
  notice,
  onDismissNotice,
  onExport,
  onImport,
  cache,
  onClearCache,
  audioCache,
  onClearAudioCache,
  cloud,
  onOpen,
  onDelete,
  onBack,
  onHome,
}: LibraryListProps) {
  const t = useT();
  const language = useLanguage();
  const confirm = useConfirm();
  const desktop = isDesktopApp();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<SourceFilter>('all');

  const filtered = useMemo(() => {
    const needle = normalize(query.trim());
    return songs.filter((song) => {
      if (source !== 'all' && song.source.type !== source) return false;
      if (!needle) return true;
      return normalize(song.title).includes(needle);
    });
  }, [songs, query, source]);

  const hasFilters = query.trim().length > 0 || source !== 'all';
  const clearFilters = () => {
    setQuery('');
    setSource('all');
  };

  return (
    <section
      className="overflow-hidden rounded-2xl border border-line bg-panel shadow-lg"
      aria-label={t('library.title')}
    >
      <LibraryHeader
        cloud={cloud}
        desktop={desktop}
        songs={songs}
        onExport={onExport}
        onImport={onImport}
        onBack={onBack}
        onHome={onHome}
      />

      {notice ? (
        <NoticeBanner message={notice.message} tone={notice.tone} onDismiss={onDismissNotice} />
      ) : null}

      {songs.length === 0 ? (
        <LibraryEmptyState onHome={onHome} />
      ) : (
        <LibraryContent
          songs={songs}
          filtered={filtered}
          history={history}
          language={language}
          confirm={confirm}
          query={query}
          source={source}
          hasFilters={hasFilters}
          onQueryChange={setQuery}
          onSourceChange={setSource}
          onClearFilters={clearFilters}
          onOpen={onOpen}
          onDelete={onDelete}
        />
      )}

      <LibraryFooter
        cloud={cloud}
        cache={cache}
        onClearCache={onClearCache}
        audioCache={audioCache}
        onClearAudioCache={onClearAudioCache}
      />
    </section>
  );
}
