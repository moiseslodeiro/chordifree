import { ApiError } from './errors';

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function parseUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new ApiError('INVALID_URL', 'The link is not a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ApiError('INVALID_URL', 'The link must use http or https');
  }
  return url;
}

function hostKind(host: string): 'short' | 'youtube' | null {
  if (host === 'youtu.be' || host.endsWith('.youtu.be')) return 'short';
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';
  return null;
}

function videoIdFromPath(url: URL, kind: 'short' | 'youtube'): string | null {
  if (kind === 'short') return url.pathname.split('/').filter(Boolean)[0] ?? null;
  if (url.pathname === '/watch') return url.searchParams.get('v');
  if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/')) {
    return url.pathname.split('/')[2] ?? null;
  }
  return null;
}

/**
 * Extracts and validates the identifier from a YouTube link.
 * Never returns the original URL: the rest of the system only handles the ID.
 */
export function extractVideoId(input: string): string {
  const url = parseUrl(input);
  const kind = hostKind(url.hostname.toLowerCase());
  if (!kind) {
    throw new ApiError('UNSUPPORTED_HOST', 'Only YouTube links are supported');
  }

  const candidate = videoIdFromPath(url, kind);
  if (!candidate) {
    throw new ApiError('MISSING_VIDEO_ID', 'The YouTube link does not include a video ID');
  }
  if (!VIDEO_ID_PATTERN.test(candidate)) {
    throw new ApiError('INVALID_URL', 'The video ID format is invalid');
  }
  return candidate;
}

export function isVideoId(value: string): boolean {
  return VIDEO_ID_PATTERN.test(value);
}
