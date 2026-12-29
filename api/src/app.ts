import { Hono } from "hono";
import { cors } from "hono/cors";
import { ApiException } from "./lib/errors";
import { inviteMiddleware, parseCorsOrigins, trialChatLimit } from "./middleware/trial";
import { authMiddleware } from "./middleware/auth";
import { itemsRoutes } from "./routes/items";
import { topicsRoutes } from "./routes/topics";
import { mergeSessionsRoutes } from "./routes/merge-sessions";
import { mediaContentType, readLocalMedia } from "./services/media-storage";
import { isGeminiConfigured } from "./services/gemini";
import { registerStaticWeb } from "./lib/static-web";

export function createApp(env: NodeJS.ProcessEnv = process.env): Hono {
  const app = new Hono();

  app.use("*", cors({
    origin: parseCorsOrigins(env.CORS_ORIGINS),
    credentials: true,
    allowMethods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "Accept", "Origin", "X-Requested-With", "X-Invite-Code"],
  }));

  app.onError((err, c) => {
    if (err instanceof ApiException) {
      return c.json(err.toJson(), err.status as 400);
    }
    console.error(err);
    return c.json({ code: "INGEST_OTHER", message: "Internal server error" }, 500);
  });

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/media/:filename", async (c) => {
    const filename = c.req.param("filename");
    const buf = await readLocalMedia(filename);
    if (!buf) return c.notFound();
    return new Response(new Uint8Array(buf), {
      headers: { "content-type": mediaContentType(filename) },
    });
  });

  const api = new Hono();
  api.use("*", inviteMiddleware(env.INVITE_CODE));
  api.use("*", authMiddleware);
  const chatLimit = trialChatLimit(env.TRIAL_CHAT_HOURLY_LIMIT);
  api.use("/items/:id/chat", chatLimit);
  api.use("/merge-sessions/:id/revise", chatLimit);
  api.get("/capabilities", (c) => {
    return c.json({ llm: isGeminiConfigured(), ...(env.WEB_BASE_URL ? { web_base_url: env.WEB_BASE_URL } : {}) });
  });
  api.route("/items", itemsRoutes);
  api.route("/topics", topicsRoutes);
  api.route("/merge-sessions", mergeSessionsRoutes);

  app.route("/api", api);
  registerStaticWeb(app, env);

  return app;
}
