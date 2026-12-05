import "server-only";
import { GoogleGenAI } from "@google/genai";

export const DEFAULT_MODEL = "gemini-2.5-flash-lite";
export const PROVIDER_TIMEOUT_MS = 12_000;
export class ProviderError extends Error {
  constructor(readonly code: "configuration" | "timeout" | "quota" | "invalid_key" | "unsupported_model" | "unavailable" | "invalid_output") {
    super(code); this.name = "ProviderError";
  }
}
export interface GenerationRequest {
  system: string;
  data: unknown;
  schema: unknown;
  maxOutputTokens: number;
}

// Preserve the existing Zod contract while expressing literal discriminators
// with the enum keyword supported by Gemini's JSON Schema subset.
function geminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (typeof schema !== "object" || schema === null) return schema;
  return Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "$schema")
    .map(([key, value]) => key === "const" ? ["enum", [value]] : [key, geminiSchema(value)]));
}

// One attempt per stage: caller-controlled retries cannot accidentally multiply
// free-tier quota usage through SDK retry defaults. Never log raw provider errors.
export async function generateJson(request: GenerationRequest, personalKey?: string): Promise<unknown> {
  const apiKey = personalKey ?? process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ProviderError("configuration");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const client = new GoogleGenAI({ apiKey, vertexai: false,
      httpOptions: { timeout: PROVIDER_TIMEOUT_MS, retryOptions: { attempts: 1 } } });
    const response = await Promise.race([
      client.models.generateContent({
        model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
        contents: [{ role: "user", parts: [{ text: JSON.stringify(request.data) }] }],
        config: { systemInstruction: request.system, responseMimeType: "application/json",
          responseJsonSchema: geminiSchema(request.schema), maxOutputTokens: request.maxOutputTokens,
          temperature: 0.2, abortSignal: controller.signal },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new ProviderError("timeout")); }, PROVIDER_TIMEOUT_MS);
      }),
    ]);
    const text = response.text;
    if (!text || text.length > 12_000) throw new ProviderError("invalid_output");
    try { return JSON.parse(text); } catch { throw new ProviderError("invalid_output"); }
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (controller.signal.aborted || (error instanceof Error && /abort|timeout/i.test(error.name)))
      throw new ProviderError("timeout");
    const status = typeof error === "object" && error !== null && "status" in error ? error.status : null;
    const invalidKey = status === 400 && /API_KEY_INVALID|API key not valid/i.test(String((error as Error)?.message));
    if (status === 404) throw new ProviderError("unsupported_model");
    if (invalidKey || (personalKey && (status === 401 || status === 403))) throw new ProviderError("invalid_key");
    throw new ProviderError(status === 429 ? "quota" : status === 401 || status === 403 ? "configuration" : "unavailable");
  } finally { clearTimeout(timer); }
}
