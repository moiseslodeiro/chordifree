import { useEffect, useState } from 'react';
import { formatTime } from '@chordifree/chords';
import type { PlayerAdapter } from '../player/types';
import { useT } from '../i18n';
import type { PlaybackClock } from '../sync/clock';

interface TransportProps {
  adapter: PlayerAdapter;
  clock: PlaybackClock;
  duration: number;
  loopA?: number | null;
  loopB?: number | null;
  loopEnabled?: boolean;
  onShowShortcuts?: () => void;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
    </svg>
  );
}

export function Transport({
  adapter,
  clock,
  duration,
  loopA = null,
  loopB = null,
  loopEnabled = false,
  onShowShortcuts,
}: TransportProps) {
  const t = useT();
  const [playing, setPlaying] = useState(adapter.isPlaying());
  const [time, setTime] = useState(adapter.getCurrentTime());
  const hasRange = loopA !== null && loopB !== null && loopB > loopA;

  useEffect(() => {
    setPlaying(adapter.isPlaying());
    setTime(adapter.getCurrentTime());
    return adapter.onStateChange(setPlaying);
  }, [adapter]);

  useEffect(() => {
    const timer = window.setInterval(() => setTime(adapter.getCurrentTime()), 200);
    return () => window.clearInterval(timer);
  }, [adapter]);

  /** With a marked range, Play starts at A if the cursor is outside. */
  useEffect(() => {
    if (!hasRange || loopEnabled) return;
    const timer = window.setInterval(() => {
      if (!adapter.isPlaying()) return;
      if (adapter.getCurrentTime() < loopB - 0.05) return;
      adapter.pause();
      adapter.seekTo(loopB);
      clock.tickOnce();
      setTime(loopB);
    }, 80);
    return () => window.clearInterval(timer);
  }, [adapter, clock, hasRange, loopA, loopB, loopEnabled]);

  const toggle = () => {
    if (adapter.isPlaying()) {
      adapter.pause();
      return;
    }
    if (hasRange) {
      const current = adapter.getCurrentTime();
      if (current < loopA - 0.05 || current >= loopB - 0.05) {
        adapter.seekTo(loopA);
        clock.tickOnce();
        setTime(loopA);
      }
    }
    adapter.play();
  };

  const seek = (value: number) => {
    adapter.seekTo(value);
    clock.tickOnce();
    setTime(value);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl border border-line bg-panel px-4 py-3 shadow-sm sm:gap-x-4">
      <button
        type="button"
        className="btn btn-primary order-last min-h-0 shrink-0 px-3 py-2 font-mono text-[0.7rem] uppercase tracking-[0.12em] sm:w-28 sm:px-4 lg:order-none"
        onClick={toggle}
        aria-label={playing ? t('transport.pause') : t('transport.play')}
      >
        <span className="sm:hidden" aria-hidden="true">
          {playing ? <PauseIcon /> : <PlayIcon />}
        </span>
        <span className="hidden sm:inline">
          {playing ? t('transport.pause') : t('transport.play')}
        </span>
      </button>
      <span
        className="w-10 text-right font-mono text-sm tabular-nums text-ink sm:w-12"
        aria-hidden="true"
      >
        {formatTime(time)}
      </span>
      <input
        type="range"
        min={0}
        max={Math.max(0, duration)}
        step={0.1}
        value={Math.min(time, duration)}
        onChange={(event) => seek(Number(event.target.value))}
        className="range min-w-[6rem] sm:min-w-[8rem]"
        aria-label={t('transport.position')}
        aria-valuetext={t('transport.positionValue', {
          current: formatTime(time),
          total: formatTime(duration),
        })}
      />
      <span className="w-10 font-mono text-xs tabular-nums text-ink3 sm:w-12" aria-hidden="true">
        {formatTime(duration)}
      </span>
      {onShowShortcuts ? (
        <button
          type="button"
          className="tool-chip ml-auto font-mono"
          aria-label={t('shortcuts.open')}
          title={t('shortcuts.open')}
          onClick={onShowShortcuts}
        >
          ?
        </button>
      ) : null}
    </div>
  );
}
