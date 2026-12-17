import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Home } from '../src/components/Home';
import { AnalysisCache } from '../src/storage/library';
import { createMemoryStorage } from '../src/storage/keys';
import { DEFAULT_PREFERENCES } from '../src/storage/preferences';
import type { AnalysisResult } from '../src/types';

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function analysisResult(): AnalysisResult {
  return {
    source: { type: 'youtube', videoId: 'dQw4w9WgXcQ', title: 'Canción de prueba' },
    duration: 8,
    segments: [
      { start: 0, end: 4, chord: { root: 0, quality: 'major' } },
      { start: 4, end: 8, chord: { root: 7, quality: 'major' } },
    ],
    analyzerVersion: 'essentia-1.0',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function renderHome(overrides: Partial<Parameters<typeof Home>[0]> = {}) {
  const onAnalyzed = vi.fn();
  const props: Parameters<typeof Home>[0] = {
    storage: createMemoryStorage(),
    preferences: DEFAULT_PREFERENCES,
    analyzerVersion: 'essentia-1.0',
    analyzerStatus: 'ok',
    notice: null,
    onDismissNotice: vi.fn(),
    onAnalyzed,
    ...overrides,
  };
  render(<Home {...props} />);
  return { props, onAnalyzed };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Home', () => {
  it('validates the link before calling the server', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.change(screen.getByLabelText('Enlace del video'), {
      target: { value: 'https://example.com/watch?v=dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    expect(await screen.findByText(/Introduce un enlace válido de YouTube/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onAnalyzed).not.toHaveBeenCalled();
  });

  it('analyzes a link and returns the song', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return response({
          id: 'job-1',
          status: 'queued',
          progress: 0,
          source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        });
      }
      return response({
        id: 'job-1',
        status: 'done',
        progress: 100,
        result: analysisResult(),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.change(screen.getByLabelText('Enlace del video'), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
    const song = onAnalyzed.mock.calls[0]?.[0];
    expect(song).toMatchObject({
      title: 'Canción de prueba',
      duration: 8,
      source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
    });
    expect(song.detectedSegments).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reuses the cache without calling the server', async () => {
    const storage = createMemoryStorage();
    const cache = new AnalysisCache(storage);
    cache.set('yt:dQw4w9WgXcQ', 'essentia-1.0', analysisResult());
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome({ storage });

    fireEvent.change(screen.getByLabelText('Enlace del video'), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the server error and allows retrying', async () => {
    const fetchMock = vi.fn(async () =>
      response(
        { error: { code: 'DURATION_EXCEEDED', message: 'El video supera los 15 minutos' } },
        422,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    fireEvent.change(screen.getByLabelText('Enlace del video'), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    expect(await screen.findByText('El audio es demasiado largo.')).toBeInTheDocument();
    expect(screen.getByText('DURATION_EXCEEDED')).toBeInTheDocument();
    expect(screen.getByLabelText('Enlace del video')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('validates the format of the uploaded file', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    fireEvent.click(screen.getByRole('tab', { name: 'Archivo de audio' }));
    const file = new File(['texto'], 'notas.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Archivo de audio'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    expect(await screen.findByText(/Formato no admitido/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads a valid audio file and returns the local URL', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return response({
          id: 'job-2',
          status: 'queued',
          progress: 0,
          source: { type: 'upload', filename: 'cancion.wav' },
        });
      }
      return response({
        id: 'job-2',
        status: 'done',
        progress: 100,
        result: {
          ...analysisResult(),
          source: { type: 'upload', filename: 'cancion.wav' },
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.click(screen.getByRole('tab', { name: 'Archivo de audio' }));
    const file = new File([new Uint8Array([1, 2, 3])], 'cancion.wav', { type: 'audio/wav' });
    fireEvent.change(screen.getByLabelText('Archivo de audio'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Detectar acordes' }));

    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
    expect(onAnalyzed.mock.calls[0]?.[1]).toBe('blob:test');
    expect(onAnalyzed.mock.calls[0]?.[0].source).toEqual({
      type: 'upload',
      filename: 'cancion.wav',
    });
  });

  it('searches YouTube and analyzes a result with the Analyze button', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/youtube/search')) {
        return response({
          results: [
            {
              videoId: 'dQw4w9WgXcQ',
              title: 'Never Gonna Give You Up',
              uploader: 'Rick Astley',
              duration: 213,
              thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
            },
          ],
        });
      }
      if (init?.method === 'POST') {
        return response({
          id: 'job-3',
          status: 'queued',
          progress: 0,
          source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        });
      }
      return response({
        id: 'job-3',
        status: 'done',
        progress: 100,
        result: analysisResult(),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.change(screen.getByLabelText('Buscar en YouTube'), {
      target: { value: 'rick astley' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText('Never Gonna Give You Up')).toBeInTheDocument();
    expect(screen.getByText('Rick Astley · 3:33')).toBeInTheDocument();
    expect(
      document.querySelector('img[src="https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg"]'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Analizar Never Gonna Give You Up' }));

    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
    expect(onAnalyzed.mock.calls[0]?.[0].source).toMatchObject({
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/youtube/search?q=rick+astley',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('marks cached results and opens them with the Open action', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/youtube/search')) {
        return response({
          results: [
            {
              videoId: 'dQw4w9WgXcQ',
              title: 'Never Gonna Give You Up',
              uploader: 'Rick Astley',
              duration: 213,
              thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
              analyzed: true,
            },
          ],
        });
      }
      if (init?.method === 'POST') {
        return response({
          id: 'job-6',
          status: 'done',
          progress: 100,
          source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
          result: analysisResult(),
        });
      }
      return response({
        id: 'job-6',
        status: 'done',
        progress: 100,
        result: analysisResult(),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.change(screen.getByLabelText('Buscar en YouTube'), {
      target: { value: 'rick astley' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText(/Analizado|Analyzed/)).toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole('button', { name: /Abrir Never Gonna Give You Up|Open Never/ }),
    );
    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
  });

  it('shows the analyzing state on the result while the job starts', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/youtube/search')) {
        return response({
          results: [
            {
              videoId: 'dQw4w9WgXcQ',
              title: 'Never Gonna Give You Up',
              uploader: 'Rick Astley',
              duration: 213,
              thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
            },
          ],
        });
      }
      if (init?.method === 'POST') {
        await gate;
        return response({
          id: 'job-5',
          status: 'queued',
          progress: 0,
          source: { type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        });
      }
      return response({
        id: 'job-5',
        status: 'done',
        progress: 100,
        result: analysisResult(),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { onAnalyzed } = renderHome();

    fireEvent.change(screen.getByLabelText('Buscar en YouTube'), {
      target: { value: 'rick astley' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Analizar Never Gonna Give You Up' }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Analizar Never Gonna Give You Up' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Never Gonna Give You Up')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar en YouTube')).not.toBeVisible();

    release();
    await waitFor(() => expect(onAnalyzed).toHaveBeenCalledTimes(1));
  });

  it('requires a query before searching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    fireEvent.change(screen.getByLabelText('Buscar en YouTube'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText(/Escribe algo para buscar/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows an empty state when the search has no results', async () => {
    const fetchMock = vi.fn(async () => response({ results: [] }));
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    fireEvent.change(screen.getByLabelText('Buscar en YouTube'), {
      target: { value: 'nada que exista' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText('Sin resultados. Prueba otra búsqueda.')).toBeInTheDocument();
  });

  it('shows the remote extractor status only in extractor mode', () => {
    renderHome({
      youtubeMode: 'extractor',
      extractorStatus: 'ok',
      extractorVersion: '0.1.0',
    });
    expect(screen.getByText(/Extractor de YouTube|YouTube extractor/)).toBeInTheDocument();
    expect(screen.getByText(/Remoto · 0\.1\.0|Remote · 0\.1\.0/)).toBeInTheDocument();
  });

  it('analyzes a batch of YouTube links sequentially and saves each result', async () => {
    let posts = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/analyses' && init?.method === 'POST') {
        posts += 1;
        return response({ id: `job-${posts}`, status: 'queued', progress: 0 });
      }
      const id = url.split('/').pop() ?? 'job-1';
      const index = id === 'job-1' ? 1 : 2;
      return response({
        id,
        status: 'done',
        progress: 100,
        result: {
          ...analysisResult(),
          source: {
            type: 'youtube',
            videoId: index === 1 ? 'dQw4w9WgXcQ' : 'bbbbbbbbbbb',
            title: `Canción ${index}`,
          },
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onQueueAnalyzed = vi.fn();
    renderHome({ onQueueAnalyzed });

    fireEvent.change(screen.getByLabelText('Enlaces de YouTube para importar'), {
      target: {
        value: 'https://youtu.be/dQw4w9WgXcQ\nhttps://www.youtube.com/watch?v=bbbbbbbbbbb',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir a la cola' }));

    await waitFor(() => expect(onQueueAnalyzed).toHaveBeenCalledTimes(2));
    expect(onQueueAnalyzed.mock.calls.map((call) => call[0]?.title)).toEqual([
      'Canción 1',
      'Canción 2',
    ]);
    expect(await screen.findAllByText('Guardada en la biblioteca')).toHaveLength(2);
    expect(posts).toBe(2);
  });

  it('reports invalid batch lines and still queues the valid ones', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/analyses' && init?.method === 'POST') {
        return response({ id: 'job-1', status: 'queued', progress: 0 });
      }
      return response({ id: 'job-1', status: 'done', progress: 100, result: analysisResult() });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onQueueAnalyzed = vi.fn();
    renderHome({ onQueueAnalyzed });

    fireEvent.change(screen.getByLabelText('Enlaces de YouTube para importar'), {
      target: { value: 'no-es-un-enlace\nhttps://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir a la cola' }));

    expect(
      await screen.findByText('Algunas líneas no son enlaces de YouTube válidos.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(onQueueAnalyzed).toHaveBeenCalledTimes(1));
  });

  it('lets a failed queue item be retried', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/analyses' && init?.method === 'POST') {
        attempts += 1;
        if (attempts === 1) {
          return response({ error: { code: 'ANALYSIS_FAILED', message: 'Fallo temporal' } }, 503);
        }
        return response({ id: 'job-2', status: 'queued', progress: 0 });
      }
      return response({ id: 'job-2', status: 'done', progress: 100, result: analysisResult() });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onQueueAnalyzed = vi.fn();
    renderHome({ onQueueAnalyzed });

    fireEvent.change(screen.getByLabelText('Enlaces de YouTube para importar'), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir a la cola' }));

    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(onQueueAnalyzed).not.toHaveBeenCalled();
    fireEvent.click(retry);

    await waitFor(() => expect(onQueueAnalyzed).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Guardada en la biblioteca')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('hides the analyzer status on desktop and starts with upload', () => {
    window.chordifreeDesktop = { isDesktop: true };
    try {
      renderHome();
      expect(screen.queryByText('Estado del analizador')).not.toBeInTheDocument();
      expect(screen.getByText('Análisis local')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Archivo de audio' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByRole('tab', { name: 'YouTube' })).toHaveAttribute(
        'aria-selected',
        'false',
      );
    } finally {
      delete window.chordifreeDesktop;
    }
  });
});
