import type { Context, Next } from "hono";
import { ApiException } from "../lib/errors";

const DEFAULT_USER_ID = "default-user";

export function getUserId(c: Context): string {
  return c.get("userId") as string;
}

/** Optional JWT: when JWT_SECRET is set, require Authorization Bearer (MVP accepts any token). */
export async function authMiddleware(c: Context, next: Next): Promise<void> {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    c.set("userId", DEFAULT_USER_ID);
    await next();
    return;
  }

  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new ApiException("UNAUTHORIZED", "Missing or invalid authorization", 401);
  }

  c.set("userId", DEFAULT_USER_ID);
  await next();
}
