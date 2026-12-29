import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchWithTimeout, mediaMaxBytes } from "../lib/http";

const seenHashes = new Map<string, string>();

export function hashContent(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function registerContentHash(hash: string, filename: string): boolean {
  if (seenHashes.has(hash)) return false;
  seenHashes.set(hash, filename);
  return true;
}

export function resetMediaHashCache(): void {
  seenHashes.clear();
}

const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
};

export function sniffImageExt(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return ".jpg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return ".png";
  }
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString("ascii") === "GIF87a") return ".gif";
  if (buffer.length >= 6 && buffer.subarray(0, 6).toString("ascii") === "GIF89a") return ".gif";
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  return null;
}

export function mediaContentType(filename: string): string {
  switch (path.extname(filename).toLowerCase()) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".svg":
      return "image/svg+xml";
    default:
      return "application/octet-stream";
  }
}

function looksLikeVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(url);
}

/**
 * Download a remote image into local media storage.
 * On failure, returns the original remote URL — never writes the URL string as a fake image.
 * Full video files are not stored.
 */
export async function persistRemoteUrl(
  remoteUrl: string,
  contentHash?: string,
): Promise<{ url: string; content_hash?: string }> {
  const mode = process.env.MEDIA_STORAGE ?? "local";
  if (mode === "s3") {
    return { url: remoteUrl, content_hash: contentHash };
  }
  if (!remoteUrl || remoteUrl.startsWith("/media/") || remoteUrl.startsWith("data:")) {
    return { url: remoteUrl, content_hash: contentHash };
  }
  if (looksLikeVideoUrl(remoteUrl)) {
    return { url: remoteUrl, content_hash: contentHash };
  }

  const localDir = process.env.MEDIA_LOCAL_DIR ?? "./data/media";
  await mkdir(localDir, { recursive: true });

  if (contentHash && seenHashes.has(contentHash)) {
    return { url: `/media/${seenHashes.get(contentHash)}`, content_hash: contentHash };
  }

  try {
    const res = await fetchWithTimeout(remoteUrl, {
      headers: { accept: "image/*,*/*;q=0.8" },
    });
    if (!res.ok) return { url: remoteUrl, content_hash: contentHash };

    const ctype = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (ctype.startsWith("video/") || ctype.startsWith("text/html") || ctype.startsWith("application/json")) {
      return { url: remoteUrl, content_hash: contentHash };
    }
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > mediaMaxBytes()) return { url: remoteUrl, content_hash: contentHash };

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > mediaMaxBytes()) {
      return { url: remoteUrl, content_hash: contentHash };
    }

    const ext = MIME_EXT[ctype] ?? sniffImageExt(buf);
    if (!ext) {
      return { url: remoteUrl, content_hash: contentHash };
    }

    const hash = contentHash ?? hashContent(buf);
    if (seenHashes.has(hash)) {
      return { url: `/media/${seenHashes.get(hash)}`, content_hash: hash };
    }
    const filename = `${hash.slice(0, 16)}${ext}`;
    await writeFile(path.join(localDir, filename), buf);
    seenHashes.set(hash, filename);
    return { url: `/media/${filename}`, content_hash: hash };
  } catch {
    return { url: remoteUrl, content_hash: contentHash };
  }
}

export async function readLocalMedia(filename: string): Promise<Buffer | null> {
  const localDir = process.env.MEDIA_LOCAL_DIR ?? "./data/media";
  const safe = path.basename(filename);
  try {
    return await readFile(path.join(localDir, safe));
  } catch {
    return null;
  }
}

/** Remove unreferenced local `/media/*` assets. Remote/S3/data URLs are untouched. */
export async function removeLocalMediaUrls(urls: string[]): Promise<void> {
  if ((process.env.MEDIA_STORAGE ?? "local") !== "local") return;
  const localDir = process.env.MEDIA_LOCAL_DIR ?? "./data/media";
  const filenames = [...new Set(urls.flatMap((url) => {
    if (!url.startsWith("/media/")) return [];
    const filename = path.basename(url.slice("/media/".length));
    return filename ? [filename] : [];
  }))];
  for (const filename of filenames) {
    try {
      await unlink(path.join(localDir, filename));
      for (const [hash, cached] of seenHashes) {
        if (cached === filename) seenHashes.delete(hash);
      }
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
      if (code !== "ENOENT") console.error("[media-storage] could not remove unreferenced media");
    }
  }
}
