import { createHash, timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { ApiException } from "../lib/errors";

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

export function parseCorsOrigins(value: string | undefined): string[] {
  return value === undefined
    ? [...DEFAULT_CORS_ORIGINS]
    : [...new Set(value.split(",").map((origin) => origin.trim()).filter(Boolean))];
}

export function inviteMiddleware(code: string | undefined): MiddlewareHandler {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const expected = code ? digest(code) : undefined;
  return async (c, next) => {
    if (expected) {
      const matches = (value: string | undefined) =>
        value !== undefined && timingSafeEqual(digest(value), expected);
      if (!matches(c.req.header("X-Invite-Code")) && !matches(getCookie(c, "latent_invite"))) {
        throw new ApiException("INVITE_REQUIRED", "A valid invite code is required", 401);
      }
    }
    await next();
  };
}

/** One shared fixed-hour quota per app/process; attempts count even if the handler fails. */
export function trialChatLimit(value: string | undefined, now = Date.now): MiddlewareHandler {
  const parsed = Number(value ?? 0);
  const limit = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  const buckets = new Map<number, number>();
  return async (c, next) => {
    if (limit && c.req.method === "POST") {
      const hour = Math.floor(now() / 3_600_000);
      const used = buckets.get(hour) ?? 0;
      // Only the current hour is retained, so memory usage stays bounded.
      buckets.clear();
      buckets.set(hour, used);
      if (used >= limit) {
        throw new ApiException("RATE_LIMITED", "Trial chat hourly limit reached", 429);
      }
      buckets.set(hour, used + 1);
    }
    await next();
  };
}
