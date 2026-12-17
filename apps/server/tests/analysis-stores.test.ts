import { Timestamp, type Firestore } from '@google-cloud/firestore';
import { describe, expect, it, vi } from 'vitest';
import { FirestoreAnalysisCache } from '../src/services/analysis-cache';
import { FirestoreAnalysisLogStore } from '../src/services/analysis-log';
import { FirestoreAnalysisQuota } from '../src/services/analysis-quota';
import type { AnalysisResult } from '../src/types';

function firestoreMock() {
  const set = vi.fn(async () => undefined);
  const batchDelete = vi.fn();
  const commit = vi.fn(async () => undefined);
  const doc = vi.fn(() => ({ set, ref: 'doc-ref' }));
  const where = vi.fn(() => ({ get: vi.fn(async () => ({ docs: [] as { ref: string }[] })) }));
  const collection = vi.fn(() => ({
    doc,
    where,
    orderBy: vi.fn(() => ({
      limit: vi.fn(() => ({ get: vi.fn(async () => ({ docs: [] as unknown[] })) })),
    })),
  }));
  const firestore = {
    collection,
    batch: vi.fn(() => ({ delete: batchDelete, commit })),
  } as unknown as Firestore;
  return { firestore, collection, doc, set, where, batchDelete, commit };
}

describe('FirestoreAnalysisCache', () => {
  const result: AnalysisResult = {
    source: { type: 'upload', filename: 'song.wav' },
    segments: [],
    duration: 10,
    beats: [],
    beatsPerBar: 4,
    analyzerVersion: 'test',
    createdAt: '2026-12-17T00:00:00.000Z',
  };

  function cacheWithSnapshot(snapshot: { exists: boolean; data: () => unknown }) {
    const get = vi.fn(async () => snapshot);
    const set = vi.fn(async () => undefined);
    const firestore = {
      collection: vi.fn(() => ({ doc: vi.fn(() => ({ get, set })) })),
    } as unknown as Firestore;
    return { cache: new FirestoreAnalysisCache(firestore, 'cache', () => 1_000), get, set };
  }

  it('reads, writes and reports cached results', async () => {
    const { cache } = cacheWithSnapshot({
      exists: true,
      data: () => ({
        videoId: 'video-1',
        analyzerVersion: 'test',
        result,
        expiresAt: Timestamp.fromMillis(2_000),
      }),
    });
    await expect(cache.get('video-1', 'test')).resolves.toBe(result);
    await expect(cache.has('video-1', 'test')).resolves.toBe(true);
  });

  it('ignores missing, mismatched or expired entries', async () => {
    const missing = cacheWithSnapshot({ exists: false, data: () => undefined });
    await expect(missing.cache.get('video-1', 'test')).resolves.toBeNull();

    const mismatched = cacheWithSnapshot({
      exists: true,
      data: () => ({ videoId: 'other', analyzerVersion: 'test', result }),
    });
    await expect(mismatched.cache.get('video-1', 'test')).resolves.toBeNull();

    const expired = cacheWithSnapshot({
      exists: true,
      data: () => ({
        videoId: 'video-1',
        analyzerVersion: 'test',
        result,
        expiresAt: Timestamp.fromMillis(500),
      }),
    });
    await expect(expired.cache.get('video-1', 'test')).resolves.toBeNull();
  });

  it('stores the result with a TTL and swallows write failures', async () => {
    const { cache, set } = cacheWithSnapshot({ exists: false, data: () => undefined });
    await cache.set('video-1', 'test', result);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        videoId: 'video-1',
        analyzerVersion: 'test',
        result,
        updatedAt: new Date(1_000).toISOString(),
      }),
    );

    set.mockRejectedValueOnce(new Error('offline'));
    await expect(cache.set('video-1', 'test', result)).resolves.toBeUndefined();
  });
});

describe('FirestoreAnalysisQuota', () => {
  function quotaHarness(
    snapshot: { exists: boolean; data: () => Record<string, unknown> | undefined },
    limit = 1,
  ) {
    const set = vi.fn();
    const get = vi.fn(async () => snapshot);
    const firestore = {
      collection: vi.fn(() => ({ doc: vi.fn(() => 'user-ref') })),
      runTransaction: vi.fn(async (callback: (tx: unknown) => Promise<boolean>) =>
        callback({ get, set }),
      ),
    } as unknown as Firestore;
    return { quota: new FirestoreAnalysisQuota(firestore, limit), set, get };
  }

  it('consumes a quota slot and blocks further analyses the same day', async () => {
    const fresh = quotaHarness({ exists: false, data: () => undefined });
    await expect(fresh.quota.consume('user-1')).resolves.toBe(true);
    expect(fresh.set).toHaveBeenCalledWith(
      'user-ref',
      expect.objectContaining({ count: 1 }),
      { merge: true },
    );

    const atLimit = quotaHarness({
      exists: true,
      data: () => ({ day: new Date().toISOString().slice(0, 10), count: 1 }),
    });
    await expect(atLimit.quota.consume('user-1')).resolves.toBe(false);
    expect(atLimit.set).not.toHaveBeenCalled();
  });

  it('resets the count on a new day and ignores a disabled limit', async () => {
    const previousDay = quotaHarness({
      exists: true,
      data: () => ({ day: '2000-01-01', count: 5 }),
    });
    await expect(previousDay.quota.consume('user-1')).resolves.toBe(true);

    const disabled = quotaHarness({ exists: false, data: () => undefined }, 0);
    await expect(disabled.quota.consume('user-1')).resolves.toBe(true);
    expect(disabled.get).not.toHaveBeenCalled();
  });
});

describe('FirestoreAnalysisLogStore', () => {
  it('records entries and swallows write failures', async () => {
    const mock = firestoreMock();
    const store = new FirestoreAnalysisLogStore(mock.firestore, 'log', () => 1_000);
    await store.record({
      uid: 'user-1',
      email: 'user@example.com',
      nickname: 'me',
      kind: 'upload',
      duration: 12,
      chords: 3,
      analyzerVersion: 'test',
    });
    expect(mock.set).toHaveBeenCalledWith(
      expect.objectContaining({
        uid: 'user-1',
        createdAt: new Date(1_000).toISOString(),
      }),
    );

    mock.set.mockRejectedValueOnce(new Error('offline'));
    await expect(
      store.record({
        uid: 'user-1',
        email: 'user@example.com',
        nickname: 'me',
        kind: 'youtube',
        duration: 12,
        chords: 3,
        analyzerVersion: 'test',
      }),
    ).resolves.toBeUndefined();
  });

  it('lists entries and removes all documents for a user', async () => {
    const docs = [
      {
        id: 'entry-1',
        data: () => ({
          uid: 'user-1',
          email: 'user@example.com',
          nickname: 'me',
          kind: 'youtube',
          videoId: 'dQw4w9WgXcQ',
          title: 'Song',
          duration: 90,
          chords: 4,
          analyzerVersion: 'test',
          createdAt: '2026-12-17T00:00:00.000Z',
        }),
        ref: 'doc-1',
      },
    ];
    const mock = firestoreMock();
    const where = vi.fn(() => ({ get: vi.fn(async () => ({ docs })) }));
    const orderBy = vi.fn(() => ({
      limit: vi.fn(() => ({ get: vi.fn(async () => ({ docs })) })),
    }));
    const collection = vi.fn(() => ({ doc: mock.doc, where, orderBy }));
    const firestore = {
      ...mock.firestore,
      collection,
      batch: vi.fn(() => ({ delete: mock.batchDelete, commit: mock.commit })),
    } as unknown as Firestore;
    const store = new FirestoreAnalysisLogStore(firestore, 'log');

    const listed = await store.list(10);
    expect(listed).toEqual([
      expect.objectContaining({
        id: 'entry-1',
        uid: 'user-1',
        kind: 'youtube',
        videoId: 'dQw4w9WgXcQ',
        title: 'Song',
        duration: 90,
        chords: 4,
      }),
    ]);

    await store.removeByUid('user-1');
    expect(where).toHaveBeenCalledWith('uid', '==', 'user-1');
    expect(mock.batchDelete).toHaveBeenCalledWith('doc-1');
    expect(mock.commit).toHaveBeenCalled();
  });
});
