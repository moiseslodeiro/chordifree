import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLibraryActions } from '../src/hooks/useLibraryActions';
import type { AnalysisRunner } from '../src/lib/useAnalysis';
import type { Library } from '../src/storage/library';
import type { Song } from '../src/types';

const song = {
  id: 'song-1',
  title: 'Canción',
  source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
  duration: 120,
  segments: [],
  detectedSegments: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as unknown as Song;

describe('useLibraryActions reanalysis', () => {
  it('cancels an active reanalysis without reporting a failure', async () => {
    let resolveRun: ((value: null) => void) | null = null;
    const run = vi.fn(
      () =>
        new Promise<null>((resolve) => {
          resolveRun = resolve;
        }),
    );
    const cancel = vi.fn(() => {
      resolveRun?.(null);
    });
    const analysisRunner: AnalysisRunner = {
      state: { phase: 'idle', view: null, error: null },
      run,
      cancel,
      reset: vi.fn(),
    };
    const onNotice = vi.fn();
    const save = vi.fn();
    const { result } = renderHook(() =>
      useLibraryActions({
        library: { save } as unknown as Library,
        storage: window.localStorage,
        preferences: {
          notation: 'english',
          accidentalPreference: 'auto',
          transpose: 0,
          simplifyChords: false,
          reduceChords: false,
          reduceChordsMax: false,
          instrument: 'guitar',
          gridView: 'beats',
          theme: 'light',
          language: 'es',
        },
        analysisRunner,
        currentSongRef: { current: null },
        setSong: vi.fn(),
        setSavedSong: vi.fn(),
        replaceAudioUrl: vi.fn(),
        refreshLibrary: vi.fn(),
        onNotice,
      }),
    );

    let pending!: Promise<void>;
    act(() => {
      pending = result.current.reanalyzeSong(song);
    });
    expect(result.current.reanalyzingId).toBe('song-1');
    expect(run).toHaveBeenCalledTimes(1);

    act(() => result.current.cancelReanalyze());
    expect(cancel).toHaveBeenCalledTimes(1);
    await act(async () => {
      await pending;
    });

    await waitFor(() => expect(result.current.reanalyzingId).toBeNull());
    expect(onNotice).toHaveBeenLastCalledWith({
      message: 'Reanálisis cancelado.',
      tone: 'info',
    });
    expect(save).not.toHaveBeenCalled();
  });
});
