export interface PcmChannels {
  channels: Float32Array[];
  sampleRate: number;
}

/** Encodes float PCM channels as a 16-bit stereo WAV file. */
export function encodeWav({ channels, sampleRate }: PcmChannels): ArrayBuffer {
  const channelCount = Math.max(1, Math.min(2, channels.length));
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeText = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel]?.[frame] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }

  return buffer;
}

type OfflineContextConstructor = typeof OfflineAudioContext;

function offlineContextConstructor(): OfflineContextConstructor | null {
  const scope = window as Window & { webkitOfflineAudioContext?: OfflineContextConstructor };
  return window.OfflineAudioContext ?? scope.webkitOfflineAudioContext ?? null;
}

function clampGain(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

/**
 * Decodes the stem blobs and renders their weighted mix in an offline audio
 * context, returning one stereo buffer ready to encode as WAV.
 */
export async function renderStemMix(
  stems: Array<{ name: string; url: string }>,
  gains: Record<string, number>,
): Promise<AudioBuffer> {
  const Constructor = offlineContextConstructor();
  if (!Constructor) throw new Error('OfflineAudioContext is not available');
  if (stems.length === 0) throw new Error('The mix needs at least one stem');

  const decoder = new Constructor(1, 1, 44_100);
  const decoded = await Promise.all(
    stems.map(async (stem) => {
      const response = await fetch(stem.url);
      const bytes = await response.arrayBuffer();
      return { stem: stem.name, buffer: await decoder.decodeAudioData(bytes) };
    }),
  );
  const sampleRate = decoded[0]!.buffer.sampleRate;
  const duration = Math.max(...decoded.map((entry) => entry.buffer.duration));
  const channels = Math.max(1, Math.min(2, decoded[0]!.buffer.numberOfChannels));
  const context = new Constructor(channels, Math.ceil(duration * sampleRate), sampleRate);

  for (const entry of decoded) {
    const gainValue = clampGain(gains[entry.stem] ?? 1);
    if (gainValue <= 0) continue;
    const source = context.createBufferSource();
    source.buffer = entry.buffer;
    const gain = context.createGain();
    gain.gain.value = gainValue;
    source.connect(gain);
    gain.connect(context.destination);
    source.start(0);
  }

  return context.startRendering();
}

/** Renders and downloads the current stem mix as a WAV file. */
export async function downloadStemMix(
  stems: Array<{ name: string; url: string }>,
  gains: Record<string, number>,
  filename: string,
): Promise<void> {
  const rendered = await renderStemMix(stems, gains);
  const channels = Array.from({ length: rendered.numberOfChannels }, (_, index) =>
    rendered.getChannelData(index),
  );
  const wav = encodeWav({ channels, sampleRate: rendered.sampleRate });
  const blob = new Blob([wav], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
