import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import { resolve as resolvePath } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { generateChartContentWithTimeout, getPrimaryTimeoutMs, PRIMARY_TIMEOUT_NO_FALLBACK_MS, PRIMARY_TIMEOUT_WITH_FALLBACK_MS, setGenerateChartContentForTesting, type GenerateChartContent } from "../src/lib/ai/geminiClient.ts";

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

test("POST returns the extracted chart with provider=primary and does not call fetch", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    return new Response("{}", { status: 500 });
  }) as typeof fetch;

  process.env.GEMINI_API_KEY = "test-key";
  process.env.AI_TEXT_FALLBACK_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
  process.env.AI_TEXT_FALLBACK_API_KEY = "fallback-secret-key";

  try {
    mockResponse(JSON.stringify(barChart));
    const response = await POST(chartRequest());
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      data: unknown;
      extractionTimeMs: unknown;
      provider: unknown;
    };
    assert.deepEqual(body.data, barChart);
    assert.equal(typeof body.extractionTimeMs, "number");
    assert.equal(body.provider, "primary");
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.AI_TEXT_FALLBACK_BASE_URL;
    delete process.env.AI_TEXT_FALLBACK_API_KEY;
    delete process.env.AI_TEXT_FALLBACK_MODEL;
  }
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
  assert.deepEqual(result, { ok: false, timedOut: true, status: 504, recoverable: true });
});

function withFallbackEnv(fn: () => Promise<void>) {
  return async () => {
    const originalFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "primary-secret-key";
    process.env.AI_TEXT_FALLBACK_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
    process.env.AI_TEXT_FALLBACK_API_KEY = "fallback-secret-key-xyz";
    process.env.AI_TEXT_FALLBACK_MODEL = "gemini-3.1-flash-lite";
    try {
      await fn();
    } finally {
      globalThis.fetch = originalFetch;
      process.env.GEMINI_API_KEY = "test-key";
      delete process.env.AI_TEXT_FALLBACK_BASE_URL;
      delete process.env.AI_TEXT_FALLBACK_API_KEY;
      delete process.env.AI_TEXT_FALLBACK_MODEL;
    }
  };
}

for (const [label, errorObj] of [
  ["429", Object.assign(new Error("rate limited"), { status: 429 })],
  ["503", Object.assign(new Error("unavailable"), { status: 503 })],
  ["timeout", Object.assign(new Error("aborted"), { name: "AbortError" })],
] as const) {
  test(
    `POST falls back on primary ${label} with correct URL, Bearer header, model, and data URL image`,
    withFallbackEnv(async () => {
      if (label === "timeout") {
        setGenerateChartContentForTesting(() => {
          return Promise.reject(errorObj);
        });
      } else {
        setGenerateChartContentForTesting(async () => {
          throw errorObj;
        });
      }

      let capturedUrl = "";
      let capturedAuth = "";
      let capturedBody: Record<string, unknown> = {};
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = String(input);
        capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
        capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(barChart) } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as typeof fetch;

      const response = await POST(chartRequest());
      assert.equal(response.status, 200);
      const body = (await response.json()) as {
        data: unknown;
        provider: string;
        extractionTimeMs: number;
      };
      assert.equal(body.provider, "fallback");
      assert.deepEqual(body.data, barChart);
      assert.equal(typeof body.extractionTimeMs, "number");
      assert.equal(
        capturedUrl,
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      );
      assert.equal(capturedAuth, "Bearer fallback-secret-key-xyz");
      assert.equal(capturedBody.model, "gemini-3.1-flash-lite");
      const messages = capturedBody.messages as Array<{ role: string; content: unknown }>;
      const userContent = messages[1].content as Array<{ type: string; image_url?: { url: string } }>;
      assert.match(userContent[1].image_url?.url ?? "", /^data:image\/png;base64,/);
    }),
  );
}

test(
  "POST does NOT call fallback when primary fails with HTTP 400",
  withFallbackEnv(async () => {
    setGenerateChartContentForTesting(async () => {
      throw Object.assign(new Error("bad request"), { status: 400 });
    });
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const response = await POST(chartRequest());
    assert.equal(response.status, 400);
    assert.equal(fetchCalled, false);
  }),
);

test(
  "POST returns 502 when fallback returns invalid JSON or schema-invalid data",
  withFallbackEnv(async () => {
    setGenerateChartContentForTesting(async () => {
      throw Object.assign(new Error("rate limited"), { status: 429 });
    });

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "{not-json" } }] }), {
        status: 200,
      })) as typeof fetch;
    const badJsonRes = await POST(chartRequest());
    assert.equal(badJsonRes.status, 502);

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify({ chartType: "pie" }) } }] }),
        { status: 200 },
      )) as typeof fetch;
    const badSchemaRes = await POST(chartRequest());
    assert.equal(badSchemaRes.status, 502);
  }),
);

test("POST disables fallback when env vars are unset", async () => {
  delete process.env.AI_TEXT_FALLBACK_BASE_URL;
  delete process.env.AI_TEXT_FALLBACK_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  setGenerateChartContentForTesting(async () => {
    throw Object.assign(new Error("rate limited"), { status: 429 });
  });
  let fetchCalled = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    const response = await POST(chartRequest());
    assert.equal(response.status, 429);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test(
  "POST never leaks API keys in error JSON when both primary and fallback fail",
  withFallbackEnv(async () => {
    setGenerateChartContentForTesting(async () => {
      throw Object.assign(new Error("rate limited with primary-secret-key"), { status: 429 });
    });
    globalThis.fetch = (async () =>
      new Response("upstream error fallback-secret-key-xyz", { status: 500 })) as typeof fetch;

    const response = await POST(chartRequest());
    assert.equal(response.status, 429);
    const text = await response.text();
    assert.equal(text.includes("fallback-secret-key-xyz"), false);
    assert.equal(text.includes("primary-secret-key"), false);
    assert.match(text, /fallback provider also failed/i);
  }),
);

test("getPrimaryTimeoutMs gives 25s without fallback and 18s with fallback", () => {
  assert.equal(getPrimaryTimeoutMs(false), PRIMARY_TIMEOUT_NO_FALLBACK_MS);
  assert.equal(PRIMARY_TIMEOUT_NO_FALLBACK_MS, 25_000);
  assert.equal(getPrimaryTimeoutMs(true), PRIMARY_TIMEOUT_WITH_FALLBACK_MS);
  assert.equal(PRIMARY_TIMEOUT_WITH_FALLBACK_MS, 18_000);
});
