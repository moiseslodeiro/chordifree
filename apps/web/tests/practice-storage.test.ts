import { describe, expect, it } from 'vitest';
import { createMemoryStorage, KEYS } from '../src/storage/keys';
import {
  DEFAULT_BPM,
  DEFAULT_PRACTICE,
  DEFAULT_STEM_MIX,
  loadPractice,
  normalizePractice,
  removePractice,
  resumeTime,
  savePractice,
  savePracticePosition,
} from '../src/storage/practice';

describe('persisted practice', () => {
  it('returns the defaults when there is no data', () => {
    expect(loadPractice(createMemoryStorage(), 'song-1')).toEqual(DEFAULT_PRACTICE);
  });

  it('saves and loads the state of each song separately', () => {
    const storage = createMemoryStorage();
    savePractice(storage, 'song-1', {
      loopA: 8,
      loopB: 16,
      loopEnabled: true,
      metronome: true,
      rate: 1.25,
      bpm: 120,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });
    savePractice(storage, 'song-2', {
      loopA: 0,
      loopB: 4,
      loopEnabled: false,
      metronome: false,
      rate: 0.75,
      bpm: 80,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });

    expect(loadPractice(storage, 'song-1')).toEqual({
      loopA: 8,
      loopB: 16,
      loopEnabled: true,
      metronome: true,
      rate: 1.25,
      bpm: 120,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });
    expect(loadPractice(storage, 'song-2')).toEqual({
      loopA: 0,
      loopB: 4,
      loopEnabled: false,
      metronome: false,
      rate: 0.75,
      bpm: 80,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });
  });

  it('fixes inverted ranges and out-of-range rates and BPM', () => {
    expect(
      normalizePractice({
        loopA: 8,
        loopB: 8,
        loopEnabled: true,
        metronome: 'sí',
        rate: 2,
        bpm: 500,
      }),
    ).toEqual({
      loopA: 8,
      loopB: null,
      loopEnabled: false,
      metronome: false,
      rate: 1,
      bpm: 240,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });

    expect(
      normalizePractice({
        loopA: -1,
        loopB: 4,
        loopEnabled: true,
        metronome: true,
        rate: 1.25,
        bpm: 'rápido',
      }),
    ).toEqual({
      loopA: null,
      loopB: 4,
      loopEnabled: false,
      metronome: true,
      rate: 1.25,
      bpm: DEFAULT_BPM,
      pitch: 0,
      position: null,
      stemMix: DEFAULT_STEM_MIX,
    });
  });

  it('clamps the audio pitch to twelve semitones', () => {
    expect(normalizePractice({ pitch: 12 }).pitch).toBe(12);
    expect(normalizePractice({ pitch: -12 }).pitch).toBe(-12);
    expect(normalizePractice({ pitch: 30 }).pitch).toBe(12);
    expect(normalizePractice({ pitch: -30 }).pitch).toBe(-12);
    expect(normalizePractice({ pitch: 2.6 }).pitch).toBe(3);
    expect(normalizePractice({ pitch: 'alta' }).pitch).toBe(0);
  });

  it('saves a resume position without losing the other practice fields', () => {
    const storage = createMemoryStorage();
    savePractice(storage, 'song-1', {
      ...DEFAULT_PRACTICE,
      loopA: 4,
      loopB: 12,
      loopEnabled: true,
      metronome: true,
    });

    savePracticePosition(storage, 'song-1', 42, 120);
    const saved = loadPractice(storage, 'song-1');
    expect(saved).toMatchObject({ loopA: 4, loopB: 12, loopEnabled: true, metronome: true });
    expect(saved.position).toBe(42);
    expect(resumeTime(saved, 120)).toBe(42);

    savePracticePosition(storage, 'song-1', 2, 120);
    expect(loadPractice(storage, 'song-1').position).toBeNull();
    savePracticePosition(storage, 'song-1', 118, 120);
    expect(loadPractice(storage, 'song-1').position).toBeNull();
    savePracticePosition(storage, 'song-1', Number.NaN, 120);
    expect(loadPractice(storage, 'song-1').position).toBeNull();
  });

  it('sanitizes and persists the stem mixer per song', () => {
    const storage = createMemoryStorage();
    savePractice(storage, 'song-1', {
      ...DEFAULT_PRACTICE,
      stemMix: {
        gains: { vocals: 0.5, drums: 2, bass: -1 },
        muted: { drums: true, bass: false },
        solo: 'vocals',
      },
    });

    expect(loadPractice(storage, 'song-1').stemMix).toEqual({
      gains: { vocals: 0.5, drums: 1, bass: 0 },
      muted: { drums: true },
      solo: 'vocals',
    });

    expect(
      normalizePractice({
        stemMix: { gains: { vocals: 'loud' }, muted: { vocals: true }, solo: 42 },
      }).stemMix,
    ).toEqual({ gains: {}, muted: { vocals: true }, solo: null });
  });

  it('discards unreadable data and quarantines it', () => {
    const storage = createMemoryStorage();
    storage.setItem(KEYS.practice('song-1'), '{no es json');

    expect(loadPractice(storage, 'song-1')).toEqual(DEFAULT_PRACTICE);
    expect(storage.getItem(KEYS.practice('song-1'))).toBeNull();
  });

  it('removes practice state when deleting a song', () => {
    const storage = createMemoryStorage();
    savePractice(storage, 'song-1', { ...DEFAULT_PRACTICE, loopA: 0, loopB: 8 });
    removePractice(storage, 'song-1');
    expect(loadPractice(storage, 'song-1')).toEqual(DEFAULT_PRACTICE);
  });
});
