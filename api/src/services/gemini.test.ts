import { expect, spyOn, test } from "bun:test";
import { z } from "zod";
import { generateJson, generateText, getGeminiModel, isGeminiConfigured } from "./gemini";
import { geminiResponse, mockGemini } from "../test/gemini";

test("Gemini configuration uses only the server key and defaults to the frozen model", async () => {
  let calls = 0;
  const restore = mockGemini(() => { calls++; return geminiResponse({}); });
  const previousModel = process.env.GEMINI_MODEL;
  try {
    delete process.env.GEMINI_MODEL;
    expect(getGeminiModel()).toBe("gemini-3.5-flash-lite");
    process.env.GEMINI_MODEL = "custom-model";
    expect(getGeminiModel()).toBe("custom-model");
    process.env.GEMINI_MODEL = " ";
    expect(getGeminiModel()).toBe("gemini-3.5-flash-lite");
    for (const key of [undefined, "", "  "]) {
      if (key === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = key;
      expect(isGeminiConfigured()).toBe(false);
      await expect(generateText("hello")).rejects.toMatchObject({ code: "LLM_NOT_CONFIGURED", status: 503 });
      await expect(generateJson("hello", z.object({}))).rejects.toMatchObject({ code: "LLM_NOT_CONFIGURED", status: 503 });
    }
    expect(calls).toBe(0);
  } finally {
    restore();
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  }
});

test("Gemini REST request supports text and validated JSON", async () => {
  const requests: RequestInit[] = [];
  const restore = mockGemini((init) => {
    requests.push(init);
    return geminiResponse({ answer: "Generated" });
  });
  try {
    expect(isGeminiConfigured()).toBe(true);
    expect(await generateText("question")).toBe('{"answer":"Generated"}');
    expect(await generateJson("question", z.object({ answer: z.string() }))).toEqual({ answer: "Generated" });
    expect(requests[0]!.method).toBe("POST");
    expect(requests[0]!.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(requests[0]!.headers).has("x-goog-api-key")).toBe(true);
    expect(JSON.parse(String(requests[0]!.body)).contents).toEqual([{ role: "user", parts: [{ text: "question" }] }]);
    expect(JSON.parse(String(requests[1]!.body)).generationConfig.responseMimeType).toBe("application/json");
  } finally { restore(); }
});

test("upstream failures, blocked/truncated content, and malformed JSON are hard sanitized errors", async () => {
  const responses = [
    () => new Response("provider detail", { status: 429 }),
    () => new Response("provider detail", { status: 500 }),
    () => { throw new Error("sensitive provider detail"); },
    () => new Response("not JSON"),
    () => Response.json({ candidates: [] }),
    () => Response.json({ promptFeedback: { blockReason: "SAFETY" } }),
    () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "partial" }] } }] }),
    () => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: " " }] } }] }),
    () => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "thought", thought: true }] } }] }),
    () => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{broken" }] } }] }),
    () => geminiResponse({ answer: 123 }),
  ];
  for (const response of responses) {
    const restore = mockGemini(response);
    try {
      await expect(generateJson("hello", z.object({ answer: z.string() }))).rejects.toMatchObject({
        code: "LLM_UPSTREAM", status: 502, message: "Gemini request failed or returned an invalid response",
      });
    } finally { restore(); }
  }
});

test("Gemini timeout aborts the request and returns LLM_UPSTREAM", async () => {
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const timeoutSpy = spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(5));
  const restore = mockGemini((init) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
  }));
  try {
    await expect(generateText("hello")).rejects.toMatchObject({ code: "LLM_UPSTREAM", status: 502 });
    expect(timeoutSpy).toHaveBeenCalledWith(30_000);
  } finally { timeoutSpy.mockRestore(); restore(); }
});


test("REST endpoint uses the model override without putting credentials in the URL", async () => {
  const restore = mockGemini();
  const previousModel = process.env.GEMINI_MODEL;
  let requestedUrl = "";
  globalThis.fetch = (async (url: unknown) => {
    requestedUrl = String(url);
    return geminiResponse({ answer: "ok" });
  }) as typeof fetch;
  try {
    delete process.env.GEMINI_MODEL;
    await generateText("hello");
    expect(requestedUrl).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    process.env.GEMINI_MODEL = "custom-model";
    await generateText("hello");
    expect(requestedUrl).toBe("https://generativelanguage.googleapis.com/v1beta/models/custom-model:generateContent");
  } finally {
    restore();
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  }
});
