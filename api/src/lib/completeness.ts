import type {
  Block,
  IngestErrorCode,
  ItemStatus,
  Keyframe,
  MediaItem,
  MediaType,
  MissingKind,
} from "@latent/contracts";

export function isVideoLike(input: {
  mediaType?: MediaType | string | null;
  media?: MediaItem[];
  keyframes?: Keyframe[];
}): boolean {
  if (input.mediaType === "video") return true;
  if (input.media?.some((m) => m.type === "video")) return true;
  if ((input.keyframes?.length ?? 0) > 0) return true;
  return false;
}

export function isJumpableBlock(block: Block): boolean {
  return Boolean(block.text?.trim()) && block.timestamp_ms != null;
}

export function bodyText(input: {
  textSnapshot?: string | null;
  blocks?: Block[];
}): string {
  const snapshot = input.textSnapshot?.replace(/\s+/g, " ").trim() ?? "";
  if (snapshot) return snapshot;
  return (input.blocks ?? [])
    .map((block) => block.text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function computeMissing(input: {
  mediaType?: MediaType | string | null;
  title?: string | null;
  textSnapshot?: string | null;
  media: MediaItem[];
  summary?: string | null;
  keyframes: Keyframe[];
  blocks: Block[];
}): MissingKind[] {
  const video = isVideoLike(input);
  const missing: MissingKind[] = [];
  if (video) {
    if (!input.summary?.trim()) missing.push("summary");
    if (!input.media.length) missing.push("media_sequence");
    const hasKeyframe = input.keyframes.length > 0;
    const hasJumpable = input.blocks.some(isJumpableBlock);
    if (!hasKeyframe && !hasJumpable) {
      if (!hasKeyframe) missing.push("keyframes");
      if (!hasJumpable) missing.push("transcript_blocks");
    }
    return missing;
  }

  // Image posts are the only non-video type that require media.
  // A caption counts as the readable text, but it does not replace the images.
  if (input.mediaType === "image") {
    if (!input.summary?.trim() && !bodyText(input)) missing.push("summary");
    if (!input.media.length) missing.push("media_sequence");
    return missing;
  }

  // Ordinary pages are ready once a title and a body exist. A missing hero
  // image must not leave an otherwise readable article stuck at partial.
  if (!bodyText(input)) missing.push("body");
  if (!input.title?.trim()) missing.push("summary");
  return missing;
}

export function deriveStatus(
  missing: MissingKind[],
  failedError?: IngestErrorCode,
): ItemStatus {
  if (failedError) return "failed";
  if (!missing.length) return "ready";
  return "partial";
}

export function snapshotCompleteness(
  missing: MissingKind[],
  video: boolean,
): number {
  const total = video ? 3 : 2;
  return Math.max(0, Math.min(1, (total - missing.length) / total));
}

function resolvedMediaType(input: {
  mediaType?: MediaType | string | null;
  media: MediaItem[];
  textSnapshot?: string | null;
  blocks: Block[];
  keyframes: Keyframe[];
}): MediaType {
  if (isVideoLike(input)) return "video";
  if (
    input.mediaType === "image" ||
    input.mediaType === "audio" ||
    input.mediaType === "other"
  ) {
    return input.mediaType;
  }
  if (!bodyText(input) && input.media.some((item) => item.type === "image")) return "image";
  return "other";
}

export function evaluateCompleteness(input: {
  mediaType?: MediaType | string | null;
  title?: string | null;
  textSnapshot?: string | null;
  media: MediaItem[];
  summary?: string | null;
  keyframes: Keyframe[];
  blocks: Block[];
  failedError?: IngestErrorCode;
}): {
  missing: MissingKind[];
  status: ItemStatus;
  snapshotCompleteness: number;
  mediaType: MediaType;
} {
  const mediaType = resolvedMediaType(input);
  const missing = computeMissing({ ...input, mediaType });
  return {
    missing,
    status: deriveStatus(missing, input.failedError),
    snapshotCompleteness: snapshotCompleteness(missing, mediaType === "video"),
    mediaType,
  };
}
