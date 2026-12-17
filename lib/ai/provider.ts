import "server-only";
import { GoogleGenAI } from "@google/genai";

export const DEFAULT_MODEL = "gemini-2.5-flash-lite";
export const PROVIDER_TIMEOUT_MS = 12_000;
export type ProviderFailureReason = "missing_key" | "local_deadline" | "sdk_timeout" | "http_status" |
  "transport" | "empty_response" | "oversized_response" | "json_parse" |
  "assessment_schema" | "assessment_evidence" | "assessment_gaps" | "unspecified";
export type ProviderTransportCode = "ETIMEDOUT" | "ECONNRESET" | "ENOTFOUND" | "EAI_AGAIN" |
  "UND_ERR_HEADERS_TIMEOUT" | "UND_ERR_CONNECT_TIMEOUT" | "UND_ERR_SOCKET";
export class ProviderError extends Error {
  constructor(readonly code: "configuration" | "timeout" | "quota" | "invalid_key" | "unsupported_model" | "unavailable" | "invalid_output",
    readonly reason: ProviderFailureReason = "unspecified", readonly httpStatus?: number,
    readonly transportCode?: ProviderTransportCode) {
    super(code); this.name = "ProviderError";
  }
}
const transportCodes = new Set<ProviderTransportCode>([
  "ETIMEDOUT", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET",
]);
function safeTransportCode(error: unknown, depth = 0): ProviderTransportCode | undefined {
  if (depth > 2 || typeof error !== "object" || error === null) return undefined;
  const value = "code" in error ? error.code : undefined;
  if (typeof value === "string" && transportCodes.has(value as ProviderTransportCode))
    return value as ProviderTransportCode;
  return "cause" in error ? safeTransportCode(error.cause, depth + 1) : undefined;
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
export interface GenerationUsage {
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export async function generateJson(request: GenerationRequest, personalKey?: string,
  model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
  observeUsage?: (usage: GenerationUsage) => void, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<unknown> {
  const apiKey = personalKey ?? process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ProviderError("configuration", "missing_key");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const client = new GoogleGenAI({ apiKey, vertexai: false,
      httpOptions: { timeout: timeoutMs, retryOptions: { attempts: 1 } } });
    const response = await Promise.race([
      client.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: JSON.stringify(request.data) }] }],
        config: { systemInstruction: request.system, responseMimeType: "application/json",
          responseJsonSchema: geminiSchema(request.schema), maxOutputTokens: request.maxOutputTokens,
          temperature: 0.2, abortSignal: controller.signal },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new ProviderError("timeout", "local_deadline")); }, timeoutMs);
      }),
    ]);
    const usage = response.usageMetadata;
    if (observeUsage && usage) {
      observeUsage({ promptTokens: usage.promptTokenCount, outputTokens: usage.candidatesTokenCount,
        totalTokens: usage.totalTokenCount });
    }
    const text = response.text;
    if (!text) throw new ProviderError("invalid_output", "empty_response");
    if (text.length > 12_000) throw new ProviderError("invalid_output", "oversized_response");
    try { return JSON.parse(text); } catch { throw new ProviderError("invalid_output", "json_parse"); }
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (controller.signal.aborted || (error instanceof Error && /abort|timeout/i.test(error.name)))
      throw new ProviderError("timeout", "sdk_timeout");
    const rawStatus = typeof error === "object" && error !== null && "status" in error ? error.status : null;
    const status = typeof rawStatus === "number" && Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599
      ? rawStatus : undefined;
    const invalidKey = status === 400 && /API_KEY_INVALID|API key not valid/i.test(String((error as Error)?.message));
    const reason = status === undefined ? "transport" : "http_status";
    if (status === 404) throw new ProviderError("unsupported_model", reason, status);
    if (invalidKey || (personalKey && (status === 401 || status === 403)))
      throw new ProviderError("invalid_key", reason, status);
    throw new ProviderError(status === 429 ? "quota" : status === 401 || status === 403 ? "configuration" : "unavailable",
      reason, status, status === undefined ? safeTransportCode(error) : undefined);
  } finally { clearTimeout(timer); }
}
