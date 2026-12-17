import { formatTime } from '@chordifree/chords';
import { useT } from '../i18n';
import type { ReactNode } from 'react';

export interface SongDetailsProps {
  keyLabel: string | null;
  relativeKeyLabel: string | null;
  capo: number;
  capoKeyLabel: string | null;
  showCapo?: boolean;
  bpm: number | null;
  beatsPerBar: number;
  duration: number;
  artist: string | null;
  chords: string[];
  showChords?: boolean;
  onChangeMeter?: (beatsPerBar: number) => void;
  /** Renders the content without the card chrome (inside SongInfoPanel). */
  bare?: boolean;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline">
      <dt className="shrink-0 font-mono text-[0.62rem] uppercase tracking-[0.12em] text-ink3">
        {label}
      </dt>
      <span className="leader" aria-hidden="true" />
      <dd className="min-w-0 text-right font-display text-base font-semibold leading-tight text-ink">
        {children}
      </dd>
    </div>
  );
}

type Translate = ReturnType<typeof useT>;

function capoValue(t: Translate, capo: number, capoKeyLabel: string | null): string {
  if (capo === 0) return t('display.noCapo');
  const fret = t('display.fret', { fret: capo });
  return capoKeyLabel ? `${fret} · ${capoKeyLabel}` : fret;
}

function orDash(value: string | number | null): string | number {
  return value ?? '—';
}

function MeterControl({
  beatsPerBar,
  onChangeMeter,
}: {
  beatsPerBar: number;
  onChangeMeter?: (beatsPerBar: number) => void;
}) {
  const t = useT();
  if (!onChangeMeter) return <>{`${beatsPerBar}/4`}</>;
  return (
    <select
      className="cursor-pointer border-0 bg-transparent p-0 text-right font-display text-base font-semibold text-ink underline decoration-line-strong underline-offset-4"
      value={beatsPerBar}
      onChange={(event) => onChangeMeter(Number(event.target.value))}
      aria-label={t('details.meter')}
    >
      {[...new Set([2, 3, 4, beatsPerBar])]
        .sort((a, b) => a - b)
        .map((value) => (
          <option key={value} value={value}>{`${value}/4`}</option>
        ))}
    </select>
  );
}

function ChordsSection({ chords, bare }: { chords: string[]; bare: boolean }) {
  const t = useT();
  return (
    <div className={bare ? 'border-t border-line pt-4' : 'border-t border-line px-4 py-4'}>
      <h3 className="eyebrow">{t('details.chords')}</h3>
      {chords.length > 0 ? (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label={t('details.chordsAria')}>
          {chords.map((chord) => (
            <li
              key={chord}
              className="border border-line px-2 py-0.5 font-display text-base font-semibold leading-snug text-ink"
            >
              {chord}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-ink3">{t('details.noChords')}</p>
      )}
    </div>
  );
}

export function SongDetails({
  keyLabel,
  relativeKeyLabel,
  capo,
  capoKeyLabel,
  showCapo = true,
  bpm,
  beatsPerBar,
  duration,
  artist,
  chords,
  showChords = true,
  onChangeMeter,
  bare = false,
}: SongDetailsProps) {
  const t = useT();
  return (
    <section
      className={
        bare ? undefined : 'overflow-hidden rounded-xl border border-line bg-panel shadow-sm'
      }
      aria-label={t('details.aria')}
    >
      {bare ? null : (
        <h2 className="border-b border-line px-4 py-3 font-mono text-[0.62rem] font-medium uppercase tracking-[0.16em] text-ink3">
          {t('details.title')}
        </h2>
      )}

      <dl className={bare ? 'space-y-2.5' : 'space-y-2.5 px-4 py-4'}>
        <Row label={t('details.key')}>{orDash(keyLabel)}</Row>
        <Row label={t('details.relative')}>{orDash(relativeKeyLabel)}</Row>
        {showCapo ? (
          <Row label={t('details.capo')}>{capoValue(t, capo, capoKeyLabel)}</Row>
        ) : null}
        <Row label={t('details.bpm')}>{orDash(bpm)}</Row>
        <Row label={t('details.meter')}>
          <MeterControl beatsPerBar={beatsPerBar} onChangeMeter={onChangeMeter} />
        </Row>
        <Row label={t('details.duration')}>{formatTime(duration)}</Row>
        <Row label={t('details.artist')}>{orDash(artist)}</Row>
      </dl>

      {showChords ? <ChordsSection chords={chords} bare={bare} /> : null}
    </section>
  );
}
