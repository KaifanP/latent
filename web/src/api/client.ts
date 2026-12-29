import type {
  ChatHistoryResponse,
  ChatRequest,
  ChatResponse,
  Capabilities,
  CompleteItemRequest,
  CreateItemRequest,
  CreateItemResponse,
  CreateMergeSessionRequest,
  CreateMergeSessionResponse,
  GetMergeSessionResponse,
  Item,
  ListItemsQuery,
  ListItemsResponse,
  ListTopicsResponse,
  PatchItemRequest,
  PatchItemResponse,
  PinItemRequest,
  PinItemResponse,
  ReviseMergeSessionRequest,
  ReviseMergeSessionResponse,
  UnpinItemRequest,
} from "@latent/contracts";
import {
  getKnownInviteCode,
  INVITE_HEADER_NAME,
  signalInviteRequired,
} from "../lib/invite";

const baseUrl =
  import.meta.env.VITE_API_BASE_URL && import.meta.env.VITE_API_BASE_URL.length > 0
    ? import.meta.env.VITE_API_BASE_URL
    : "/api";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
    readonly code?: string,
    readonly bodyMessage?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function buildHeaders(init?: RequestInit): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      headers.set(key, value);
    });
  }
  const invite = getKnownInviteCode();
  if (invite && !headers.has(INVITE_HEADER_NAME)) {
    headers.set(INVITE_HEADER_NAME, invite);
  }
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: init?.credentials ?? "include",
    headers: buildHeaders(init),
  });
  if (!res.ok) {
    let code: string | undefined;
    let bodyMessage: string | undefined;
    try {
      const errBody = await res.json();
      if (errBody && typeof errBody === "object") {
        code =
          typeof errBody.code === "string"
            ? errBody.code
            : typeof errBody.error?.code === "string"
              ? errBody.error.code
              : typeof errBody.error === "string" && errBody.error === "INVITE_REQUIRED"
                ? "INVITE_REQUIRED"
                : undefined;
        bodyMessage =
          typeof errBody.message === "string"
            ? errBody.message
            : typeof errBody.detail === "string"
              ? errBody.detail
              : typeof errBody.error === "string"
                ? errBody.error
                : typeof errBody.error?.message === "string"
                  ? errBody.error.message
                  : undefined;
      }
    } catch {
      // ignore
    }
    if (
      code === "INVITE_REQUIRED" ||
      (res.status === 401 && /invite/i.test(bodyMessage ?? "")) ||
      (res.status === 401 && !code && !getKnownInviteCode())
    ) {
      code = code ?? "INVITE_REQUIRED";
      signalInviteRequired();
    }
    const msg = bodyMessage ? `API ${res.status}: ${bodyMessage}` : `API ${res.status}: ${path}`;
    throw new ApiRequestError(msg, res.status, path, code, bodyMessage);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  listItems(params: ListItemsQuery = {}) {
    const q = new URLSearchParams();
    if (params.status) q.set("status", params.status);
    if (params.topic_id) q.set("topic_id", params.topic_id);
    if (params.new_today) q.set("new_today", "true");
    const qs = q.toString();
    return request<ListItemsResponse>(`/items${qs ? `?${qs}` : ""}`);
  },

  listTopics() {
    return request<ListTopicsResponse>("/topics");
  },

  getCapabilities() {
    return request<Capabilities>("/capabilities");
  },

  createItem(body: CreateItemRequest) {
    return request<CreateItemResponse>("/items", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getItem(item_id: string) {
    return request<Item>(`/items/${item_id}`);
  },

  deleteItem(item_id: string) {
    return request<void>(`/items/${item_id}`, { method: "DELETE" });
  },

  retryItem(item_id: string) {
    return request<Item>(`/items/${item_id}/retry`, { method: "POST" });
  },

  completeItem(item_id: string, body: CompleteItemRequest) {
    return request<Item>(`/items/${item_id}/complete`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  patchItem(item_id: string, body: PatchItemRequest) {
    return request<PatchItemResponse>(`/items/${item_id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },

  pinItem(item_id: string, body: PinItemRequest) {
    return request<PinItemResponse>(`/items/${item_id}/pin`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  unpinItem(item_id: string, body?: UnpinItemRequest) {
    return request<PinItemResponse>(`/items/${item_id}/unpin`, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  listChatMessages(item_id: string) {
    return request<ChatHistoryResponse>(`/items/${item_id}/chat`);
  },

  postChatMessage(item_id: string, body: ChatRequest) {
    return request<ChatResponse>(`/items/${item_id}/chat`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  createMergeSession(item_ids: string[]) {
    const body: CreateMergeSessionRequest = { item_ids };
    return request<CreateMergeSessionResponse>("/merge-sessions", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getMergeSession(session_id: string) {
    return request<GetMergeSessionResponse>(`/merge-sessions/${session_id}`);
  },

  reviseMergeSession(session_id: string, message: string) {
    const body: ReviseMergeSessionRequest = { message };
    return request<ReviseMergeSessionResponse>(`/merge-sessions/${session_id}/revise`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};
