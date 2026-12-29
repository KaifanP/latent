import { expect, test } from "bun:test";
import { Hono } from "hono";
import { createApp } from "../app";
import { ApiException } from "../lib/errors";
import { parseCorsOrigins, trialChatLimit } from "./trial";

// Unknown API paths exercise the real middleware stack without needing a database.
test("invite is optional when unset/empty and gates every API path when enabled", async () => {
  for (const code of [undefined, ""]) {
    expect((await createApp({ INVITE_CODE: code }).request("/api/unknown")).status).toBe(404);
  }
  const app = createApp({ INVITE_CODE: "friend" });
  for (const headers of [{}, { "X-Invite-Code": "wrong" }, { Cookie: "latent_invite=wrong" }] as Record<string, string>[]) {
    const response = await app.request("/api/unknown", { headers });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ code: "INVITE_REQUIRED", message: "A valid invite code is required" });
  }
  for (const headers of [
    { "X-Invite-Code": "friend" },
    { Cookie: "other=x; latent_invite=friend" },
    { "X-Invite-Code": "wrong", Cookie: "latent_invite=friend" },
  ] as Record<string, string>[]) {
    expect((await app.request("/api/unknown", { headers })).status).toBe(404);
  }
  const health = await app.request("/health");
  expect(health.status).toBe(200);
  expect(await health.json()).toEqual({ ok: true });
});

test("CORS defaults, configured origins, credentials and invite preflight", async () => {
  expect(parseCorsOrigins(undefined)).toEqual([
    "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173",
  ]);
  expect(parseCorsOrigins(" https://trial.example , , https://trial.example, https://other.example "))
    .toEqual(["https://trial.example", "https://other.example"]);
  expect(parseCorsOrigins("")).toEqual([]);
  const app = createApp({ INVITE_CODE: "friend", CORS_ORIGINS: "https://trial.example" });
  const response = await app.request("/api/items", {
    method: "OPTIONS",
    headers: { Origin: "https://trial.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "X-Invite-Code" },
  });
  expect(response.status).toBe(204);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://trial.example");
  expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  expect(response.headers.get("Access-Control-Allow-Headers")).toContain("X-Invite-Code");
  const denied = await app.request("/api/items", { headers: { Origin: "https://trial.example" } });
  expect(denied.status).toBe(401);
  expect(denied.headers.get("Access-Control-Allow-Origin")).toBe("https://trial.example");
  const unlisted = await app.request("/health", { headers: { Origin: "http://localhost:5173" } });
  expect(unlisted.headers.get("Access-Control-Allow-Origin")).toBeNull();
});

test("real app shares chat/revise quota, counts only POST, and rejects invites before counting", async () => {
  const app = createApp({ INVITE_CODE: "friend", TRIAL_CHAT_HOURLY_LIMIT: "1" });
  expect((await app.request("/api/items/a/chat", { method: "POST" })).status).toBe(401);
  const headers = { "X-Invite-Code": "friend" };
  // Invalid bodies are rejected before any database access and still consume an attempt.
  expect((await app.request("/api/items/a/chat", { method: "POST", headers, body: "{}" })).status).toBe(400);
  const limited = await app.request("/api/merge-sessions/b/revise", { method: "POST", headers, body: "{}" });
  expect(limited.status).toBe(429);
  expect((await limited.json()).code).toBe("RATE_LIMITED");
  expect((await app.request("/api/unknown", { method: "POST", headers })).status).toBe(404);
  expect((await app.request("/health")).status).toBe(200);
});

test("quota resets each hour and disabled limits and GET requests do not count", async () => {
  for (const limit of [undefined, "0", "2"]) {
    let time = 0;
    const app = new Hono();
    app.onError((error, c) => c.json((error as ApiException).toJson(), (error as ApiException).status as 429));
    app.use("*", trialChatLimit(limit, () => time));
    app.all("*", (c) => c.json({ ok: true }));
    for (let i = 0; i < 3; i++) expect((await app.request("/", { method: "GET" })).status).toBe(200);
    for (let i = 0; i < 2; i++) expect((await app.request("/", { method: "POST" })).status).toBe(200);
    expect((await app.request("/", { method: "POST" })).status).toBe(limit === "2" ? 429 : 200);
    time = 3_600_000;
    expect((await app.request("/", { method: "POST" })).status).toBe(200);
  }
});
