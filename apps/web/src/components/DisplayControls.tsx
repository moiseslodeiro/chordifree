import { supportsCapo, type Instrument } from '../types';
import { IconCapo, IconGuitar, IconSliders, Tool } from './Toolbar';
import { useT } from '../i18n';

interface DisplayControlsProps {
  simplifyChords: boolean;
  reduceChords: boolean;
  reduceChordsMax: boolean;
  instrument: Instrument;
  capo: number;
  hideAdvanced?: boolean;
  onChange: (patch: {
    simplifyChords?: boolean;
    reduceChords?: boolean;
    reduceChordsMax?: boolean;
    instrument?: Instrument;
    capo?: number;
  }) => void;
}

const INSTRUMENTS: Array<{
  value: Instrument;
  label: 'instrument.guitar' | 'instrument.piano' | 'instrument.ukelele';
}> = [
  { value: 'guitar', label: 'instrument.guitar' },
  { value: 'piano', label: 'instrument.piano' },
  { value: 'ukelele', label: 'instrument.ukelele' },
];

type Translate = ReturnType<typeof useT>;

function reduceStateLabel(
  t: Translate,
  reduceChords: boolean,
  reduceChordsMax: boolean,
): string {
  if (!reduceChords) return t('display.off');
  return reduceChordsMax ? t('display.maximum') : t('display.on');
}

function displaySummary(
  t: Translate,
  simplifyChords: boolean,
  reduceChords: boolean,
  reduceChordsMax: boolean,
  instrumentLabel: string,
  capoAvailable: boolean,
  capo: number,
): string {
  const base = t('display.summary', {
    simplify: simplifyChords ? t('display.on') : t('display.off'),
    reduce: reduceStateLabel(t, reduceChords, reduceChordsMax),
    instrument: instrumentLabel,
  });
  if (!capoAvailable) return base;
  const capoLabel = capo === 0 ? t('display.noCapo') : t('display.fretLower', { fret: capo });
  return `${base} ${t('display.capoSummary', { value: capoLabel })}`;
}

export function DisplayControls({
  simplifyChords,
  reduceChords,
  reduceChordsMax,
  instrument,
  capo,
  hideAdvanced = false,
  onChange,
}: DisplayControlsProps) {
  const t = useT();
  const instrumentLabel = t(
    INSTRUMENTS.find((item) => item.value === instrument)?.label ?? 'instrument.guitar',
  );
  /** The capo only makes sense on string instruments. */
  const capoAvailable = supportsCapo(instrument);
  const summary = displaySummary(
    t,
    simplifyChords,
    reduceChords,
    reduceChordsMax,
    instrumentLabel,
    capoAvailable,
    capo,
  );

  return (
    <section className="contents" aria-label={t('display.aria')}>
      <Tool
        label={t('display.presentation')}
        icon={<IconSliders />}
        className="sm:min-w-[22rem]"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="tool-chip"
            aria-pressed={simplifyChords}
            aria-label={t('display.simplifyAria')}
            title={t('display.simplifyTitle')}
            onClick={() => onChange({ simplifyChords: !simplifyChords })}
          >
            {t('display.simplify')}
          </button>
          <span className="h-5 border-l border-line" aria-hidden="true" />
          <div
            className="flex flex-wrap items-center gap-0.5"
            role="group"
            aria-label={t('display.reduction')}
          >
            <button
              type="button"
              className="tool-chip"
              aria-pressed={!reduceChords}
              onClick={() => onChange({ reduceChords: false, reduceChordsMax: false })}
            >
              {t('display.reductionNone')}
            </button>
            <button
              type="button"
              className="tool-chip"
              aria-pressed={reduceChords && !reduceChordsMax}
              onClick={() => onChange({ reduceChords: true, reduceChordsMax: false })}
            >
              {t('display.reductionNormal')}
            </button>
            <button
              type="button"
              className="tool-chip"
              aria-pressed={reduceChords && reduceChordsMax}
              onClick={() => onChange({ reduceChords: true, reduceChordsMax: true })}
            >
              {t('display.reductionMax')}
            </button>
          </div>
        </div>
      </Tool>

      {hideAdvanced ? null : (
        <div className="tool">
          <span className="tool-head">
            <span className="tool-icon" aria-hidden="true">
              <IconGuitar />
            </span>
            <label htmlFor="instrument-select" className="tool-label">
              {t('display.instrument')}
            </label>
          </span>
          <div className="tool-value">
            <select
              id="instrument-select"
              className="tool-select"
              value={instrument}
              onChange={(event) => onChange({ instrument: event.target.value as Instrument })}
            >
              {INSTRUMENTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(item.label)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {hideAdvanced || !capoAvailable ? null : (
        <div className="tool">
          <span className="tool-head">
            <span className="tool-icon" aria-hidden="true">
              <IconCapo />
            </span>
            <label htmlFor="capo-select" className="tool-label">
              {t('display.capo')}
            </label>
          </span>
          <div className="tool-value">
            <select
              id="capo-select"
              className="tool-select"
              value={capo}
              onChange={(event) => onChange({ capo: Number(event.target.value) })}
            >
              {Array.from({ length: 8 }, (_, fret) => (
                <option key={fret} value={fret}>
                  {fret === 0 ? t('display.noCapo') : t('display.fret', { fret })}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {summary}
      </p>
    </section>
  );
}
