import { useT } from '../i18n';
import type { StemJobView, StemsStatus } from '../lib/api';
import { stemLabel } from '../lib/stem-labels';

type Translate = ReturnType<typeof useT>;

interface StemsPanelProps {
  status: StemsStatus | null;
  job: StemJobView | null;
  busy: boolean;
  checking: boolean;
  error: string | null;
  midiBusy: boolean;
  mixActive: boolean;
  mixBusy: boolean;
  mixDownloading?: boolean;
  gains: Record<string, number>;
  muted: Record<string, boolean>;
  solo: string | null;
  canUninstall: boolean;
  uninstalling: boolean;
  onSeparate: () => void;
  onCancel: () => void;
  onToggleMix: (active: boolean) => void;
  onGainChange: (stem: string, value: number) => void;
  onMuteChange: (stem: string, muted: boolean) => void;
  onSoloChange: (stem: string | null) => void;
  onDownloadStem: (stem: string) => void;
  onDownloadMix?: () => void;
  onDownloadMidi: () => void;
  onRetry: () => void;
  onUninstall: () => void;
}

function percent(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100);
}

function isJobWorking(job: StemJobView | null, busy: boolean): boolean {
  return job?.status === 'queued' || job?.status === 'processing' || busy;
}

function failureMessage(error: string | null, job: StemJobView | null, t: Translate): string {
  return error ?? job?.error?.message ?? t('stems.cancelled');
}

function StemsPanelHeader({ status }: { status: StemsStatus }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <p className="eyebrow">{t('stems.eyebrow')}</p>
        <h2 className="mt-1 text-sm font-semibold text-ink">{t('stems.title')}</h2>
      </div>
      {status.name ? (
        <span className="badge">
          {status.name} {status.version}
        </span>
      ) : null}
    </div>
  );
}

function StemMixRow({
  stem,
  gain,
  muted,
  solo,
  onSoloChange,
  onMuteChange,
  onGainChange,
  onDownloadStem,
}: {
  stem: string;
  gain: number;
  muted: boolean;
  solo: string | null;
  onSoloChange: (stem: string | null) => void;
  onMuteChange: (stem: string, muted: boolean) => void;
  onGainChange: (stem: string, value: number) => void;
  onDownloadStem: (stem: string) => void;
}) {
  const t = useT();
  const value = percent(gain);
  const label = stemLabel(stem, t);
  const isMuted = muted;
  const isSolo = solo === stem;
  const dimmed = isMuted || (solo !== null && !isSolo);
  return (
    <li className={dimmed ? 'opacity-60' : undefined}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-medium ${isMuted ? 'text-ink3 line-through' : 'text-ink'}`}>
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={isSolo ? 'tool-chip-active' : 'tool-chip'}
            aria-pressed={isSolo}
            aria-label={t('stems.soloStem', { stem: label })}
            title={t('stems.soloTitle')}
            onClick={() => onSoloChange(isSolo ? null : stem)}
          >
            S
          </button>
          <button
            type="button"
            className={isMuted ? 'tool-chip-active' : 'tool-chip'}
            aria-pressed={isMuted}
            aria-label={t('stems.muteStem', { stem: label })}
            title={t('stems.muteTitle')}
            onClick={() => onMuteChange(stem, !isMuted)}
          >
            M
          </button>
          <span className="font-mono text-[0.62rem] tabular-nums text-ink3">{value}%</span>
          <button
            type="button"
            className="tool-chip"
            aria-label={t('stems.download', { stem: label })}
            onClick={() => onDownloadStem(stem)}
          >
            ↓
          </button>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        className="range mt-1 w-full"
        aria-label={t('stems.volume', { stem: stemLabel(stem, t) })}
        onChange={(event) => onGainChange(stem, Number(event.target.value) / 100)}
      />
    </li>
  );
}

function StemsPanelReady({
  job,
  mixActive,
  mixBusy,
  mixDownloading,
  gains,
  muted,
  solo,
  midiBusy,
  onToggleMix,
  onGainChange,
  onMuteChange,
  onSoloChange,
  onDownloadStem,
  onDownloadMix,
  onDownloadMidi,
}: {
  job: StemJobView;
  mixActive: boolean;
  mixBusy: boolean;
  mixDownloading: boolean;
  gains: Record<string, number>;
  muted: Record<string, boolean>;
  solo: string | null;
  midiBusy: boolean;
  onToggleMix: (active: boolean) => void;
  onGainChange: (stem: string, value: number) => void;
  onMuteChange: (stem: string, muted: boolean) => void;
  onSoloChange: (stem: string | null) => void;
  onDownloadStem: (stem: string) => void;
  onDownloadMix?: () => void;
  onDownloadMidi: () => void;
}) {
  const t = useT();
  const midiStems = job.midi ?? [];
  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('stems.mode')}>
        <button
          type="button"
          className="practice-toggle"
          aria-pressed={!mixActive}
          onClick={() => onToggleMix(false)}
        >
          {t('stems.original')}
        </button>
        <button
          type="button"
          className="practice-toggle"
          aria-pressed={mixActive}
          disabled={mixBusy}
          onClick={() => onToggleMix(true)}
        >
          {mixBusy ? t('stems.mixPreparing') : t('stems.mix')}
        </button>
      </div>

      {mixActive ? (
        <div className="space-y-2">
          <ul className="space-y-2">
            {job.stems.map((stem) => (
              <StemMixRow
                key={stem}
                stem={stem}
                gain={gains[stem] ?? 1}
                muted={muted[stem] === true}
                solo={solo}
                onSoloChange={onSoloChange}
                onMuteChange={onMuteChange}
                onGainChange={onGainChange}
                onDownloadStem={onDownloadStem}
              />
            ))}
          </ul>
          <p className="text-[0.65rem] leading-relaxed text-ink3">{t('stems.mixHint')}</p>
          {onDownloadMix ? (
            <button
              type="button"
              className="btn min-h-0 w-full justify-center px-3 py-1.5 text-xs"
              onClick={onDownloadMix}
              disabled={mixDownloading}
            >
              {mixDownloading ? t('stems.mixDownloading') : t('stems.downloadMix')}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[0.65rem] leading-relaxed text-ink3">{t('stems.chooseMix')}</p>
          <ul className="flex flex-wrap gap-1.5">
            {job.stems.map((stem) => (
              <li key={stem}>
                <button
                  type="button"
                  className="tool-chip"
                  aria-label={t('stems.download', { stem: stemLabel(stem, t) })}
                  onClick={() => onDownloadStem(stem)}
                >
                  {stemLabel(stem, t)} ↓
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {midiStems.length > 0 ? (
        <button
          type="button"
          className="btn min-h-0 w-full justify-center px-3 py-1.5 text-xs"
          onClick={onDownloadMidi}
          disabled={midiBusy}
          title={t('stems.midiHint', {
            stems: midiStems.map((stem) => stemLabel(stem, t)).join(', '),
          })}
        >
          {midiBusy ? t('stems.midiPreparing') : t('stems.midiFromStems')}
        </button>
      ) : null}
    </div>
  );
}

function StemsPanelBody({
  job,
  busy,
  checking,
  error,
  midiBusy,
  mixActive,
  mixBusy,
  mixDownloading,
  gains,
  muted,
  solo,
  onSeparate,
  onCancel,
  onToggleMix,
  onGainChange,
  onMuteChange,
  onSoloChange,
  onDownloadStem,
  onDownloadMix,
  onDownloadMidi,
  onRetry,
}: {
  job: StemJobView | null;
  busy: boolean;
  checking: boolean;
  error: string | null;
  midiBusy: boolean;
  mixActive: boolean;
  mixBusy: boolean;
  mixDownloading: boolean;
  gains: Record<string, number>;
  muted: Record<string, boolean>;
  solo: string | null;
  onSeparate: () => void;
  onCancel: () => void;
  onToggleMix: (active: boolean) => void;
  onGainChange: (stem: string, value: number) => void;
  onMuteChange: (stem: string, muted: boolean) => void;
  onSoloChange: (stem: string | null) => void;
  onDownloadStem: (stem: string) => void;
  onDownloadMix?: () => void;
  onDownloadMidi: () => void;
  onRetry: () => void;
}) {
  const t = useT();
  const ready = job?.status === 'done';
  const working = isJobWorking(job, busy);
  if (error || job?.status === 'error' || job?.status === 'cancelled') {
    return (
      <div className="mt-3 space-y-2">
        <p className="note note-warning text-xs leading-relaxed" role="alert">
          {t('stems.failed', {
            message: failureMessage(error, job, t),
          })}
        </p>
        <button type="button" className="btn min-h-0 px-3 py-1.5 text-xs" onClick={onRetry}>
          {t('common.retry')}
        </button>
      </div>
    );
  }
  if (working) {
    return (
      <div className="mt-3 space-y-2">
        <p className="flex items-center gap-2 text-xs text-ink2" role="status">
          <span
            aria-hidden="true"
            className="inline-block size-2 animate-pulse rounded-full bg-accent"
          />
          {t('stems.separating')}
        </p>
        <button type="button" className="btn min-h-0 px-3 py-1.5 text-xs" onClick={onCancel}>
          {t('stems.cancel')}
        </button>
      </div>
    );
  }
  if (checking) {
    return (
      <p className="mt-3 flex items-center gap-2 text-xs text-ink2" role="status">
        <span
          aria-hidden="true"
          className="inline-block size-2 animate-pulse rounded-full bg-accent"
        />
        {t('stems.checking')}
      </p>
    );
  }
  if (ready && job) {
    return (
      <StemsPanelReady
        job={job}
        mixActive={mixActive}
        mixBusy={mixBusy}
        mixDownloading={mixDownloading}
        gains={gains}
        muted={muted}
        solo={solo}
        midiBusy={midiBusy}
        onToggleMix={onToggleMix}
        onGainChange={onGainChange}
        onMuteChange={onMuteChange}
        onSoloChange={onSoloChange}
        onDownloadStem={onDownloadStem}
        onDownloadMix={onDownloadMix}
        onDownloadMidi={onDownloadMidi}
      />
    );
  }
  return (
    <button
      type="button"
      className="btn mt-3 min-h-0 px-3 py-1.5 text-xs"
      onClick={onSeparate}
      disabled={busy}
    >
      {t('stems.separate')}
    </button>
  );
}

function StemsPanelFooter({
  canUninstall,
  working,
  uninstalling,
  onUninstall,
}: {
  canUninstall: boolean;
  working: boolean;
  uninstalling: boolean;
  onUninstall: () => void;
}) {
  const t = useT();
  if (!(canUninstall && !working)) return null;
  return (
    <div className="mt-3 border-t border-line pt-2">
      <button
        type="button"
        className="tool-chip text-[0.65rem]"
        onClick={onUninstall}
        disabled={uninstalling}
      >
        {uninstalling ? t('stemsSetup.uninstalling') : t('stemsSetup.uninstall')}
      </button>
    </div>
  );
}

/**
 * Practice-panel card for the optional local stems plugin. When the stems are
 * ready it becomes a small mixer: every stem has its own volume and the player
 * switches between the original and the synchronized mix.
 */
export function StemsPanel({
  status,
  job,
  busy,
  checking,
  error,
  midiBusy,
  mixActive,
  mixBusy,
  mixDownloading = false,
  gains,
  muted,
  solo,
  canUninstall,
  uninstalling,
  onSeparate,
  onCancel,
  onToggleMix,
  onGainChange,
  onMuteChange,
  onSoloChange,
  onDownloadStem,
  onDownloadMix,
  onDownloadMidi,
  onRetry,
  onUninstall,
}: StemsPanelProps) {
  const t = useT();
  if (!status?.available) return null;

  const working = isJobWorking(job, busy);

  return (
    <section
      className="rounded-xl border border-line bg-panel p-3 shadow-sm"
      aria-label={t('stems.title')}
      data-testid="stems-panel"
    >
      <StemsPanelHeader status={status} />

      <p className="mt-2 text-xs text-ink3">{t('stems.description')}</p>

      <StemsPanelBody
        job={job}
        busy={busy}
        checking={checking}
        error={error}
        midiBusy={midiBusy}
        mixActive={mixActive}
        mixBusy={mixBusy}
        mixDownloading={mixDownloading}
        gains={gains}
        muted={muted}
        solo={solo}
        onSeparate={onSeparate}
        onCancel={onCancel}
        onToggleMix={onToggleMix}
        onGainChange={onGainChange}
        onMuteChange={onMuteChange}
        onSoloChange={onSoloChange}
        onDownloadStem={onDownloadStem}
        onDownloadMix={onDownloadMix}
        onDownloadMidi={onDownloadMidi}
        onRetry={onRetry}
      />

      <StemsPanelFooter
        canUninstall={canUninstall}
        working={working}
        uninstalling={uninstalling}
        onUninstall={onUninstall}
      />
    </section>
  );
}
