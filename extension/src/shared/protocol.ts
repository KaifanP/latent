import type { ExtensionSettings } from "./settings";

export type ClientSnapshot = {
  title?: string;
  summary?: string;
  text_snapshot?: string;
  media_type?: "image" | "video" | "audio" | "other";
  media?: Array<{
    url: string;
    index: number;
    type: "image" | "video" | "audio" | "other";
  }>;
  blocks?: Array<{
    block_id: string;
    text: string;
    timestamp_ms?: number;
  }>;
};

export type IngestRequestItem = {
  id: string;
  url: string;
  title?: string;
  snippet?: string;
  thumbnail?: string;
  mediaType?: "image" | "video" | "article" | "note";
  textSnapshot?: string;
  snapshotMedia?: ClientSnapshot["media"];
  extractionMethod?: "physical-dom" | "heuristic";
  evidenceSource?: "visible-dom" | "page-metadata";
};

export type PingMessage = { type: "PING" };
export type GetSettingsMessage = { type: "GET_SETTINGS" };
export type SaveSettingsMessage = {
  type: "SAVE_SETTINGS";
  settings: ExtensionSettings;
};
export type OpenStudioMessage = { type: "OPEN_STUDIO"; path?: string };
export type OpenPopupMessage = { type: "OPEN_POPUP" };
export type EnsureContentScriptMessage = { type: "ENSURE_CONTENT_SCRIPT" };
export type IngestItemsMessage = {
  type: "INGEST_ITEMS";
  items: IngestRequestItem[];
};

export type RuntimeMessage =
  | PingMessage
  | GetSettingsMessage
  | SaveSettingsMessage
  | OpenStudioMessage
  | OpenPopupMessage
  | EnsureContentScriptMessage
  | IngestItemsMessage;

export type PingResponse = { ok: true };

export type GetSettingsResponse = ExtensionSettings;

export type SaveSettingsResponse =
  | { ok: true; settings: ExtensionSettings }
  | { ok: false; error: string };

export type OpenStudioResponse = { ok: boolean; error?: string };

export type IngestItemOutcome = {
  candidateId: string;
  itemId?: string;
  outcome: "created" | "duplicate" | "failed";
  message?: string;
};

export type IngestItemsResponse = {
  success: boolean;
  /** Candidate ids accepted locally so the panel can drop them. */
  ingestedIds: string[];
  results?: IngestItemOutcome[];
  message: string;
  error?: string;
};
