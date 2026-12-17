import { useEffect, useRef } from 'react';
import type { PlayerAdapter } from '../player/types';
import { barRangeAt } from '../practice/range';
import type { PlaybackClock } from '../sync/clock';

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);
const SEEK_SECONDS = 5;

export interface SongKeyboardLoopPatch {
  loopA?: number | null;
  loopB?: number | null;
  loopEnabled?: boolean;
}

export interface SongKeyboardOptions {
  beats?: number[];
  beatsPerBar?: number;
  loopA?: number | null;
  loopB?: number | null;
  loopEnabled?: boolean;
  metronome?: boolean;
  onLoopChange?: (patch: SongKeyboardLoopPatch) => void;
  onMetronomeChange?: (enabled: boolean) => void;
  onRepeatBar?: () => void;
  onShowShortcuts?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return EDITABLE_TAGS.has(target.tagName) || target.isContentEditable;
}

function validLoop(loopA: number | null | undefined, loopB: number | null | undefined): boolean {
  return loopA !== null && loopA !== undefined && loopB !== null && loopB !== undefined && loopB > loopA;
}

function togglePlayback(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  clock: PlaybackClock | null,
  options: SongKeyboardOptions,
): boolean {
  if (event.code !== 'Space') return false;
  event.preventDefault();
  if (adapter?.isPlaying()) {
    adapter.pause();
    return true;
  }
  if (!adapter) return true;
  const { loopA = null, loopB = null } = options;
  if (validLoop(loopA, loopB)) {
    const current = adapter.getCurrentTime();
    if (current < loopA! - 0.05 || current >= loopB! - 0.05) {
      adapter.seekTo(loopA!);
      clock?.tickOnce();
    }
  }
  adapter.play();
  return true;
}

function barTarget(
  current: number,
  direction: -1 | 1,
  duration: number,
  options: SongKeyboardOptions,
): number {
  const beats = options.beats ?? [];
  const beatsPerBar = options.beatsPerBar ?? 4;
  const range = barRangeAt(current, beats, beatsPerBar, duration);
  if (direction > 0) return range.end;
  return barRangeAt(Math.max(0, range.start - 0.01), beats, beatsPerBar, duration).start;
}

function seekWithKeys(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  clock: PlaybackClock | null,
  duration: number,
  options: SongKeyboardOptions,
): void {
  if (event.key === 'Home') {
    event.preventDefault();
    adapter?.seekTo(0);
    clock?.tickOnce();
    return;
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  const current = adapter?.getCurrentTime() ?? 0;
  const direction = event.key === 'ArrowLeft' ? -1 : 1;
  const target = event.shiftKey
    ? barTarget(current, direction, duration, options)
    : current + direction * SEEK_SECONDS;
  adapter?.seekTo(Math.max(0, Math.min(duration, target)));
  clock?.tickOnce();
}

function markLoopStart(range: { start: number }, options: SongKeyboardOptions): void {
  const loopB = options.loopB ?? null;
  options.onLoopChange?.({
    loopA: range.start,
    loopB: loopB !== null && loopB <= range.start ? null : loopB,
  });
}

function markLoopEnd(range: { end: number; start: number }, options: SongKeyboardOptions): void {
  const loopA = options.loopA ?? null;
  options.onLoopChange?.({
    loopB: range.end,
    loopA: loopA === null || loopA >= range.end ? range.start : loopA,
  });
}

function markLoopKey(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  duration: number,
  options: SongKeyboardOptions,
): boolean {
  if (event.key !== '[' && event.key !== ']') return false;
  if (!adapter || !options.onLoopChange) return false;
  event.preventDefault();
  const range = barRangeAt(
    adapter.getCurrentTime(),
    options.beats ?? [],
    options.beatsPerBar ?? 4,
    duration,
  );
  if (event.key === '[') markLoopStart(range, options);
  else markLoopEnd(range, options);
  return true;
}

function toggleLoopKey(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  clock: PlaybackClock | null,
  options: SongKeyboardOptions,
): boolean {
  if (event.key !== 'l' && event.key !== 'L') return false;
  if (!adapter || !options.onLoopChange) return false;
  event.preventDefault();
  if (options.loopEnabled) {
    options.onLoopChange({ loopEnabled: false });
    return true;
  }
  const { loopA = null, loopB = null } = options;
  if (!validLoop(loopA, loopB)) return true;
  const current = adapter.getCurrentTime();
  if (current < loopA! || current >= loopB!) {
    adapter.seekTo(loopA!);
    clock?.tickOnce();
  }
  options.onLoopChange({ loopEnabled: true });
  return true;
}

function togglePracticeKeys(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  duration: number,
  options: SongKeyboardOptions,
): boolean {
  if ((event.key === 'm' || event.key === 'M') && options.onMetronomeChange) {
    if (duration <= 0) return false;
    event.preventDefault();
    options.onMetronomeChange(!options.metronome);
    return true;
  }
  if ((event.key === 'r' || event.key === 'R') && options.onRepeatBar) {
    if (!adapter) return false;
    event.preventDefault();
    options.onRepeatBar();
    return true;
  }
  if (event.key === '?' && options.onShowShortcuts) {
    event.preventDefault();
    options.onShowShortcuts();
    return true;
  }
  return false;
}

function handlePracticeKeys(
  event: KeyboardEvent,
  adapter: PlayerAdapter | null,
  clock: PlaybackClock | null,
  duration: number,
  options: SongKeyboardOptions,
): void {
  if (markLoopKey(event, adapter, duration, options)) return;
  if (toggleLoopKey(event, adapter, clock, options)) return;
  togglePracticeKeys(event, adapter, duration, options);
}

/**
 * Global playback shortcuts: Space toggles play, arrows seek five seconds or a
 * bar with Shift, brackets mark the A-B loop on the current bar, L toggles the
 * loop, R repeats the current bar, M toggles the metronome, Home returns to
 * the start and ? opens the shortcut list. They are ignored while a form
 * control has focus and when Ctrl, Cmd or Alt is held.
 */
export function useSongKeyboard(
  adapter: PlayerAdapter | null,
  clock: PlaybackClock | null,
  duration: number,
  options: SongKeyboardOptions = {},
): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const current = optionsRef.current;
      if (togglePlayback(event, adapter, clock, current)) return;
      seekWithKeys(event, adapter, clock, duration, current);
      if (event.defaultPrevented) return;
      handlePracticeKeys(event, adapter, clock, duration, current);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adapter, clock, duration]);
}
