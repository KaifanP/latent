/**
 * Latent (拾映) Candidate & Ingest Types
 * Content script candidate extraction and ingestion contracts.
 */

export type CandidateMediaType = "image" | "video" | "article" | "note";

export type CandidateEvidenceSource = "visible-dom" | "page-metadata";

export interface CandidateSnapshotMedia {
  url: string;
  index: number;
  type: "image" | "video" | "audio" | "other";
}

export interface CandidateItem {
  id: string;
  title: string;
  url: string;
  snippet?: string;
  thumbnail?: string;
  source?: string;
  mediaType?: CandidateMediaType;
  author?: string;
  /** Full post body captured from the rendered page; never comments/navigation. */
  textSnapshot?: string;
  publishedAt?: string;
  platform?: string;
  kind?: string;
  targetUrl?: string;
  extractionMethod?: "physical-dom" | "heuristic";
  evidenceSource?: CandidateEvidenceSource;
  snapshotMedia?: CandidateSnapshotMedia[];
  detectedAt?: string;
}

export type IngestStatus = "idle" | "loading" | "success" | "error";

export interface IngestItemOutcome {
  candidateId: string;
  itemId?: string;
  outcome: "created" | "duplicate" | "failed";
  message?: string;
}

export interface IngestResult {
  success: boolean;
  ingestedIds: string[];
  results?: IngestItemOutcome[];
  message: string;
  error?: string;
}

export interface IngestPayload {
  ids: string[];
  items: CandidateItem[];
}

export type CandidateEventListener = (candidates: CandidateItem[]) => void;
export type IngestEventListener = (result: IngestResult) => void;
