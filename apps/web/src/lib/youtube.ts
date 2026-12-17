function youtubeCandidate(url: URL, isShort: boolean): string | null {
  if (isShort) return url.pathname.split('/').filter(Boolean)[0] ?? null;
  if (url.pathname === '/watch') return url.searchParams.get('v');
  if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/embed/')) {
    return url.pathname.split('/')[2] ?? null;
  }
  return null;
}

function isYoutubeHost(host: string): boolean {
  return host === 'youtube.com' || host.endsWith('.youtube.com');
}

function isShortHost(host: string): boolean {
  return host === 'youtu.be' || host.endsWith('.youtu.be');
}

export function videoIdFromUrl(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    const isYoutube = isYoutubeHost(host);
    const isShort = isShortHost(host);
    if (!isYoutube && !isShort) return null;

    const candidate = youtubeCandidate(url, isShort);
    return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}


/** True for YouTube Mix/radio URLs, whose seed video may not be available. */
export function isYoutubeRadio(input: string): boolean {
  try {
    const url = new URL(input.trim());
    return url.searchParams.get('list')?.startsWith('RD') === true || url.searchParams.get('start_radio') === '1';
  } catch {
    return false;
  }
}
