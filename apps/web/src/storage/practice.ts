import { readEnvelope, removeKey, writeEnvelope } from './envelope';
import { KEYS, type StorageLike } from './keys';

/** Playback rates supported by the player and the practice selector. */
export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;

export const MIN_BPM = 40;
export const MAX_BPM = 240;
export const DEFAULT_BPM = 90;
export const MIN_PITCH = -12;
export const MAX_PITCH = 12;

/** Positions closer than this to the start or end are not worth resuming. */
const RESUME_MIN_SECONDS = 2;
const RESUME_END_MARGIN = 2;

export interface StemMixSettings {
  gains: Record<string, number>;
  muted: Record<string, boolean>;
  solo: string | null;
}

export const DEFAULT_STEM_MIX: StemMixSettings = {
  gains: {},
  muted: {},
  solo: null,
};

export interface PracticeSession {
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  metronome: boolean;
  rate: number;
  /** Manual BPM for the metronome when the analysis has no beats. */
  bpm: number;
  /** Audio pitch in semitones, independent from the chord transposition. */
  pitch: number;
  /** Last playback position, used to resume the song on the next visit. */
  position: number | null;
  /** Per-song stem mixer state (volumes, mute and solo). */
  stemMix: StemMixSettings;
}

export const DEFAULT_PRACTICE: PracticeSession = {
  loopA: null,
  loopB: null,
  loopEnabled: false,
  metronome: false,
  rate: 1,
  bpm: DEFAULT_BPM,
  pitch: 0,
  position: null,
  stemMix: DEFAULT_STEM_MIX,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function timeOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function clampBpm(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_BPM;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)));
}

function pickRate(value: unknown): number {
  return PLAYBACK_RATES.find((rate) => rate === value) ?? 1;
}

function clampPitch(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(MIN_PITCH, Math.min(MAX_PITCH, Math.round(value)));
}

function resumePosition(position: number | null, duration: number): number | null {
  if (position === null) return null;
  if (!Number.isFinite(position) || position <= RESUME_MIN_SECONDS) return null;
  if (Number.isFinite(duration) && duration > 0 && position >= duration - RESUME_END_MARGIN) {
    return null;
  }
  return position;
}

function normalizeStemMix(value: unknown): StemMixSettings {
  const candidate = isRecord(value) ? value : {};
  const gains: Record<string, number> = {};
  if (isRecord(candidate.gains)) {
    for (const [stem, raw] of Object.entries(candidate.gains)) {
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        gains[stem] = Math.max(0, Math.min(1, raw));
      }
    }
  }
  const muted: Record<string, boolean> = {};
  if (isRecord(candidate.muted)) {
    for (const [stem, raw] of Object.entries(candidate.muted)) {
      if (raw === true) muted[stem] = true;
    }
  }
  const solo =
    typeof candidate.solo === 'string' && candidate.solo.length > 0 ? candidate.solo : null;
  return { gains, muted, solo };
}

/** Fixes inverted ranges, unsupported rates and out-of-range BPM. */
export function normalizePractice(value: unknown): PracticeSession {
  const candidate = isRecord(value) ? value : {};
  const loopA = timeOrNull(candidate.loopA);
  let loopB = timeOrNull(candidate.loopB);
  if (loopA !== null && loopB !== null && loopB <= loopA) loopB = null;

  return {
    loopA,
    loopB,
    loopEnabled: candidate.loopEnabled === true && loopA !== null && loopB !== null,
    metronome: candidate.metronome === true,
    rate: pickRate(candidate.rate),
    bpm: clampBpm(candidate.bpm),
    pitch: clampPitch(candidate.pitch),
    position: timeOrNull(candidate.position),
    stemMix: normalizeStemMix(candidate.stemMix),
  };
}

export function loadPractice(storage: StorageLike, songId: string): PracticeSession {
  const stored = readEnvelope<Record<string, unknown>>(
    storage,
    KEYS.practice(songId),
    isRecord,
  );
  return stored
    ? normalizePractice(stored)
    : { ...DEFAULT_PRACTICE, stemMix: { gains: {}, muted: {}, solo: null } };
}

export function savePractice(
  storage: StorageLike,
  songId: string,
  session: PracticeSession,
): void {
  writeEnvelope(storage, KEYS.practice(songId), normalizePractice(session));
}

/** Time to resume the song at, or null near the start or the end. */
export function resumeTime(session: PracticeSession, duration: number): number | null {
  return resumePosition(session.position, duration);
}

/** Saves the current playback position without touching the other practice fields. */
export function savePracticePosition(
  storage: StorageLike,
  songId: string,
  position: number,
  duration: number,
): void {
  const next = resumePosition(Number.isFinite(position) ? position : null, duration);
  const current = loadPractice(storage, songId);
  if (current.position === next) return;
  savePractice(storage, songId, { ...current, position: next });
}

export function removePractice(storage: StorageLike, songId: string): void {
  removeKey(storage, KEYS.practice(songId));
}
