/**
 * @latent/contracts — TypeScript types for Latent (拾映) local MVP.
 * Owner: Miles. Keep OpenAPI, Zod, backend, and latent-web packages in sync.
 *
 * LLM freeze: Google Gemini, model ALWAYS `gemini-3.5-flash-lite`.
 * Server env `GEMINI_API_KEY`. Missing key → hard ApiError on chat/revise
 * (never silent stub success). Topic auto-classify records failure on Item instead.
 * Ingest failure: user pastes link + POST /items/{id}/complete; no login crawling.
 */

/**
 * Soft limit for multi-select / merge `item_ids` (in scope).
 * Exceeding 20 is allowed; UI shows a yellow warning — not a hard block.
 * Server may echo `ITEM_LIMIT` in `warnings[]`; do not reject solely for count.
 */
export const ITEM_SELECT_SOFT_LIMIT = 20 as const;

/** Frozen Gemini model id. Runtime must use this exact id; no provider/model swap. */
export const GEMINI_MODEL_ID = "gemini-3.5-flash-lite" as const;

export type MediaType = "image" | "video" | "audio" | "other";

export type ItemStatus = "pending" | "ready" | "partial" | "failed";

/** Independent of ItemStatus — whether the original link is still usable. */
export type LinkStatus = "ok" | "expired" | "unknown";

export type MissingKind =
  | "media_sequence"
  | "summary"
  | "keyframes"
  | "transcript_blocks"
  /** Ordinary page is missing readable body text. Image posts do not use this. */
  | "body";

export type IngestErrorCode =
  | "anti_bot"
  | "timeout"
  | "login_required"
  | "other";

/**
 * Async topic auto-classification (topics are not travel-only).
 * Trigger (server-side, async — not part of the ingest HTTP response contract):
 * - after ingest reaches `ready`
 * - after successful POST /items/{id}/complete that yields ready/partial usable content
 * Client discovers via GET item / list (poll). Webhook is out of scope this PR.
 * Missing GEMINI_API_KEY: status=failed, error=LLM_NOT_CONFIGURED; do not invent
 * topics; ingest/complete itself can still succeed. AI may create new Topic rows.
 */
export type TopicClassificationStatus = "pending" | "ready" | "failed" | "skipped";

/** Classification-only error stored on Item; not a hard ingest ApiError. */
export type TopicClassificationError =
  | "LLM_NOT_CONFIGURED"
  | "LLM_UPSTREAM"
  | "other";

export type ApiErrorCode =
  | "INVITE_REQUIRED"
  | "RATE_LIMITED"
  | "INGEST_ANTI_BOT"
  | "INGEST_TIMEOUT"
  | "INGEST_LOGIN_REQUIRED"
  | "INGEST_OTHER"
  | "ITEM_LIMIT" // soft-warning code only — not a hard HTTP error for over-limit selection
  | "LINK_EXPIRED"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  /** GEMINI_API_KEY missing / LLM disabled. Hard error on chat + merge revise. */
  | "LLM_NOT_CONFIGURED"
  /** Gemini call failed / timeout / bad response. Hard error on chat + merge revise. */
  | "LLM_UPSTREAM";

export type ChatRole = "user" | "assistant";

export interface MediaItem {
  url: string;
  index: number;
  width?: number;
  height?: number;
  type: MediaType;
  content_hash?: string;
}

export interface Keyframe {
  url: string;
  timestamp_ms: number;
}

export interface Block {
  /** Stable id for citations / transcript alignment. */
  block_id: string;
  text: string;
  timestamp_ms?: number;
}

export interface Item {
  id: string;
  url?: string;
  title?: string;
  summary?: string;
  text_snapshot?: string;
  notes?: string;
  media_type?: MediaType;
  /** Ordered album — never cover-only. */
  media: MediaItem[];
  /** Separate from media[]. */
  keyframes: Keyframe[];
  /** Stable block_id for citations. */
  blocks: Block[];
  /** Drives partial ingest UX. */
  missing: MissingKind[];
  status: ItemStatus;
  link_status: LinkStatus;
  /**
   * Assigned topics (not travel-only). AI may set after classify; user PATCH /items/{id}
   * `topic_ids` overwrites. Do not invent topics when GEMINI_API_KEY is missing.
   */
  topic_ids: string[];
  /**
   * Async auto-classify after ingest `ready` or successful complete with usable content.
   * Client polls GET item / list. Missing key → failed + LLM_NOT_CONFIGURED; ingest still ok.
   */
  topic_classification_status?: TopicClassificationStatus;
  /** 0–1; optional, typically when status is ready. */
  topic_classification_confidence?: number;
  topic_classification_error?: TopicClassificationError;
  tags: string[];
  thread_id?: string;
  ingest_error?: IngestErrorCode;
  /** Prefer missing[] when both could apply. */
  snapshot_completeness?: number;
  created_at?: string;
  updated_at?: string;
  /** Badge: item first appeared today (今日新进). Filter/badge only — no dedicated page. */
  is_new_today?: boolean;
  /** When set, memo item (e.g. from merge) is pinned to this topic (钉回主题). */
  pinned_topic_id?: string;
  /** Reserved for multi-user; single-user session this version. */
  user_id?: string;
}

/** Topics are not travel-only. AI auto-classify may create rows. */
export interface Topic {
  id: string;
  parent_id?: string;
  name: string;
  sort: number;
}

export interface Thread {
  id: string;
  item_id?: string;
  merge_session_id?: string;
  created_at?: string;
}

/** Citations must reference item + block; never invent shapes. */
export interface Citation {
  item_id: string;
  block_id: string;
  timestamp_ms?: number;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  created_at: string;
  citations?: Citation[];
}

export interface MergeDraftEntry {
  time: string;
  title: string;
  description: string;
  item_id?: string;
}

export interface MergeDraftDay {
  title: string;
  entries: MergeDraftEntry[];
}

/** General organizer blocks. Not a travel itinerary. */
export type MergeSectionKind =
  | "theme"
  | "commonality"
  | "difference"
  | "action"
  | "source";

export interface MergeDraftSection {
  kind: MergeSectionKind;
  heading: string;
  body: string;
  item_ids?: string[];
}

export interface MergeDraft {
  title: string;
  sections: MergeDraftSection[];
  /**
   * Legacy itinerary rows already stored before drafts became sections.
   * New drafts omit this. Revise converts it and does not write it back.
   */
  days?: MergeDraftDay[];
}

export interface MergeSession {
  id: string;
  /** At least 2; soft limit ITEM_SELECT_SOFT_LIMIT (20) — no hard max. */
  item_ids: string[];
  thread_id?: string;
  created_at?: string;
  updated_at?: string;
  draft?: MergeDraft;
  messages?: ChatMessage[];
  warnings?: ApiWarning[];
}

/** Non-fatal contract warnings (e.g. multi-select over soft limit). */
export type ApiWarningCode = "ITEM_LIMIT";

export interface ApiWarning {
  code: ApiWarningCode;
  message: string;
}

export interface ClientSnapshot {
  title?: string;
  summary?: string;
  text_snapshot?: string;
  /** Hint from the page. `image` keeps a post partial until pictures exist. */
  media_type?: MediaType;
  media?: MediaItem[];
  keyframes?: Keyframe[];
  blocks?: Block[];
}

export interface CreateItemRequest {
  url: string;
  raw_html?: string;
  manual_text?: string;
  client_snapshot?: ClientSnapshot;
}

export interface CreateItemResponse {
  item: Item;
  /** True when this URL was already saved. `item` is the existing row, not a new ingest. */
  duplicate?: boolean;
}

/** Public ability flags. Never includes secrets. */
export interface Capabilities {
  web_base_url?: string;
  /** False when GEMINI_API_KEY is missing. Chat and merge revise cannot run. */
  llm: boolean;
}

export interface ListItemsQuery {
  status?: ItemStatus;
  topic_id?: string;
  /** When true, only items that qualify for 今日新进 (badge/filter; not a separate page). */
  new_today?: boolean;
}

export interface ListItemsResponse {
  items: Item[];
}

export interface CompleteItemRequest {
  title?: string;
  summary?: string;
  text_snapshot?: string;
  notes?: string;
  media?: MediaItem[];
  keyframes?: Keyframe[];
  blocks?: Block[];
}

/**
 * PATCH /items/{id} — user reclassification write-back (smallest additive).
 * Optional `topic_ids` overwrites assigned topics. Distinct from pin/unpin.
 */
export interface PatchItemRequest {
  topic_ids?: string[];
}

export interface PatchItemResponse {
  item: Item;
}

export interface ChatRequest {
  message: string;
}

/**
 * Successful LLM chat (Gemini `gemini-3.5-flash-lite`).
 * On LLM_NOT_CONFIGURED / LLM_UPSTREAM the API returns ApiError (4xx/5xx),
 * never a fake reply or silent stub success. Citation shape unchanged.
 */
export interface ChatResponse {
  reply: string;
  citations: Citation[];
}

export interface ChatHistoryResponse {
  messages: ChatMessage[];
}

export interface CreateMergeSessionRequest {
  /** Min 2; > ITEM_SELECT_SOFT_LIMIT allowed — expect UI yellow warning + optional `warnings[]`. */
  item_ids: string[];
}

export interface CreateMergeSessionResponse {
  session: MergeSession;
  warnings?: ApiWarning[];
}

export interface GetMergeSessionResponse {
  session: MergeSession;
}

export interface ReviseMergeSessionRequest {
  message: string;
}

/**
 * Successful LLM merge revise (Gemini `gemini-3.5-flash-lite`).
 * On LLM_NOT_CONFIGURED / LLM_UPSTREAM the API returns ApiError (4xx/5xx),
 * never a fake draft/reply or silent stub success.
 */
export interface ReviseMergeSessionResponse {
  session: MergeSession;
}

/** Pin memo item to a topic (钉回主题). */
export interface PinItemRequest {
  topic_id: string;
}

/** Unpin; omit `topic_id` when only one pin is possible. */
export interface UnpinItemRequest {
  topic_id?: string;
}

export interface PinItemResponse {
  item: Item;
}

export interface ListTopicsResponse {
  topics: Topic[];
}

export interface ApiError {
  code: ApiErrorCode;
  message: string;
}
