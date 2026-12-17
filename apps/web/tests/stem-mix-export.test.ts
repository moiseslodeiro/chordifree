import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeWav, renderStemMix } from '../src/lib/stem-mix-export';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('encodeWav', () => {
  it('writes a 16-bit mono PCM header and samples', () => {
    const wav = encodeWav({
      channels: [new Float32Array([0, 0.5, -0.5, 1, -1])],
      sampleRate: 44_100,
    });
    const view = new DataView(wav);
    const text = (offset: number, length: number) =>
      String.fromCharCode(...new Uint8Array(wav, offset, length));

    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(text(12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44_100);
    expect(view.getUint16(34, true)).toBe(16);
    expect(text(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(10);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(Math.trunc(0.5 * 0x7fff));
    expect(view.getInt16(48, true)).toBe(Math.trunc(-0.5 * 0x8000));
    expect(view.getInt16(50, true)).toBe(0x7fff);
    expect(view.getInt16(52, true)).toBe(-0x8000);
  });

  it('writes stereo channels interleaved and clamps out-of-range values', () => {
    const wav = encodeWav({
      channels: [new Float32Array([2, 0]), new Float32Array([-2, 0])],
      sampleRate: 48_000,
    });
    const view = new DataView(wav);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(44, true)).toBe(0x7fff);
    expect(view.getInt16(46, true)).toBe(-0x8000);
    expect(view.getInt16(48, true)).toBe(0);
    expect(view.getInt16(50, true)).toBe(0);
  });
});

describe('renderStemMix', () => {
  it('skips silenced stems and renders the weighted mix offline', async () => {
    const sources: Array<{ buffer: unknown; connect: ReturnType<typeof vi.fn> }> = [];
    const gains: Array<{ gain: { value: number } }> = [];
    const start = vi.fn();
    const rendered = { sampleRate: 44_100, numberOfChannels: 2 };
    class FakeOfflineAudioContext {
      constructor(
        readonly channels: number,
        readonly length: number,
        readonly sampleRate: number,
      ) {}
      async decodeAudioData() {
        return { duration: 2, numberOfChannels: 2, sampleRate: 44_100 };
      }
      createBufferSource() {
        const source = {
          buffer: null as unknown,
          connect: vi.fn(),
          start,
        };
        sources.push(source);
        return source;
      }
      createGain() {
        const node = { gain: { value: 1 }, connect: vi.fn() };
        gains.push(node);
        return node;
      }
      async startRendering() {
        return rendered;
      }
    }
    vi.stubGlobal('OfflineAudioContext', FakeOfflineAudioContext);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(8) })),
    );

    const result = await renderStemMix(
      [
        { name: 'vocals', url: 'blob:vocals' },
        { name: 'drums', url: 'blob:drums' },
      ],
      { vocals: 0.5, drums: 0 },
    );

    expect(result).toBe(rendered);
    expect(sources).toHaveLength(1);
    expect(gains[0]?.gain.value).toBe(0.5);
    expect(start).toHaveBeenCalledWith(0);
  });

  it('fails clearly when offline audio is unavailable', async () => {
    vi.stubGlobal('OfflineAudioContext', undefined);
    vi.stubGlobal('webkitOfflineAudioContext', undefined);
    await expect(
      renderStemMix([{ name: 'vocals', url: 'blob:vocals' }], {}),
    ).rejects.toThrow('OfflineAudioContext');
  });
});
