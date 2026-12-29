import { http, HttpResponse } from "msw";
import {
  fixtureItems,
  fixtureMergeSession,
  getItemById,
} from "@/mocks/fixtures";
import {
  ITEM_SELECT_SOFT_LIMIT,
  type CompleteItemRequest,
  type CreateItemRequest,
  type PatchItemRequest,
  type PinItemRequest,
} from "@latent/contracts";

const items = [...fixtureItems];
const chatByItem = new Map<string, { id: string; role: "user" | "assistant"; content: string; created_at: string; citations?: unknown[] }[]>();

const topics = [
  { id: "topic_travel", name: "Travel", sort: 10 },
  { id: "topic_food", parent_id: "topic_travel", name: "Food", sort: 20 },
];

export const handlers = [
  http.get("/api/capabilities", () => HttpResponse.json({ llm: true })),
  http.get("/api/topics", () => HttpResponse.json({ topics })),

  http.get("/api/items", ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const newToday = url.searchParams.get("new_today") === "true";
    const topicId = url.searchParams.get("topic_id");

    let result = [...items];
    if (status && status !== "all") {
      result = result.filter((i) => i.status === status);
    }
    if (newToday) {
      result = result.filter((i) => i.is_new_today);
    }
    if (topicId) {
      result = result.filter((i) => i.topic_ids.includes(topicId) || i.pinned_topic_id === topicId);
    }
    return HttpResponse.json({ items: result });
  }),

  http.post("/api/items", async ({ request }) => {
    const body = (await request.json()) as CreateItemRequest;
    const item = {
      id: `item-${Date.now()}`,
      title: "正在解析...",
      status: "pending" as const,
      url: body.url,
      created_at: new Date().toISOString(),
      is_new_today: true,
      media: [],
      keyframes: [],
      blocks: [],
      topic_ids: [],
      tags: [],
      missing: [],
      link_status: "unknown" as const,
    };
    items.unshift(item);
    return HttpResponse.json({ item }, { status: 201 });
  }),

  http.get("/api/items/:item_id/chat", ({ params }) => {
    return HttpResponse.json({ messages: chatByItem.get(String(params.item_id)) ?? [] });
  }),

  http.get("/api/items/:item_id", ({ params }) => {
    const item =
      items.find((i) => i.id === params.item_id) ??
      getItemById(params.item_id as string);
    if (!item) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json(item);
  }),

  http.post("/api/items/:item_id/retry", ({ params }) => {
    const idx = items.findIndex((i) => i.id === params.item_id);
    if (idx < 0) return new HttpResponse(null, { status: 404 });
    items[idx] = { ...items[idx]!, status: "pending", title: "正在解析..." };
    return HttpResponse.json(items[idx]);
  }),

  http.post("/api/items/:item_id/complete", async ({ params, request }) => {
    const idx = items.findIndex((i) => i.id === params.item_id);
    if (idx < 0) return new HttpResponse(null, { status: 404 });
    const body = ((await request.json().catch(() => ({}))) ?? {}) as CompleteItemRequest;
    const current = items[idx]!;
    items[idx] = {
      ...current,
      title: body.title ?? current.title,
      summary: body.summary ?? current.summary,
      text_snapshot: body.text_snapshot ?? current.text_snapshot,
      media: body.media ?? current.media,
      missing: [],
      status: "ready",
    };
    return HttpResponse.json(items[idx]);
  }),

  http.patch("/api/items/:item_id", async ({ params, request }) => {
    const idx = items.findIndex((i) => i.id === params.item_id);
    if (idx < 0) return new HttpResponse(null, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as PatchItemRequest;
    const current = items[idx]!;
    items[idx] = {
      ...current,
      topic_ids: body.topic_ids !== undefined ? body.topic_ids : current.topic_ids,
    };
    return HttpResponse.json({ item: items[idx] });
  }),

  http.post("/api/items/:item_id/pin", async ({ params, request }) => {
    const idx = items.findIndex((i) => i.id === params.item_id);
    if (idx < 0) return new HttpResponse(null, { status: 404 });
    const body = (await request.json()) as PinItemRequest;
    items[idx] = { ...items[idx]!, pinned_topic_id: body.topic_id };
    return HttpResponse.json({ item: items[idx] });
  }),

  http.post("/api/items/:item_id/unpin", async ({ params }) => {
    const idx = items.findIndex((i) => i.id === params.item_id);
    if (idx < 0) return new HttpResponse(null, { status: 404 });
    items[idx] = { ...items[idx]!, pinned_topic_id: undefined };
    return HttpResponse.json({ item: items[idx] });
  }),

  http.post("/api/items/:item_id/chat", async ({ params, request }) => {
    const { message } = (await request.json()) as { message: string };
    const itemId = String(params.item_id);
    const history = chatByItem.get(itemId) ?? [];
    const now = new Date().toISOString();
    history.push({
      id: `msg-user-${Date.now()}`,
      role: "user",
      content: message,
      created_at: now,
    });
    const reply = "收到，我会根据原文内容继续为你整理细节。";
    history.push({
      id: `msg-assistant-${Date.now()}`,
      role: "assistant",
      content: reply,
      created_at: now,
      citations: [],
    });
    chatByItem.set(itemId, history);
    return HttpResponse.json({ reply, citations: [] });
  }),

  http.post("/api/merge-sessions", async ({ request }) => {
    const body = (await request.json()) as { item_ids: string[] };
    const warnings =
      body.item_ids.length > ITEM_SELECT_SOFT_LIMIT
        ? [{ code: "ITEM_LIMIT" as const, message: `已超过建议条数 ${ITEM_SELECT_SOFT_LIMIT}，仍可继续` }]
        : undefined;
    return HttpResponse.json(
      {
        session: {
          ...fixtureMergeSession,
          item_ids: body.item_ids,
          warnings,
        },
        warnings,
      },
      { status: 201 },
    );
  }),

  http.get("/api/merge-sessions/:session_id", () => {
    return HttpResponse.json({ session: fixtureMergeSession });
  }),

  http.post("/api/merge-sessions/:session_id/revise", async ({ request }) => {
    const body = (await request.json()) as { message: string };
    return HttpResponse.json({
      session: {
        ...fixtureMergeSession,
        draft: {
          ...fixtureMergeSession.draft!,
          title: `${fixtureMergeSession.draft?.title}（已修订）`,
        },
        messages: [
          {
            id: "msg-rev-1",
            role: "user" as const,
            content: body.message,
            created_at: new Date().toISOString(),
          },
        ],
      },
    });
  }),
];
