import { createPartFromBase64, GoogleGenAI } from "@google/genai";
import { chartResponseJsonSchema, chartSystemPrompt } from "@/lib/ai/chartPrompt";
import { validateChartImage } from "@/lib/ai/validateChartImage";
import { chartSemanticDataSchema } from "@/types/tactile";

export async function POST(request: Request) {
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
  if (!apiKey) {
    return Response.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
  }

  const contents = [
    "Extract the chart semantics from this image.",
    createPartFromBase64(Buffer.from(await image.arrayBuffer()).toString("base64"), image.type),
  ];
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const client = new GoogleGenAI({ apiKey });
  let responseText: string | undefined;
  let extractionTimeMs: number;
  try {
    const start = performance.now();
    const response = await client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: chartSystemPrompt,
        responseMimeType: "application/json",
        responseJsonSchema: chartResponseJsonSchema,
      },
    });
    extractionTimeMs = Math.round(performance.now() - start);
    responseText = response.text;
  } catch {
    return Response.json({ error: "The chart extraction service failed." }, { status: 502 });
  }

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

  return Response.json({ data: result.data, extractionTimeMs });
}
