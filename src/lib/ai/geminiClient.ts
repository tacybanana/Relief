import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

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

export type ChartContentResult = { ok: true; text: string | undefined } | { ok: false; timedOut: boolean };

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
  } catch {
    return { ok: false, timedOut: controller.signal.aborted };
  } finally {
    clearTimeout(timeout);
  }
}
