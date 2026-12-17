import { useEffect, useMemo, useState } from 'react';
import { formatChord, formatTime, type Accidental, type Notation } from '@chordifree/chords';
import { useT } from '../i18n';
import type { BarCell } from '../grid/barAlignment';
import type { PlaybackClock } from '../sync/clock';
import { usePlaybackTime } from '../sync/hooks';

interface BarGridProps {
  bars: BarCell[];
  notation: Notation;
  accidental: Accidental;
  clock: PlaybackClock | null;
  onSelectBar: (time: number) => void;
  loopA?: number | null;
  loopB?: number | null;
  markMode?: 'a' | 'b' | null;
  practiceHits?: Array<{ start: number; end: number }>;
}

function useCompactBars(): boolean {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return compact;
}

type LoopRole = 'a' | 'b' | 'ab' | 'range' | null;
type Translate = ReturnType<typeof useT>;

function loopRoleFor(barIndex: number, aBar: number, bBar: number): LoopRole {
  const isA = barIndex === aBar;
  const isB = barIndex === bBar;
  if (isA && isB) return 'ab';
  if (isA) return 'a';
  if (isB) return 'b';
  if (aBar >= 0 && bBar >= 0 && barIndex > aBar && barIndex < bBar) return 'range';
  return null;
}

function previewMode(
  markMode: 'a' | 'b' | null,
  previewBar: number | null,
  barIndex: number,
): 'a' | 'b' | null {
  if (markMode === null) return null;
  return previewBar === barIndex ? markMode : null;
}

function hasLoopRange(loopA: number | null, loopB: number | null): boolean {
  return loopA !== null && loopB !== null && loopB > loopA;
}

function loopBounds(
  bars: BarCell[],
  loopA: number | null,
  loopB: number | null,
): { aBar: number; bBar: number } {
  const aBar = loopA === null ? -1 : bars.findIndex((bar) => Math.abs(bar.start - loopA) < 0.08);
  let bBar = -1;
  if (loopB !== null) {
    for (const bar of bars) {
      if (bar.start < loopB - 0.05) bBar = bar.index;
    }
  }
  return { aBar, bBar };
}

function barAriaLabel(
  t: Translate,
  bar: BarCell,
  label: string,
  role: LoopRole,
  inLoop: boolean,
): string {
  const base = t('grid.barLabel', {
    bar: bar.index + 1,
    chord: label,
    time: formatTime(bar.start),
  });
  if (role === 'a') return base + t('grid.loopALabel');
  if (role === 'b') return base + t('grid.loopBLabel');
  if (inLoop) return base + t('grid.loopRangeLabel');
  return base;
}

interface BarCellButtonProps {
  bar: BarCell;
  notation: Notation;
  accidental: Accidental;
  aBar: number;
  bBar: number;
  hasLoop: boolean;
  markMode: 'a' | 'b' | null;
  previewBar: number | null;
  activeIndex: number;
  practiceHits: Array<{ start: number; end: number }>;
  onPreview: (barIndex: number) => void;
  onSelectBar: (time: number) => void;
}

function BarCellButton({
  bar,
  notation,
  accidental,
  aBar,
  bBar,
  hasLoop,
  markMode,
  previewBar,
  activeIndex,
  practiceHits,
  onPreview,
  onSelectBar,
}: BarCellButtonProps) {
  const t = useT();
  const label = bar.chord ? formatChord(bar.chord, notation, accidental) : '—';
  const role = loopRoleFor(bar.index, aBar, bBar);
  const inLoop = hasLoop && role !== null;
  const preview = previewMode(markMode, previewBar, bar.index);
  const active = bar.index === activeIndex;
  const practiceHit = practiceHits.some(
    (range) => bar.start < range.end && bar.end > range.start,
  );

  return (
    <button
      type="button"
      data-testid={`bar-cell-${bar.index}`}
      data-loop={role ?? undefined}
      data-mark-preview={preview ?? undefined}
      data-practice-hit={practiceHit ? 'true' : undefined}
      aria-current={active ? 'true' : undefined}
      aria-label={barAriaLabel(t, bar, label, role, inLoop)}
      className="bar-cell"
      onMouseEnter={() => {
        if (markMode !== null) onPreview(bar.index);
      }}
      onFocus={() => {
        if (markMode !== null) onPreview(bar.index);
      }}
      onClick={() => onSelectBar(bar.start)}
    >
      <span className="bar-cell-number">{`C${bar.index + 1}`}</span>
      <span className="bar-cell-chord">{bar.chord ? label : '—'}</span>
      <span className="bar-cell-time">{formatTime(bar.start)}</span>
    </button>
  );
}

export function BarGrid({
  bars,
  notation,
  accidental,
  clock,
  onSelectBar,
  loopA = null,
  loopB = null,
  markMode = null,
  practiceHits = [],
}: BarGridProps) {
  const t = useT();
  const compact = useCompactBars();
  const barsPerRow = compact ? 2 : 4;
  const activeTime = usePlaybackTime(clock);
  const [previewBar, setPreviewBar] = useState<number | null>(null);
  const rows = useMemo(() => {
    const result: BarCell[][] = [];
    for (let index = 0; index < bars.length; index += barsPerRow) {
      result.push(bars.slice(index, index + barsPerRow));
    }
    return result;
  }, [bars, barsPerRow]);

  const activeIndex =
    activeTime === null
      ? -1
      : bars.findIndex((bar) => activeTime >= bar.start && activeTime < bar.end);
  const hasLoop = hasLoopRange(loopA, loopB);
  const { aBar, bBar } = loopBounds(bars, loopA, loopB);

  useEffect(() => {
    if (markMode === null) setPreviewBar(null);
  }, [markMode]);

  if (bars.length === 0) {
    return <p className="note note-info mt-3 text-xs leading-relaxed">{t('grid.notEnoughBars')}</p>;
  }

  return (
    <div
      className="bar-grid mt-3"
      data-mark-mode={markMode ?? undefined}
      onMouseLeave={() => setPreviewBar(null)}
      aria-label={t('grid.barGridAria')}
    >
      {rows.map((row) => {
        const first = row[0]!;
        return (
          <div
            key={first.index}
            className="bar-row"
            style={{ gridTemplateColumns: `3.5rem repeat(${barsPerRow}, minmax(0, 1fr))` }}
          >
            <div className="bar-row-label">
              <span className="tabular-nums">{formatTime(first.start)}</span>
              <span>{`C${first.index + 1}`}</span>
            </div>
            {row.map((bar) => (
              <BarCellButton
                key={bar.index}
                bar={bar}
                notation={notation}
                accidental={accidental}
                aBar={aBar}
                bBar={bBar}
                hasLoop={hasLoop}
                markMode={markMode}
                previewBar={previewBar}
                activeIndex={activeIndex}
                practiceHits={practiceHits}
                onPreview={setPreviewBar}
                onSelectBar={onSelectBar}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
