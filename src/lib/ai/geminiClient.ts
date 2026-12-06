import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

export const PRIMARY_TIMEOUT_WITH_FALLBACK_MS = 18_000;
export const PRIMARY_TIMEOUT_NO_FALLBACK_MS = 25_000;

export function getPrimaryTimeoutMs(hasFallback: boolean): number {
  return hasFallback ? PRIMARY_TIMEOUT_WITH_FALLBACK_MS : PRIMARY_TIMEOUT_NO_FALLBACK_MS;
}

export type GenerateChartContent = (params: GenerateContentParameters) => Promise<{ text?: string }>;

let generateContentOverride: GenerateChartContent | undefined;

export function setGenerateChartContentForTesting(override: GenerateChartContent | undefined): void {
  generateContentOverride = override;
}

export function createGenerateChartContent(apiKey: string): GenerateChartContent {
  if (generateContentOverride) {
    return generateContentOverride;
  }

  const client = new GoogleGenAI({ apiKey });
  return (params) => client.models.generateContent(params);
}

export type ChartContentResult =
  | { ok: true; text: string | undefined }
  | { ok: false; timedOut: boolean; status?: number; recoverable: boolean };

function extractHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as { status?: unknown; statusCode?: unknown };
  if (typeof record.status === "number" && Number.isFinite(record.status)) {
    return record.status;
  }
  if (typeof record.statusCode === "number" && Number.isFinite(record.statusCode)) {
    return record.statusCode;
  }
  return undefined;
}

function classifyPrimaryError(
  err: unknown,
  timedOut: boolean,
): { status?: number; recoverable: boolean } {
  if (timedOut) {
    return { status: 504, recoverable: true };
  }
  const status = extractHttpStatus(err);
  if (status === undefined) {
    // Network errors / thrown upstream errors without an HTTP 4xx status are recoverable.
    return { status: undefined, recoverable: true };
  }
  if (status === 429 || (status >= 500 && status <= 599)) {
    return { status, recoverable: true };
  }
  return { status, recoverable: false };
}

export async function generateChartContentWithTimeout(
  generate: GenerateChartContent,
  params: GenerateContentParameters,
  timeoutMs: number,
): Promise<ChartContentResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await generate({ ...params, config: { ...params.config, abortSignal: controller.signal } });
    return { ok: true, text: response.text };
  } catch (err) {
    const timedOut = controller.signal.aborted;
    const { status, recoverable } = classifyPrimaryError(err, timedOut);
    return { ok: false, timedOut, status, recoverable };
  } finally {
    clearTimeout(timeout);
  }
}
