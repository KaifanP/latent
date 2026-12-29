import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { api, ApiRequestError } from "./client";
import {
  clearInviteCode,
  getKnownInviteCode,
  onInviteRequired,
  setPendingInviteCode,
} from "../lib/invite";

let fetchImpl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const originalFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = (input, init) => fetchImpl(input, init);
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  clearInviteCode();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("api client invite header", () => {
  it("does not send X-Invite-Code when no code is known", async () => {
    let headers: Headers | undefined;
    fetchImpl = async (_input, init) => {
      headers = new Headers(init?.headers);
      return jsonResponse(200, { topics: [] });
    };
    await api.listTopics();
    expect(headers?.get("X-Invite-Code")).toBeNull();
    expect(headers?.has("X-Invite-Code")).toBe(false);
  });

  it("sends X-Invite-Code from a just-entered / cookie-known code", async () => {
    setPendingInviteCode("friend");
    let init: RequestInit | undefined;
    fetchImpl = async (_input, passed) => {
      init = passed;
      return jsonResponse(200, { topics: [] });
    };
    await api.listTopics();
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Invite-Code")).toBe("friend");
    expect(init?.credentials).toBe("include");
  });

  it("signals INVITE_REQUIRED and clears a bad code", async () => {
    setPendingInviteCode("wrong");
    let fired = 0;
    const stop = onInviteRequired(() => {
      fired += 1;
    });
    fetchImpl = async () =>
      jsonResponse(401, {
        code: "INVITE_REQUIRED",
        message: "A valid invite code is required",
      });
    await expect(api.listTopics()).rejects.toBeInstanceOf(ApiRequestError);
    expect(fired).toBe(1);
    expect(getKnownInviteCode()).toBeNull();
    stop();
  });
});

describe("api client item deletion", () => {
  it("preserves duplicate results and the original item for import feedback", async () => {
    fetchImpl = async () => jsonResponse(200, { duplicate: true, item: { id: "existing", status: "ready" } });
    const result = await api.createItem({ url: "https://example.com/article" });
    expect(result.duplicate).toBe(true);
    expect(result.item.id).toBe("existing");
    expect(result.item.status).toBe("ready");
  });
  it("sends DELETE and accepts an empty 204 response", async () => {
    let input: RequestInfo | URL | undefined;
    let init: RequestInit | undefined;
    fetchImpl = async (passedInput, passedInit) => {
      input = passedInput;
      init = passedInit;
      return new Response(null, { status: 204 });
    };
    await expect(api.deleteItem("item_1")).resolves.toBeUndefined();
    expect(String(input)).toEndWith("/items/item_1");
    expect(init?.method).toBe("DELETE");
  });
});
