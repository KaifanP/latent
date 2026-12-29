import { GEMINI_MODEL_ID } from "@latent/contracts";
import { z } from "zod";
import { llmNotConfigured, llmUpstream } from "../lib/errors";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || GEMINI_MODEL_ID;
}

const responseSchema = z.object({
  candidates: z.array(z.object({
    finishReason: z.literal("STOP"),
    content: z.object({ parts: z.array(z.object({
      text: z.string().optional(),
      thought: z.boolean().optional(),
    })) }),
  })).min(1),
});

/** REST generateContent; credentials and upstream errors never leave this boundary. */
export async function generateText(prompt: string, json = false): Promise<string> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw llmNotConfigured();
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(getGeminiModel())}:generateContent`,
      {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: json ? "application/json" : "text/plain" },
        }),
      },
    );
    if (!response.ok) throw llmUpstream();
    const result = responseSchema.parse(await response.json());
    const text = result.candidates[0]!.content.parts
      .filter((part) => !part.thought).map((part) => part.text ?? "").join("").trim();
    if (!text) throw llmUpstream();
    return text;
  } catch {
    // Never propagate fetch errors, provider payloads, or validation input.
    throw llmUpstream();
  }
}

export async function generateJson<T>(prompt: string, schema: z.ZodType<T>): Promise<T> {
  const text = await generateText(prompt, true);
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw llmUpstream();
  }
}
