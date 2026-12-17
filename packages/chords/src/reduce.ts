import { chordEquals } from './segments';
import { simplifyChord } from './simplify';
import type { Chord, ChordSegment, PitchClass, Quality } from './types';

const FALLBACK_BEAT_SECONDS = 1.5;
const EPSILON = 1e-6;

/**
 * Reduction strength: `normal` absorbs passing chords and `max` leaves
 * at most one chord per bar, keeping the one that sounds the most in each.
 */
export type ReduceLevel = 'normal' | 'max';

/** Minimum window for max mode to avoid absurd bars. */
const MIN_BAR_SECONDS = 0.5;

/**
 * A chord that lasts at least this many beats is considered structural
 * even if it does not reappear in the song.
 */
const MIN_KEEP_BEATS = 1.5;

/**
 * A family (major, minor, diminished…) needs to sound for at least this many
 * beats over the song so that its brief appearances are not
 * discarded as passing chords.
 */
const MIN_ROOT_BEATS = 1.5;

/** Minimum share of the root that the chord family must cover. */
const MIN_FAMILY_SHARE = 0.5;

type QualityFamily = 'major' | 'minor' | 'dim' | 'aug' | 'power';

function qualityFamily(quality: Quality): QualityFamily {
  switch (quality) {
    case 'minor':
    case 'm6':
    case 'm7':
    case 'm9':
    case 'm11':
    case 'm13':
      return 'minor';
    case 'dim':
    case 'dim7':
    case 'm7b5':
      return 'dim';
    case 'aug':
      return 'aug';
    case 'power':
      return 'power';
    default:
      return 'major';
  }
}

interface HarmonyProfile {
  /** Total duration, in seconds, of each root. */
  rootTotals: Map<PitchClass, number>;
  /** Total duration of each quality family within each root. */
  familyTotals: Map<PitchClass, Map<QualityFamily, number>>;
}

function sanitizeBeats(beats: number[]): number[] {
  const values = beats.filter((beat) => Number.isFinite(beat) && beat >= 0).sort((a, b) => a - b);
  return values.filter((value, index) => index === 0 || value > values[index - 1]!);
}

/**
 * Duration of a beat: median of the detected intervals. Without usable
 * beats a conservative value of 1.5 s is used.
 */
export function beatDuration(beats: number[]): number {
  const times = sanitizeBeats(beats);
  if (times.length < 2) return FALLBACK_BEAT_SECONDS;

  const intervals: number[] = [];
  for (let index = 1; index < times.length; index += 1) {
    const interval = times[index]! - times[index - 1]!;
    if (interval > EPSILON) intervals.push(interval);
  }
  if (intervals.length === 0) return FALLBACK_BEAT_SECONDS;

  intervals.sort((a, b) => a - b);
  const middle = Math.floor(intervals.length / 2);
  const median =
    intervals.length % 2 === 0
      ? (intervals[middle - 1]! + intervals[middle]!) / 2
      : intervals[middle]!;
  return median > EPSILON ? median : FALLBACK_BEAT_SECONDS;
}

function mergeAdjacent(segments: ChordSegment[]): ChordSegment[] {
  const merged: ChordSegment[] = [];
  for (const segment of segments) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      segment.start <= previous.end + EPSILON &&
      chordEquals(previous.chord, segment.chord)
    ) {
      previous.end = Math.max(previous.end, segment.end);
      continue;
    }
    merged.push({ ...segment });
  }
  return merged;
}

function simplifiedCopy(segments: ChordSegment[]): ChordSegment[] {
  return segments
    .filter(
      (segment) =>
        Number.isFinite(segment.start) &&
        Number.isFinite(segment.end) &&
        segment.end - segment.start > EPSILON,
    )
    .map((segment) => ({
      ...segment,
      chord: segment.chord ? simplifyChord(segment.chord) : null,
    }))
    .sort((a, b) => a.start - b.start);
}

function duration(segment: ChordSegment): number {
  return segment.end - segment.start;
}

/**
 * Harmonic profile of the song: how much each root sounds and which quality
 * families dominate in it. It helps distinguish the chords that sustain
 * the harmony from those that only pass briefly through a foreign color.
 */
function buildProfile(segments: ChordSegment[]): HarmonyProfile {
  const rootTotals = new Map<PitchClass, number>();
  const familyTotals = new Map<PitchClass, Map<QualityFamily, number>>();

  for (const segment of segments) {
    const chord = segment.chord;
    if (!chord) continue;
    const size = duration(segment);
    rootTotals.set(chord.root, (rootTotals.get(chord.root) ?? 0) + size);

    const families = familyTotals.get(chord.root) ?? new Map<QualityFamily, number>();
    const family = qualityFamily(chord.quality);
    families.set(family, (families.get(family) ?? 0) + size);
    familyTotals.set(chord.root, families);
  }

  return { rootTotals, familyTotals };
}

function rootDuration(root: PitchClass, profile: HarmonyProfile): number {
  return profile.rootTotals.get(root) ?? 0;
}

function isHarmonicallySupported(chord: Chord, profile: HarmonyProfile, beat: number): boolean {
  const rootTotal = rootDuration(chord.root, profile);
  if (rootTotal < MIN_ROOT_BEATS * beat - EPSILON) return false;
  const familyTotal = profile.familyTotals.get(chord.root)?.get(qualityFamily(chord.quality)) ?? 0;
  return familyTotal / rootTotal >= MIN_FAMILY_SHARE - EPSILON;
}

/** A brief change between two longer chords, or the same chord on both sides. */
function isBetweenLongerChords(
  segment: ChordSegment,
  segments: ChordSegment[],
  index: number,
  beat: number,
): boolean {
  const previous = segments[index - 1];
  const next = segments[index + 1];
  if (!previous?.chord || !next?.chord) return false;
  const betweenLonger = duration(previous) > beat + EPSILON && duration(next) > beat + EPSILON;
  const sameBothSides =
    chordEquals(previous.chord, segment.chord) && chordEquals(next.chord, segment.chord);
  return betweenLonger || sameBothSides;
}

/**
 * A chord is structural if it lasts at least a beat and a half, if its
 * root and quality family are part of the recurring harmony of
 * the song, or if it is not surrounded by longer chords. Only the brief
 * changes between stable chords are considered passing; thus progressions with
 * changes on every beat are preserved.
 */
function isStructural(
  segment: ChordSegment,
  segments: ChordSegment[],
  index: number,
  profile: HarmonyProfile,
  beat: number,
): boolean {
  const chord = segment.chord;
  if (!chord) return false;
  const size = duration(segment);
  if (size >= MIN_KEEP_BEATS * beat - EPSILON) return true;
  if (isHarmonicallySupported(chord, profile, beat)) return true;
  if (size < 0.5 * beat - EPSILON) return false;
  if (size <= beat + EPSILON && isBetweenLongerChords(segment, segments, index, beat)) {
    return false;
  }
  return true;
}

type BarChordTotal = { chord: Chord; total: number; first: number };

function barIndexAt(time: number, anchor: number, window: number): number {
  const raw = (time - anchor) / window;
  const nearest = Math.round(raw);
  return Math.abs(raw - nearest) < 1e-6 ? nearest : Math.floor(raw);
}

function chordKey(chord: Chord): string {
  return `${chord.root}:${chord.quality}:${chord.bass ?? ''}`;
}

/** Dominant chord of each bar, by sounding overlap within the bar. */
function dominantByBar(
  segments: ChordSegment[],
  anchor: number,
  window: number,
): Map<number, Chord> {
  const totals = new Map<number, Map<string, BarChordTotal>>();
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]!;
    if (!segment.chord) continue;
    const firstKey = barIndexAt(segment.start, anchor, window);
    const lastKey = barIndexAt(Math.max(segment.start, segment.end - EPSILON), anchor, window);
    for (let key = firstKey; key <= lastKey; key += 1) {
      const barStart = anchor + key * window;
      const from = Math.max(segment.start, barStart);
      const to = Math.min(segment.end, barStart + window);
      if (to - from <= EPSILON) continue;
      const chords = totals.get(key) ?? new Map<string, BarChordTotal>();
      const id = chordKey(segment.chord);
      const existing = chords.get(id);
      if (existing) existing.total += to - from;
      else chords.set(id, { chord: segment.chord, total: to - from, first: index });
      totals.set(key, chords);
    }
  }
  const dominant = new Map<number, Chord>();
  for (const [key, chords] of totals) {
    const best = [...chords.values()].sort(
      (a, b) => b.total - a.total || a.first - b.first,
    )[0];
    if (best) dominant.set(key, best.chord);
  }
  return dominant;
}

/**
 * Max mode: splits the timeline into bars of four beats (anchored to the
 * first detected beat) and leaves a single chord per bar, the one that sounds
 * the most inside it. Silences are respected and consecutive bars with the
 * same chord are merged at the end.
 */
function keepDominantSegments(
  segments: ChordSegment[],
  dominant: Map<number, Chord>,
  anchor: number,
  window: number,
): Set<number> {
  const kept = new Set<number>();
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]!;
    if (segment.chord === null) {
      kept.add(index);
      continue;
    }
    const firstKey = barIndexAt(segment.start, anchor, window);
    const lastKey = barIndexAt(Math.max(segment.start, segment.end - EPSILON), anchor, window);
    for (let key = firstKey; key <= lastKey; key += 1) {
      const chord = dominant.get(key);
      if (chord && chordEquals(chord, segment.chord)) {
        kept.add(index);
        break;
      }
    }
  }
  return kept;
}

function addLeadingSegments(
  segments: ChordSegment[],
  dominant: Map<number, Chord>,
  anchor: number,
  window: number,
  kept: Set<number>,
): void {
  for (const [key, chord] of dominant) {
    const barStart = anchor + key * window;
    const barEnd = barStart + window;
    const overlapping = segments
      .map((segment, index) => ({ segment, index }))
      .filter(
        ({ segment }) =>
          segment.end > barStart + EPSILON && segment.start < barEnd - EPSILON,
      );
    const firstDominant = overlapping.find(
      ({ segment }) => segment.chord !== null && chordEquals(segment.chord, chord),
    );
    if (!firstDominant) continue;
    const leading = overlapping
      .filter(
        ({ segment, index }) =>
          index < firstDominant.index &&
          segment.chord !== null &&
          !chordEquals(segment.chord, chord) &&
          segment.start < firstDominant.segment.start - EPSILON,
      )
      .pop();
    if (leading) kept.add(leading.index);
  }
}

function collapseToBars(
  segments: ChordSegment[],
  beats: number[],
  beatsPerBar: number,
): ChordSegment[] {
  if (segments.length === 0) return [];

  const times = sanitizeBeats(beats);
  const anchor = times[0] ?? segments[0]!.start;
  const barBeats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? Math.floor(beatsPerBar) : 4;
  const window = Math.max(beatDuration(beats) * barBeats, MIN_BAR_SECONDS);
  const dominant = dominantByBar(segments, anchor, window);
  const kept = keepDominantSegments(segments, dominant, anchor, window);
  addLeadingSegments(segments, dominant, anchor, window, kept);

  const result: ChordSegment[] = [];
  for (const index of [...kept].sort((a, b) => a - b)) result.push({ ...segments[index]! });
  return mergeAdjacent(result);
}

/**
 * Reduces the timeline to its important chords for presentation:
 * simplifies the quality, merges consecutive equal chords and absorbs the
 * passing chords. A passing chord is a brief change that does not belong to the
 * recurring harmony of the song (or that uses a minority quality within the
 * same root, such as a lone `E♭` major in a song in `E♭m`).
 * Real progressions are preserved because their chords, although brief,
 * reappear and dominate the harmonic profile of the piece.
 *
 * Does not mutate the input. Silences are preserved and, if all chords had to
 * be discarded, the one with the longest duration is kept.
 *
 * With `level: 'max'` a pass is added that leaves at most one chord per
 * bar, keeping the dominant chord at its real time. If the dominant
 * enters halfway through the bar, the previous chord is kept until that point.
 */
function longestChord(segments: ChordSegment[]): ChordSegment | null {
  return (
    [...segments]
      .filter((segment) => segment.chord !== null)
      .sort((a, b) => duration(b) - duration(a))[0] ?? null
  );
}

/**
 * Extends the previous chord over a run of passing chords so the next chord
 * keeps its original start time. A run between silences is kept as it is.
 */
function absorbRun(
  reduced: ChordSegment[],
  working: ChordSegment[],
  index: number,
  last: number,
): void {
  const previous = reduced[reduced.length - 1];
  const next = working[last + 1];
  const previousChord = previous && previous.chord !== null ? previous : undefined;
  const nextChord = next && next.chord !== null ? next : undefined;

  // Extending the previous chord keeps every remaining chord at its original
  // start time; moving the next chord earlier would shift it on the timeline.
  // When both neighbours are the same chord, leave the gap instead of bridging
  // them: extending would reveal that chord on an earlier beat.
  if (
    previousChord &&
    nextChord &&
    chordEquals(previousChord.chord!, nextChord.chord!)
  ) {
    return;
  }
  if (previousChord) {
    previousChord.end = working[last]!.end;
    return;
  }
  if (nextChord) return;
  for (let cursor = index; cursor <= last; cursor += 1) {
    reduced.push({ ...working[cursor]! });
  }
}

function absorbPassingRuns(
  working: ChordSegment[],
  structural: boolean[],
): ChordSegment[] {
  const reduced: ChordSegment[] = [];
  for (let index = 0; index < working.length; index += 1) {
    const segment = working[index]!;
    if (segment.chord === null || structural[index]) {
      reduced.push({ ...segment });
      continue;
    }

    // Absorbs the whole run of contiguous passing chords at once.
    let last = index;
    while (last + 1 < working.length) {
      const candidate = working[last + 1]!;
      if (candidate.chord === null || structural[last + 1]) break;
      last += 1;
    }
    absorbRun(reduced, working, index, last);
    index = last;
  }
  return reduced;
}

export function reduceChordSegments(
  segments: ChordSegment[],
  beats: number[] = [],
  level: ReduceLevel = 'normal',
  beatsPerBar = 4,
): ChordSegment[] {
  if (segments.length === 0) return [];

  const simplified = simplifiedCopy(segments);
  if (simplified.length === 0) return [];

  const beat = beatDuration(beats);
  const working = mergeAdjacent(simplified);
  const profile = buildProfile(working);
  const structural = working.map((segment, index) =>
    isStructural(segment, working, index, profile, beat),
  );

  if (!structural.some(Boolean)) {
    const longest = longestChord(working);
    return longest ? [{ ...longest }] : working;
  }

  const result = mergeAdjacent(absorbPassingRuns(working, structural));
  if (!result.some((segment) => segment.chord !== null)) {
    const longest = longestChord(simplified);
    return longest ? [longest] : [];
  }
  return level === 'max' ? collapseToBars(result, beats, beatsPerBar) : result;
}
