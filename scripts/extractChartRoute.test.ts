import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import { resolve as resolvePath } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { generateChartContentWithTimeout, setGenerateChartContentForTesting, type GenerateChartContent } from "../src/lib/ai/geminiClient.ts";

type ResolveResult = { url: string; shortCircuit?: boolean };
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (
      specifier: string,
      context: unknown,
      nextResolve: (specifier: string, context: unknown) => ResolveResult,
    ) => ResolveResult;
  }) => void;
};

const srcRoot = resolvePath(fileURLToPath(new URL("..", import.meta.url)), "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = resolvePath(srcRoot, specifier.slice(2));
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, resolvePath(base, "index.ts")]) {
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const routeUrl = new URL("../src/app/api/extract-chart/route.ts", import.meta.url).href;
const { POST } = (await import(routeUrl)) as { POST: (request: Request) => Promise<Response> };

process.env.GEMINI_API_KEY = "test-key";

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const barChart = {
  chartType: "bar",
  title: "Plant growth",
  xAxisLabel: "Treatment",
  yAxisLabel: "Height (cm)",
  dataPoints: [{ label: "Control", x: 1, y: 7.5 }],
  confidence: 0.95,
  audioScript: "Find the control bar.",
};

function mockResponse(text: string) {
  setGenerateChartContentForTesting(async () => ({ text }));
}

function chartRequest(): Request {
  const form = new FormData();
  form.set("image", new File([pngBytes], "chart.png", { type: "image/png" }));
  return new Request("http://localhost/api/extract-chart", { method: "POST", body: form });
}

test("POST rejects an oversized Content-Length before reading the body", async () => {
  let formDataCalled = false;
  const request = {
    headers: new Headers({ "content-length": String(5 * 1024 * 1024) }),
    formData: async () => {
      formDataCalled = true;
      return new FormData();
    },
  } as unknown as Request;

  const response = await POST(request);
  assert.equal(response.status, 413);
  assert.equal(formDataCalled, false);
});

test("POST returns the extracted chart for a valid response", async () => {
  mockResponse(JSON.stringify(barChart));
  const response = await POST(chartRequest());
  assert.equal(response.status, 200);
  const body = (await response.json()) as { data: unknown; extractionTimeMs: unknown };
  assert.deepEqual(body.data, barChart);
  assert.equal(typeof body.extractionTimeMs, "number");
});

test("POST rejects unsupported charts that include data points", async () => {
  mockResponse(
    JSON.stringify({
      chartType: "unsupported",
      title: "",
      xAxisLabel: "",
      yAxisLabel: "",
      dataPoints: [{ label: "cell", x: 1, y: 2 }],
      confidence: 1,
      audioScript: "",
      unsupportedReason: "The image shows a cell diagram.",
    }),
  );
  const response = await POST(chartRequest());
  assert.equal(response.status, 502);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /Unsupported charts must not include data points/);
});

test("POST rejects supported charts with no data points", async () => {
  mockResponse(JSON.stringify({ ...barChart, dataPoints: [] }));
  const response = await POST(chartRequest());
  assert.equal(response.status, 502);
  const body = (await response.json()) as { error: string };
  assert.match(body.error, /Supported charts must include at least one data point/);
});

test("POST maps an upstream failure to 502", async () => {
  setGenerateChartContentForTesting(async () => {
    throw new Error("upstream failed");
  });
  const response = await POST(chartRequest());
  assert.equal(response.status, 502);
});

test("generateChartContentWithTimeout reports a timeout", async () => {
  const generate: GenerateChartContent = ({ config }) =>
    new Promise((_, reject) => {
      config?.abortSignal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const result = await generateChartContentWithTimeout(generate, { model: "gemini-3.8-flash", contents: "test" }, 20);
  assert.deepEqual(result, { ok: false, timedOut: true });
});
