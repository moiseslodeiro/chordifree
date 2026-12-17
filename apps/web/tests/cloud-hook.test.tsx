import { act, renderHook, waitFor } from '@testing-library/react';
import type { Song } from '@chordifree/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../src/i18n';

const api = vi.hoisted(() => ({
  getCloudLibrary: vi.fn(),
  saveCloudLibrary: vi.fn(),
}));

vi.mock('../src/lib/api', () => api);

import { CloudLibraryConflictError } from '../src/lib/cloud-conflict';
import { DEFAULT_PREFERENCES } from '../src/storage/preferences';
import { useCloudLibrary } from '../src/sync/useCloudLibrary';
import type { SongSummary } from '../src/types';

function song(id: string, videoId: string): Song {
  return {
    id,
    title: id,
    source: { type: 'youtube', videoId },
    duration: 10,
    segments: [],
    detectedSegments: [],
    beats: [],
    beatsPerBar: 4,
    vocalRegions: [],
    capo: 0,
    analyzerVersion: 'test',
    transpose: 0,
    notation: 'english',
    accidentalPreference: 'auto',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const options = {
  enabled: true,
  songs: [],
  setlists: [],
  getSongs: () => [],
  onMerge: vi.fn(),
  onNotice: vi.fn(),
};

beforeEach(() => {
  setLanguage('en');
  api.getCloudLibrary.mockReset();
  api.saveCloudLibrary.mockReset();
  api.saveCloudLibrary.mockResolvedValue({ revision: 'rev-saved' });
  options.onMerge.mockReset();
  options.onNotice.mockReset();
});

describe('useCloudLibrary', () => {
  it('merges the remote snapshot and saves it with its revision', async () => {
    const remote = song('remote', 'aaaaaaaaaaa');
    api.getCloudLibrary.mockResolvedValue({ songs: [remote], setlists: [], revision: 'rev-0' });

    const { result } = renderHook(() => useCloudLibrary(options));

    await waitFor(() => expect(result.current.status).toBe('saved'));
    expect(options.onMerge).toHaveBeenCalledWith({ songs: [remote], setlists: [] });
    expect(api.saveCloudLibrary).toHaveBeenCalledWith(
      { songs: [remote], setlists: [] },
      'rev-0',
    );
  });

  it('sends shared preferences and applies the remote ones', async () => {
    const remote = song('remote', 'aaaaaaaaaaa');
    const preferences = { ...DEFAULT_PREFERENCES, theme: 'dark' as const };
    const onPreferences = vi.fn();
    api.getCloudLibrary.mockResolvedValue({
      songs: [remote],
      setlists: [],
      preferences: { language: 'es', invalid: 'ignored' },
      revision: 'rev-0',
    });

    const { result } = renderHook(() =>
      useCloudLibrary({ ...options, preferences, onPreferences }),
    );

    await waitFor(() => expect(result.current.status).toBe('saved'));
    expect(onPreferences).toHaveBeenCalledWith({ language: 'es' });
    expect(api.saveCloudLibrary).toHaveBeenCalledWith(
      { songs: [remote], setlists: [], preferences },
      'rev-0',
    );
  });

  it('merges the server snapshot and retries when the write is stale', async () => {
    const local = song('local', 'aaaaaaaaaaa');
    const other = song('other', 'bbbbbbbbbbb');
    api.getCloudLibrary.mockResolvedValue({ songs: [], setlists: [], revision: 'rev-0' });
    api.saveCloudLibrary
      .mockRejectedValueOnce(
        new CloudLibraryConflictError({ songs: [other], setlists: [], revision: 'rev-1' }),
      )
      .mockResolvedValueOnce({ revision: 'rev-2' });

    const { result } = renderHook(() =>
      useCloudLibrary({ ...options, getSongs: () => [local] }),
    );

    await waitFor(() => expect(result.current.status).toBe('saved'));
    expect(api.saveCloudLibrary).toHaveBeenCalledTimes(2);
    expect(api.saveCloudLibrary).toHaveBeenLastCalledWith(
      { songs: expect.arrayContaining([local, other]), setlists: [] },
      'rev-1',
    );
    expect(options.onMerge).toHaveBeenCalledWith({
      songs: expect.arrayContaining([local, other]),
      setlists: [],
    });
  });

  it('reports an error after repeated conflicts instead of overwriting', async () => {
    const local = song('local', 'aaaaaaaaaaa');
    api.getCloudLibrary.mockResolvedValue({ songs: [], setlists: [], revision: 'rev-0' });
    api.saveCloudLibrary.mockRejectedValue(
      new CloudLibraryConflictError({ songs: [], setlists: [], revision: 'rev-1' }),
    );

    const { result } = renderHook(() =>
      useCloudLibrary({ ...options, getSongs: () => [local] }),
    );

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(api.saveCloudLibrary).toHaveBeenCalledTimes(3);
  });

  it('notifies once when a debounced save keeps conflicting', async () => {
    const local = song('local', 'aaaaaaaaaaa');
    api.getCloudLibrary.mockResolvedValue({ songs: [], setlists: [], revision: '' });
    api.saveCloudLibrary.mockResolvedValue({ revision: 'rev-1' });

    const summary: SongSummary = {
      id: 'local',
      title: 'local',
      source: local.source,
      duration: 10,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const { result, rerender } = renderHook(
      (props: { songs: SongSummary[] }) =>
        useCloudLibrary({ ...options, getSongs: () => [local], songs: props.songs }),
      { initialProps: { songs: [] as SongSummary[] } },
    );
    await waitFor(() => expect(result.current.status).toBe('saved'));

    api.saveCloudLibrary.mockRejectedValue(
      new CloudLibraryConflictError({ songs: [], setlists: [], revision: 'rev-9' }),
    );
    rerender({ songs: [summary] });

    await waitFor(
      () =>
        expect(options.onNotice).toHaveBeenCalledWith(
          'Could not sync with your account. Your local library is safe.',
          'warning',
        ),
      { timeout: 4000 },
    );
    expect(api.saveCloudLibrary).toHaveBeenCalledTimes(4);
    expect(options.onNotice).toHaveBeenCalledTimes(1);
  });

  it('reports a sync failure without touching the local library', async () => {
    api.getCloudLibrary.mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useCloudLibrary(options));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(options.onMerge).not.toHaveBeenCalled();
  });

  it('does nothing when cloud sync is disabled', () => {
    const { result } = renderHook(() => useCloudLibrary({ ...options, enabled: false }));
    expect(result.current.status).toBe('idle');
    expect(api.getCloudLibrary).not.toHaveBeenCalled();
  });

  it('syncs manually and notifies success', async () => {
    api.getCloudLibrary.mockResolvedValue({ songs: [], setlists: [], revision: '' });
    const { result } = renderHook(() => useCloudLibrary(options));
    await waitFor(() => expect(result.current.status).toBe('saved'));

    await act(async () => {
      result.current.syncNow();
    });

    await waitFor(() =>
      expect(options.onNotice).toHaveBeenCalledWith('Saved to your account', 'success'),
    );
  });
});
