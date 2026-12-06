import { createPartFromBase64 } from "@google/genai";
import { chartResponseJsonSchema, chartSystemPrompt } from "@/lib/ai/chartPrompt";
import { chartSemanticError } from "@/lib/ai/chartSemantics";
import {
  createGenerateChartContent,
  generateChartContentWithTimeout,
  getPrimaryTimeoutMs,
} from "@/lib/ai/geminiClient";
import {
  generateChartContentViaFallback,
  getFallbackProviderConfig,
} from "@/lib/ai/openaiFallback";
import { MAX_IMAGE_BYTES, validateChartImage } from "@/lib/ai/validateChartImage";
import { chartSemanticDataSchema } from "@/types/tactile";

// Vercel Hobby allows a 300s default and maximum duration:
// https://vercel.com/docs/functions/limitations#max-duration
export const maxDuration = 30;

const FALLBACK_MIN_TIMEOUT_MS = 4_000;
const FALLBACK_MAX_TIMEOUT_MS = 10_000;
const TOTAL_BUDGET_MS = 28_000;

// A 4 MiB image arrives inside a multipart envelope, so allow framing overhead
// before the exact 4 MiB file check runs after parsing.
const MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + 64 * 1024;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: "The image must be at most 4 MB (4,194,304 bytes)." }, { status: 413 });
  }

  let image: FormDataEntryValue | null;
  try {
    image = (await request.formData()).get("image");
  } catch {
    return Response.json({ error: "Expected multipart form data with an image file." }, { status: 400 });
  }

  if (!(image instanceof File)) {
    return Response.json({ error: 'Upload a file in the "image" field.' }, { status: 400 });
  }

  const imageError = await validateChartImage(image);
  if (imageError) {
    return Response.json({ error: imageError.error }, { status: imageError.status });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const fallbackConfig = getFallbackProviderConfig();
  if (!apiKey && !fallbackConfig) {
    return Response.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
  }

  const base64Image = Buffer.from(await image.arrayBuffer()).toString("base64");
  const start = performance.now();

  let provider: "primary" | "fallback" = "primary";
  let responseText: string | undefined;

  if (!apiKey && fallbackConfig) {
    // Missing primary key is treated as recoverable when the fallback provider is configured.
    provider = "fallback";
    const fallback = await generateChartContentViaFallback(
      fallbackConfig,
      image.type,
      base64Image,
      FALLBACK_MAX_TIMEOUT_MS,
    );
    if (!fallback.ok) {
      return Response.json(
        {
          error: fallback.timedOut
            ? "GEMINI_API_KEY is not configured and the fallback provider timed out."
            : "GEMINI_API_KEY is not configured and the fallback provider also failed.",
        },
        { status: fallback.timedOut ? 504 : 502 },
      );
    }
    responseText = fallback.text;
  } else if (apiKey) {
    const contents = [
      "Extract the chart semantics from this image.",
      createPartFromBase64(base64Image, image.type),
    ];
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
    const generate = createGenerateChartContent(apiKey);
    const primaryTimeoutMs = getPrimaryTimeoutMs(Boolean(fallbackConfig));
    const extraction = await generateChartContentWithTimeout(
      generate,
      {
        model,
        contents,
        config: {
          systemInstruction: chartSystemPrompt,
          responseMimeType: "application/json",
          responseJsonSchema: chartResponseJsonSchema,
        },
      },
      primaryTimeoutMs,
    );

    if (extraction.ok) {
      responseText = extraction.text;
    } else {
      const primaryStatus = extraction.timedOut ? 504 : (extraction.status ?? 502);

      if (!extraction.recoverable || !fallbackConfig) {
        return Response.json(
          {
            error: extraction.timedOut
              ? "The chart extraction service timed out."
              : extraction.recoverable
                ? "The chart extraction service failed."
                : "The chart extraction request was rejected.",
          },
          { status: primaryStatus },
        );
      }

      const elapsedMs = performance.now() - start;
      const remainingBudget = Math.max(
        FALLBACK_MIN_TIMEOUT_MS,
        Math.min(FALLBACK_MAX_TIMEOUT_MS, Math.round(TOTAL_BUDGET_MS - elapsedMs)),
      );
      const fallback = await generateChartContentViaFallback(
        fallbackConfig,
        image.type,
        base64Image,
        remainingBudget,
      );

      if (!fallback.ok) {
        return Response.json(
          {
            error: extraction.timedOut
              ? "The chart extraction service timed out and the fallback provider also failed."
              : "The chart extraction service failed and the fallback provider also failed.",
          },
          { status: primaryStatus },
        );
      }

      provider = "fallback";
      responseText = fallback.text;
    }
  }

  const extractionTimeMs = Math.round(performance.now() - start);

  let payload: unknown;
  try {
    payload = JSON.parse(responseText ?? "");
  } catch {
    return Response.json({ error: "The chart extraction service returned invalid JSON." }, { status: 502 });
  }

  const result = chartSemanticDataSchema.safeParse(payload);
  if (!result.success) {
    return Response.json({ error: "Invalid chart data.", issues: result.error.issues }, { status: 502 });
  }

  const semanticError = chartSemanticError(result.data);
  if (semanticError) {
    return Response.json({ error: semanticError }, { status: 502 });
  }

  return Response.json({ data: result.data, extractionTimeMs, provider });
}
