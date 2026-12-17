/**
 * Time range of the bar containing `time`. If beats are detected, the
 * endpoints are adjusted to the real bar; otherwise, a four-second
 * window is used so practice remains usable.
 */
export interface BarRange {
  start: number;
  end: number;
}

function fallbackBarRange(time: number, duration?: number): BarRange {
  const start = Math.max(0, Math.floor(time));
  const fallback = 4;
  const limit =
    duration !== undefined && Number.isFinite(duration) ? duration : start + fallback;
  const end = Math.min(start + fallback, limit);
  return { start, end: end > start ? end : start + fallback };
}

function lastBeatIndexAtOrBefore(beats: number[], time: number): number {
  let low = 0;
  let high = beats.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const beat = beats[mid];
    if (beat === undefined) break;
    if (beat <= time) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

function barEnd(
  beats: number[],
  bar: number,
  size: number,
  start: number,
  duration?: number,
): number {
  const next = beats[(bar + 1) * size];
  let end: number;
  if (next !== undefined) {
    end = next;
  } else {
    const interval = beats[1] !== undefined ? beats[1] - beats[0]! : 1;
    end = start + Math.max(interval, 0.1) * size;
    if (duration !== undefined && Number.isFinite(duration)) {
      end = Math.min(end, duration);
    }
  }
  if (!(end > start)) end = start + 1;
  return end;
}

export function barRangeAt(
  time: number,
  beats: number[],
  beatsPerBar = 4,
  duration?: number,
): BarRange {
  const size = Math.max(1, Math.floor(beatsPerBar) || 4);
  const safeTime = Number.isFinite(time) && time > 0 ? time : 0;

  if (beats.length === 0) return fallbackBarRange(safeTime, duration);

  const found = lastBeatIndexAtOrBefore(beats, safeTime);
  const bar = Math.max(0, Math.floor(found / size));
  const start = beats[bar * size] ?? beats[0] ?? safeTime;
  return { start, end: barEnd(beats, bar, size, start, duration) };
}

/** Index of the first beat equal to or after `time`, or -1 if none exists. */
export function firstBeatAtOrAfter(beats: number[], time: number): number {
  let low = 0;
  let high = beats.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (beats[mid]! < time) low = mid + 1;
    else high = mid;
  }
  return low < beats.length ? low : -1;
}
