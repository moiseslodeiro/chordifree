import { useCallback, useEffect, useRef, useState } from 'react';
import type { Setlist, Song } from '@chordifree/contracts';
import { useT } from '../i18n';
import { isCloudLibraryConflict } from '../lib/cloud-conflict';
import { getCloudLibrary, saveCloudLibrary } from '../lib/api';
import { parsePreferences } from '../storage/preferences';
import type { Preferences, SongSummary } from '../types';
import { mergeSnapshot } from './cloud';

export type CloudStatus = 'idle' | 'syncing' | 'saved' | 'error';

export interface CloudLibraryOptions {
  enabled: boolean;
  /** Summary list used only as a change signal for the debounced save. */
  songs: SongSummary[];
  setlists: Setlist[];
  preferences?: Preferences;
  getSongs: () => Song[];
  onMerge: (snapshot: { songs: Song[]; setlists: Setlist[] }) => void;
  onPreferences?: (patch: Partial<Preferences>) => void;
  onNotice: (message: string, tone: 'info' | 'warning' | 'success') => void;
}

export interface CloudLibraryState {
  status: CloudStatus;
  syncNow: () => void;
}

const DEBOUNCE_MS = 1200;
/** A stale server is merged and retried a bounded number of times, never looped forever. */
const MAX_CONFLICT_RETRIES = 3;

export function useCloudLibrary({
  enabled,
  songs,
  setlists,
  preferences,
  getSongs,
  onMerge,
  onPreferences,
  onNotice,
}: CloudLibraryOptions): CloudLibraryState {
  const t = useT();
  const [status, setStatus] = useState<CloudStatus>('idle');
  const ready = useRef(false);
  const errorNotified = useRef(false);
  /** Revision this device last read or wrote; the server rejects anything else. */
  const revision = useRef('');
  const getSongsRef = useRef(getSongs);
  const onMergeRef = useRef(onMerge);
  const onPreferencesRef = useRef(onPreferences);
  const onNoticeRef = useRef(onNotice);
  const setlistsRef = useRef(setlists);
  const preferencesRef = useRef(preferences);

  getSongsRef.current = getSongs;
  onMergeRef.current = onMerge;
  onPreferencesRef.current = onPreferences;
  onNoticeRef.current = onNotice;
  setlistsRef.current = setlists;
  preferencesRef.current = preferences;

  const persist = useCallback(async (snapshot: { songs: Song[]; setlists: Setlist[] }) => {
    let pending = snapshot;
    let pendingPreferences: Record<string, unknown> | undefined = preferencesRef.current
      ? { ...preferencesRef.current }
      : undefined;
    for (let attempt = 1; ; attempt += 1) {
      try {
        const body =
          pendingPreferences !== undefined
            ? { ...pending, preferences: pendingPreferences }
            : pending;
        const result = await saveCloudLibrary(body, revision.current);
        revision.current = result.revision;
        return;
      } catch (error) {
        if (!isCloudLibraryConflict(error) || attempt >= MAX_CONFLICT_RETRIES) throw error;
        // Another device saved first: take its snapshot, merge the local copy and
        // retry with the revision it returned instead of overwriting it.
        pending = mergeSnapshot(
          { songs: getSongsRef.current(), setlists: setlistsRef.current },
          error.current,
        );
        if (error.current.preferences !== undefined) {
          const parsed = parsePreferences(error.current.preferences);
          if (Object.keys(parsed).length > 0) {
            pendingPreferences = { ...(pendingPreferences ?? {}), ...parsed };
            onPreferencesRef.current?.(parsed);
          }
        }
        revision.current = error.current.revision;
        onMergeRef.current(pending);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      ready.current = false;
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('syncing');
    void (async () => {
      try {
        const remote = await getCloudLibrary();
        if (cancelled) return;

        revision.current = remote.revision;
        if (remote.preferences !== undefined) {
          const parsed = parsePreferences(remote.preferences);
          if (Object.keys(parsed).length > 0) onPreferencesRef.current?.(parsed);
        }
        const local = { songs: getSongsRef.current(), setlists: setlistsRef.current };
        const merged = mergeSnapshot(local, remote);
        const hasData = merged.songs.length > 0 || merged.setlists.length > 0;
        if (hasData) {
          onMergeRef.current(merged);
          await persist(merged);
          if (remote.songs.length > 0 || remote.setlists.length > 0) {
            onNoticeRef.current(t('cloud.loaded'), 'info');
          }
        }
        ready.current = true;
        setStatus('saved');
      } catch {
        if (!cancelled) {
          ready.current = false;
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, t, persist]);

  useEffect(() => {
    if (!enabled || !ready.current) return;
    setStatus('syncing');
    const timer = window.setTimeout(() => {
      void persist({ songs: getSongsRef.current(), setlists: setlistsRef.current })
        .then(() => {
          setStatus('saved');
          errorNotified.current = false;
        })
        .catch(() => {
          setStatus('error');
          if (!errorNotified.current) {
            errorNotified.current = true;
            onNoticeRef.current(t('cloud.error'), 'warning');
          }
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, songs, setlists, preferences, t, persist]);

  const syncNow = useCallback(() => {
    if (!enabled) return;
    ready.current = true;
    setStatus('syncing');
    void persist({ songs: getSongsRef.current(), setlists: setlistsRef.current })
      .then(() => {
        setStatus('saved');
        onNoticeRef.current(t('cloud.saved'), 'success');
      })
      .catch(() => {
        setStatus('error');
        onNoticeRef.current(t('cloud.error'), 'warning');
      });
  }, [enabled, t, persist]);

  return { status, syncNow };
}
