import { chartResponseJsonSchema, chartSystemPrompt } from "@/lib/ai/chartPrompt";

export interface FallbackProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type FallbackContentResult =
  | { ok: true; text: string }
  | { ok: false; timedOut: boolean };

export function getFallbackProviderConfig(): FallbackProviderConfig | null {
  const baseUrl = process.env.AI_TEXT_FALLBACK_BASE_URL?.trim();
  const apiKey = process.env.AI_TEXT_FALLBACK_API_KEY?.trim();
  if (!baseUrl || !apiKey) {
    return null;
  }
  const model = process.env.AI_TEXT_FALLBACK_MODEL?.trim() || "gemini-3.1-flash-lite";
  return { baseUrl, apiKey, model };
}

function buildChatCompletionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

function extractMessageContent(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: unknown })?.message;
  if (!message || typeof message !== "object") return null;
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : ""))
      .join("");
  }
  return null;
}

async function postChatCompletion(
  url: string,
  apiKey: string,
  model: string,
  mimeType: string,
  base64Image: string,
  useJsonSchema: boolean,
  signal: AbortSignal,
): Promise<Response> {
  const responseFormat = useJsonSchema
    ? {
        type: "json_schema",
        json_schema: {
          name: "chart_semantic_data",
          strict: true,
          schema: chartResponseJsonSchema,
        },
      }
    : { type: "json_object" };

  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: chartSystemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: "Extract the chart semantics from this image." },
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${base64Image}` },
            },
          ],
        },
      ],
      response_format: responseFormat,
    }),
    signal,
  });
}

export async function generateChartContentViaFallback(
  config: FallbackProviderConfig,
  mimeType: string,
  base64Image: string,
  timeoutMs: number,
): Promise<FallbackContentResult> {
  const url = buildChatCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response = await postChatCompletion(
      url,
      config.apiKey,
      config.model,
      mimeType,
      base64Image,
      true,
      controller.signal,
    );

    // If the OpenAI-compatible endpoint rejects json_schema, fall back once to json_object.
    if (response.status === 400) {
      response = await postChatCompletion(
        url,
        config.apiKey,
        config.model,
        mimeType,
        base64Image,
        false,
        controller.signal,
      );
    }

    if (!response.ok) {
      return { ok: false, timedOut: false };
    }

    const json = (await response.json()) as unknown;
    const text = extractMessageContent(json);
    if (text === null) {
      return { ok: false, timedOut: false };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, timedOut: controller.signal.aborted };
  } finally {
    clearTimeout(timeout);
  }
}
