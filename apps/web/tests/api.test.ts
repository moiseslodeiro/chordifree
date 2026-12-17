import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  clearAudioCache,
  createUploadAnalysis,
  createYoutubeAnalysis,
  deleteAccount,
  fetchLyrics,
  getAnalysis,
  getAudioCacheStats,
  getCloudLibrary,
  getHealth,
  pollAnalysis,
  prepareYoutubeAudio,
  saveCloudLibrary,
} from '../src/lib/api';

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function doneResult() {
  return {
    source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
    duration: 8,
    segments: [{ start: 0, end: 8, chord: { root: 0, quality: 'major' } }],
    analyzerVersion: 'essentia-1.0',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('HTTP client', () => {
  it('creates a YouTube analysis with JSON', async () => {
    const fetchMock = vi.fn(async () => response({ id: 'job-1', status: 'queued', progress: 0 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createYoutubeAnalysis('https://youtu.be/dQw4w9WgXcQ')).resolves.toMatchObject({
      id: 'job-1',
      status: 'queued',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/analyses',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
      }),
    );
  });

  it('creates an upload analysis with FormData', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      response({ id: 'job-2', status: 'queued', progress: 0 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const file = new File([new Uint8Array([1, 2, 3])], 'audio.mp3', { type: 'audio/mpeg' });
    await createUploadAnalysis(file);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/analyses');
    expect(options.body).toBeInstanceOf(FormData);
    expect((options.body as FormData).get('file')).toBe(file);
  });

  it('prepares the temporary audio of a YouTube video', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return response({
          url: '/api/youtube/dQw4w9WgXcQ/audio',
          expiresAt: '2026-01-01T01:00:00.000Z',
        });
      }
      return new Response(new Blob(['audio'], { type: 'audio/wav' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(prepareYoutubeAudio('dQw4w9WgXcQ')).resolves.toEqual({
      url: 'blob:test',
      expiresAt: '2026-01-01T01:00:00.000Z',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/youtube/dQw4w9WgXcQ/audio', {
      method: 'POST',
      headers: {},
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/youtube/dQw4w9WgXcQ/audio', {
      headers: {},
    });
  });

  it('reads and clears the temporary audio cache', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'DELETE'
        ? response({ removed: 2 })
        : response({ entries: 2, bytes: 2048, ttlMinutes: 60 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAudioCacheStats()).resolves.toEqual({
      entries: 2,
      bytes: 2048,
      ttlMinutes: 60,
    });
    await expect(clearAudioCache()).resolves.toEqual({ removed: 2 });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/youtube/audio-cache', {
      signal: undefined,
      headers: {},
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/youtube/audio-cache', {
      method: 'DELETE',
      headers: {},
    });
  });

  it('deletes the cloud account data', async () => {
    const fetchMock = vi.fn(async () =>
      response({ deleted: true, songs: 2, setlists: 1, accessRemoved: true }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteAccount()).resolves.toEqual({
      deleted: true,
      songs: 2,
      setlists: 1,
      accessRemoved: true,
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/account', {
      method: 'DELETE',
      headers: {},
    });
  });

  it('requests lyrics with title, artist, and duration', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      response({
        lyrics: 'Uno\n\n   \nDos\n',
        trackName: 'Demo',
        artistName: 'Artista',
        source: 'lrclib',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      fetchLyrics({ title: 'Demo', artist: 'Artista', duration: 120.4 }),
    ).resolves.toMatchObject({ lyrics: 'Uno\nDos', source: 'lrclib' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      '/api/lyrics?title=Demo&artist=Artista&duration=120',
    );
  });

  it('converts error responses into ApiClientError with a stable code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        response({ error: { code: 'DURATION_EXCEEDED', message: 'Demasiado largo' } }, 422),
      ),
    );

    await expect(getAnalysis('job-1')).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'DURATION_EXCEEDED',
      status: 422,
      message: 'Demasiado largo',
    });
  });

  it('tolerates responses without a JSON body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => Promise.reject() }) as never),
    );
    await expect(getAnalysis('job-1')).rejects.toBeInstanceOf(ApiClientError);
  });

  it('reports the analyzer status and degrades if the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ status: 'ok', analyzer: 'ok', analyzerVersion: 'v1' })),
    );
    await expect(getHealth()).resolves.toEqual({ analyzer: 'ok', analyzerVersion: 'v1' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('sin red'))),
    );
    await expect(getHealth()).resolves.toEqual({ analyzer: 'down', analyzerVersion: 'unknown' });
  });
});

describe('pollAnalysis', () => {
  it('polls until done and publishes the updates', async () => {
    const views = [
      { id: 'job-1', status: 'queued', progress: 0 },
      { id: 'job-1', status: 'processing', progress: 60 },
      { id: 'job-1', status: 'done', progress: 100, result: doneResult() },
    ];
    const fetchMock = vi.fn(async () => response(views.shift()));
    vi.stubGlobal('fetch', fetchMock);
    const onUpdate = vi.fn();

    const result = await pollAnalysis('job-1', { intervalMs: 1, onUpdate });
    expect(result.duration).toBe(8);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onUpdate).toHaveBeenCalledTimes(3);
  });

  it('throws the job error when the status is error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        response({
          id: 'job-1',
          status: 'error',
          progress: 0,
          error: { code: 'VIDEO_UNAVAILABLE', message: 'Video privado' },
        }),
      ),
    );

    await expect(pollAnalysis('job-1', { intervalMs: 1 })).rejects.toMatchObject({
      code: 'VIDEO_UNAVAILABLE',
      message: 'Video privado',
    });
  });

  it('retries transient network and server failures while polling', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) return response({ error: { code: 'UNAVAILABLE', message: 'busy' } }, 503);
      if (calls === 2) throw new TypeError('fetch failed');
      return response({ id: 'job-1', status: 'done', progress: 100, result: doneResult() });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(pollAnalysis('job-1', { intervalMs: 1 })).resolves.toMatchObject({
      duration: 8,
    });
    expect(calls).toBe(3);
  });

  it('does not retry a non-transient polling failure', async () => {
    const fetchMock = vi.fn(async () =>
      response({ error: { code: 'INVALID_REQUEST', message: 'bad' } }, 400),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(pollAnalysis('job-1', { intervalMs: 1 })).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
      status: 400,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is canceled with AbortSignal', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort();
        return response({ id: 'job-1', status: 'processing', progress: 10 });
      }),
    );

    await expect(
      pollAnalysis('job-1', { intervalMs: 1000, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('cloud library client', () => {
  it('reads the server revision', async () => {
    const fetchMock = vi.fn(async () =>
      response({ songs: [], setlists: [], revision: 'rev-1', updatedAt: '2026-01-01T00:00:00.000Z' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCloudLibrary()).resolves.toEqual({
      songs: [],
      setlists: [],
      revision: 'rev-1',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('sends the base revision and returns the new one', async () => {
    const fetchMock = vi.fn(async () => response({ saved: true, revision: 'rev-2' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(saveCloudLibrary({ songs: [], setlists: [] }, 'rev-1')).resolves.toEqual({
      revision: 'rev-2',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/cloud/library',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ songs: [], setlists: [], baseRevision: 'rev-1' }),
      }),
    );
  });

  it('exposes the server snapshot when the write is stale', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        response(
          {
            error: { code: 'CONFLICT', message: 'The library changed on another device' },
            current: { songs: [], setlists: [], revision: 'rev-9' },
          },
          409,
        ),
      ),
    );

    await expect(saveCloudLibrary({ songs: [], setlists: [] }, 'rev-1')).rejects.toMatchObject({
      name: 'CloudLibraryConflictError',
      current: { songs: [], setlists: [], revision: 'rev-9' },
    });
  });
});
