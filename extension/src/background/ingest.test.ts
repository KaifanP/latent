import { describe, expect, it } from "bun:test";
import { ingestItems, postCreateItem, type FetchLike } from "./ingest";
import { itemsEndpoint } from "@/shared/settings";

type Captured = { url: string; init: RequestInit };

function mockFetch(
  handler: (req: Captured) => { status: number; body?: string },
): { fetchImpl: FetchLike; calls: Captured[] } {
  const calls: Captured[] = [];
  const fetchImpl: FetchLike = async (url, init = {}) => {
    const captured = { url, init };
    calls.push(captured);
    const result = handler(captured);
    const body = result.body ?? JSON.stringify({ item: { id: "item_1" } });
    return new Response(body, { status: result.status });
  };
  return { fetchImpl, calls };
}

describe("postCreateItem", () => {
  it("POSTs {url, client_snapshot} and sets X-Invite-Code when invite is stored", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    const result = await postCreateItem({
      apiBaseUrl: "http://127.0.0.1:3000/api/",
      inviteCode: "  friend-code  ",
      url: "https://example.com/posts/a",
      snapshot: { title: "A", summary: "short", text_snapshot: "short" },
      fetchImpl,
    });

    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("http://127.0.0.1:3000/api/items");
    expect(calls[0].init.method).toBe("POST");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Invite-Code")).toBe("friend-code");
    expect(headers.get("Content-Type")).toContain("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      url: "https://example.com/posts/a",
      client_snapshot: { title: "A", summary: "short", text_snapshot: "short" },
    });
  });

  it("omits X-Invite-Code when invite is empty", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    await postCreateItem({
      apiBaseUrl: "https://trial.example/api",
      inviteCode: "  ",
      url: "https://example.com/b",
      fetchImpl,
    });
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("X-Invite-Code")).toBeNull();
    const body = JSON.parse(String(calls[0].init.body)) as { client_snapshot?: unknown };
    expect(body.client_snapshot).toBeUndefined();
  });

  it("does not invent media or keyframes on the wire", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    await postCreateItem({
      apiBaseUrl: "http://127.0.0.1:3000/api",
      url: "https://example.com/c",
      snapshot: { title: "C" },
      fetchImpl,
    });
    const body = JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("media");
    expect(body).not.toHaveProperty("keyframes");
    expect(body.client_snapshot).toEqual({ title: "C" });
  });

  it("sends an extracted thumbnail as media evidence", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    await ingestItems({
      items: [{
        id: "video_1",
        url: "https://example.com/video/1",
        title: "Video",
        snippet: "A rendered video post",
        thumbnail: "https://cdn.example.com/poster.webp",
        mediaType: "video",
      }],
      settings: { apiBaseUrl: "http://127.0.0.1:3000/api", inviteCode: "" },
      fetchImpl,
    });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.client_snapshot.media).toEqual([{
      url: "https://cdn.example.com/poster.webp",
      index: 0,
      type: "video",
    }]);
  });

  it("sends the complete physical DOM body and citation-sized blocks", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    const fullBody = [
      "Rendered paragraph one contains the complete post body.",
      "Rendered paragraph two must not be replaced by the short UI snippet.",
    ].join("\n");
    await ingestItems({
      items: [{
        id: "physical_1",
        url: "https://example.com/post/physical",
        title: "Physical post",
        snippet: "Short UI snippet",
        textSnapshot: fullBody,
        extractionMethod: "physical-dom",
        evidenceSource: "visible-dom",
      }],
      settings: { apiBaseUrl: "http://127.0.0.1:3000/api", inviteCode: "" },
      fetchImpl,
    });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.client_snapshot.summary).toBe("Short UI snippet");
    expect(body.client_snapshot.text_snapshot).toBe(fullBody);
    expect(body.client_snapshot.blocks).toEqual([{
      block_id: "physical_1-dom-1",
      text: fullBody,
    }]);
  });
});

describe("ingestItems", () => {
  it("returns a Chinese prompt when API base is missing", async () => {
    const result = await ingestItems({
      items: [{ id: "1", url: "https://example.com" }],
      settings: { apiBaseUrl: "", inviteCode: "x" },
    });
    expect(result.success).toBe(false);
    expect(result.error).toBe("MISSING_API_BASE");
  });

  it("ingests each selected item and maps ids", async () => {
    const { fetchImpl, calls } = mockFetch(() => ({ status: 201 }));
    const result = await ingestItems({
      items: [
        { id: "cand_a", url: "https://example.com/a", title: "A", snippet: "sa" },
        { id: "cand_b", url: "https://example.com/b", title: "B" },
      ],
      settings: { apiBaseUrl: "http://127.0.0.1:3000/api", inviteCode: "invite" },
      fetchImpl,
    });
    expect(result.success).toBe(true);
    expect(result.ingestedIds).toEqual(["cand_a", "cand_b"]);
    expect(calls).toHaveLength(2);
    expect(new Headers(calls[0].init.headers).get("X-Invite-Code")).toBe("invite");
  });

  it("stops on 401 invite errors", async () => {
    const { fetchImpl } = mockFetch(() => ({
      status: 401,
      body: JSON.stringify({ code: "INVITE_REQUIRED", message: "需要邀请码" }),
    }));
    const result = await ingestItems({
      items: [
        { id: "a", url: "https://example.com/a" },
        { id: "b", url: "https://example.com/b" },
      ],
      settings: { apiBaseUrl: "http://127.0.0.1:3000/api", inviteCode: "wrong" },
      fetchImpl,
    });
    expect(result.success).toBe(false);
    expect(result.error).toBe("INVITE_REQUIRED");
    expect(result.message).toContain("邀请码");
  });
});

describe("itemsEndpoint", () => {
  it("joins /items without duplicating slashes", () => {
    expect(itemsEndpoint("http://127.0.0.1:3000/api/")).toBe("http://127.0.0.1:3000/api/items");
  });
});
