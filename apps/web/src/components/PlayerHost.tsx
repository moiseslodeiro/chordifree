import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerAdapter } from '../player/types';
import { AudioPlayerAdapter } from '../player/audio';
import { FakePlayerAdapter } from '../player/fake';
import { StemMixerAdapter, type StemSource } from '../player/stem-mixer';
import { prepareYoutubeAudio } from '../lib/api';
import { useT } from '../i18n';
import type { Song } from '../types';

interface PlayerHostProps {
  song: Song;
  audioUrl: string | null;
  forceFake: boolean;
  variant?: 'default' | 'compact';
  pitch: number;
  karaoke?: boolean;
  /** Plays a local stem instead of the original audio. */
  overrideUrl?: string | null;
  /** Synchronized stems, when the mixer is active. */
  mix?: { stems: StemSource[] } | null;
  stemGains?: Record<string, number>;
  onAdapter: (adapter: PlayerAdapter | null) => void;
  onPlaybackError: (message: string) => void;
}

interface TemporaryAudio {
  videoId: string;
  url: string;
}

type PlayerMode = 'audio' | 'fake' | 'missing' | 'video';

function temporaryUrlFor(
  temporary: TemporaryAudio | null,
  videoId: string | null,
): string | null {
  return temporary && temporary.videoId === videoId ? temporary.url : null;
}

function hasMix(mix: PlayerHostProps['mix']): boolean {
  return Boolean(mix && mix.stems.length > 0);
}

function resolvePlayableUrl(
  overrideUrl: string | null,
  videoId: string | null,
  temporaryUrl: string | null,
  audioUrl: string | null,
): string | null {
  return overrideUrl ?? (videoId ? temporaryUrl : audioUrl);
}

function playerMode(
  forceFake: boolean,
  playableUrl: string | null,
  videoId: string | null,
): PlayerMode {
  if (forceFake) return 'fake';
  if (playableUrl) return 'audio';
  if (videoId) return 'video';
  return 'missing';
}

function YoutubeThumbnail({
  videoId,
  variant,
}: {
  videoId: string;
  variant: 'default' | 'compact';
}) {
  return (
    <figure
      data-testid="player-thumbnail"
      data-variant={variant}
      className={`relative overflow-hidden rounded-lg border border-line bg-black ${
        variant === 'compact' ? 'mx-auto w-full max-w-[22rem]' : ''
      }`}
    >
      <img
        src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
        alt=""
        className="aspect-video w-full object-cover"
        loading="lazy"
      />
      <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[0.58rem] uppercase tracking-[0.1em] text-white">
        YouTube
      </span>
    </figure>
  );
}

function HiddenAudio({
  mixActive,
  mode,
  playableUrl,
  audioRef,
  onError,
}: {
  mixActive: boolean;
  mode: PlayerMode;
  playableUrl: string | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  onError: () => void;
}) {
  const t = useT();
  if (mixActive || mode !== 'audio' || !playableUrl) return null;
  return (
    <audio
      key={playableUrl}
      ref={audioRef}
      src={playableUrl}
      preload="metadata"
      className="hidden"
      onError={onError}
    >
      {t('player.audioUnsupported')}
    </audio>
  );
}

function PlayerModeNotices({
  videoId,
  mode,
}: {
  videoId: string | null;
  mode: PlayerMode;
}) {
  const t = useT();
  return (
    <>
      {mode === 'fake' ? (
        <div className="note note-info text-sm leading-relaxed">{t('player.demo')}</div>
      ) : null}

      {mode === 'missing' ? (
        <div className="note note-warning text-sm leading-relaxed">{t('player.audioMissing')}</div>
      ) : null}

      {!videoId && mode === 'audio' ? (
        <div className="note note-info text-sm leading-relaxed">{t('player.audioFileHint')}</div>
      ) : null}
    </>
  );
}

function PlayerStatusNotices({
  videoId,
  preparing,
  prepareFailed,
  onRetry,
}: {
  videoId: string | null;
  preparing: boolean;
  prepareFailed: boolean;
  onRetry: () => void;
}) {
  const t = useT();
  return (
    <>
      {videoId && preparing ? (
        <div
          className="note note-info flex items-center gap-2 text-sm leading-relaxed"
          role="status"
        >
          <span
            className="inline-block size-2 shrink-0 animate-pulse rounded-full bg-accent"
            aria-hidden="true"
          />
          {t('player.pitchPreparing')}
        </div>
      ) : null}

      {videoId && prepareFailed ? (
        <div
          className="note note-warning flex flex-wrap items-center gap-2 text-sm leading-relaxed"
          role="alert"
        >
          <span>{t('player.pitchAudioFailed')}</span>
          <button type="button" className="btn min-h-0 px-3 py-1.5 text-xs" onClick={onRetry}>
            {t('common.retry')}
          </button>
        </div>
      ) : null}
    </>
  );
}

export function PlayerHost({
  song,
  audioUrl,
  forceFake,
  variant = 'default',
  pitch,
  karaoke = false,
  overrideUrl = null,
  mix = null,
  stemGains = {},
  onAdapter,
  onPlaybackError,
}: PlayerHostProps) {
  const t = useT();
  const audioRef = useRef<HTMLAudioElement>(null);
  const adapterCallback = useRef(onAdapter);
  const errorCallback = useRef(onPlaybackError);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const pitchRef = useRef(pitch);
  pitchRef.current = pitch;
  const karaokeRef = useRef(karaoke);
  karaokeRef.current = karaoke;
  const stemGainsRef = useRef(stemGains);
  stemGainsRef.current = stemGains;

  const [temporary, setTemporary] = useState<TemporaryAudio | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [prepareFailed, setPrepareFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  adapterCallback.current = onAdapter;
  errorCallback.current = onPlaybackError;

  const videoId = song.source.type === 'youtube' ? song.source.videoId : null;
  const temporaryUrl = temporaryUrlFor(temporary, videoId);
  const mixActive = hasMix(mix);
  const playableUrl = resolvePlayableUrl(overrideUrl, videoId, temporaryUrl, audioUrl);
  const mode = playerMode(forceFake, playableUrl, videoId);

  useEffect(() => {
    const url = temporary?.url;
    return () => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    };
  }, [temporary?.url]);

  useEffect(() => {
    if (!videoId || forceFake) {
      setPreparing(false);
      return;
    }
    if (temporary?.videoId === videoId) return;

    const controller = new AbortController();
    setPreparing(true);
    setPrepareFailed(false);
    void prepareYoutubeAudio(videoId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setTemporary({ videoId, url: result.url });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setPrepareFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreparing(false);
      });

    return () => controller.abort();
    // `temporary` is intentionally read, not watched: the request must only
    // restart when the video changes or the user retries.
  }, [videoId, forceFake, retry]);

  useEffect(() => {
    let adapter: PlayerAdapter | null = null;

    if (mixActive && mix) {
      adapter = new StemMixerAdapter(mix.stems, stemGainsRef.current);
    } else if (mode === 'fake') {
      adapter = new FakePlayerAdapter(0, true);
    } else if (mode === 'audio' && audioRef.current && playableUrl) {
      adapter = new AudioPlayerAdapter(audioRef.current);
    }

    if (adapter) {
      adapter.setPitch?.(pitchRef.current);
      adapter.setKaraoke?.(karaokeRef.current);
      adapterRef.current = adapter;
      adapterCallback.current(adapter);
    }
    return () => {
      adapterRef.current = null;
      adapterCallback.current(null);
      adapter?.destroy();
    };
  }, [mixActive, mix, mode, song.id, playableUrl]);

  useEffect(() => {
    adapterRef.current?.setPitch?.(pitch);
  }, [pitch]);

  useEffect(() => {
    for (const [stem, value] of Object.entries(stemGains)) {
      adapterRef.current?.setStemVolume?.(stem, value);
    }
  }, [stemGains]);

  useEffect(() => {
    adapterRef.current?.setKaraoke?.(karaoke);
  }, [karaoke]);

  const audioError = () => {
    if (videoId) {
      setTemporary(null);
      setPrepareFailed(true);
      return;
    }
    errorCallback.current(t('player.audioLoadFailed'));
  };

  const retryAudio = () => {
    setPrepareFailed(false);
    setTemporary(null);
    setRetry((value) => value + 1);
  };

  return (
    <div className="space-y-3">
      {videoId ? <YoutubeThumbnail videoId={videoId} variant={variant} /> : null}

      <HiddenAudio
        mixActive={mixActive}
        mode={mode}
        playableUrl={playableUrl}
        audioRef={audioRef}
        onError={audioError}
      />

      <PlayerModeNotices videoId={videoId} mode={mode} />

      <PlayerStatusNotices
        videoId={videoId}
        preparing={preparing}
        prepareFailed={prepareFailed}
        onRetry={retryAudio}
      />
    </div>
  );
}
