function apiBase(): string {
  const value = import.meta.env?.VITE_API_BASE_URL;
  return typeof value === "string" && value.length > 0 ? value : "/api";
}

/** Resolve `/media/...` against the API origin when the app is not same-origin proxied. */
export function resolveMediaUrl(url?: string | null, base = apiBase()): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith("/media")) {
    if (/^https?:\/\//i.test(base)) {
      try {
        return `${new URL(base).origin}${url}`;
      } catch {
        return url;
      }
    }
    return url;
  }
  return url;
}

/** Determine whether a media URL or MIME type indicates a real playable video stream/file, rather than an image thumbnail. */
export function isPlayableVideoUrl(url?: string | null, mime?: string | null): boolean {
  if (!url) return false;
  if (mime && /^video\//i.test(mime)) return true;
  const cleanPath = url.split("?")[0].split("#")[0].toLowerCase();
  if (/\.(jpe?g|png|webp|gif|avif)$/i.test(cleanPath)) return false;
  return /\.(mp4|webm|mov|m4v|mkv|ogg|m3u8)$/i.test(cleanPath);
}
