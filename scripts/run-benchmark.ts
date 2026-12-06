// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { compileChart } from "../src/lib/compiler/chartGeometry.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { exportGroupToStl } from "../src/lib/compiler/stlExporter.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { autoSpace } from "../src/lib/compiler/autoSpacer.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateChart } from "../src/lib/validator/clarityValidator.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "../src/lib/compiler/plateConfig.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { BENCHMARK_GROUND_TRUTH } from "../src/data/benchmarkGroundTruth.ts";
import type { ChartSemanticData } from "../src/types/tactile";

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (
      specifier: string,
      context: unknown,
      nextResolve: (specifier: string, context: unknown) => { url: string; shortCircuit?: boolean },
    ) => { url: string; shortCircuit?: boolean };
  }) => void;
};
const srcRootDir = fileURLToPath(new URL("../src", import.meta.url));
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.resolve(srcRootDir, specifier.slice(2));
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.resolve(base, "index.ts")]) {
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

/**
 * Deterministic benchmark of the compile -> validate -> auto-space -> STL
 * pipeline for the 8 samples in `public/samples/`.
 *
 * Run from the repo root:
 *
 *     node --experimental-strip-types scripts/run-benchmark.ts
 *
 * It writes `src/data/benchmarkCases.ts` (generated output; commit it) and
 * prints a results table. Vision extraction only runs when GEMINI_API_KEY is
 * set; otherwise every row records `status: "not-run"`.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const samplesDir = path.join(repoRoot, "public", "samples");
const outPath = path.join(repoRoot, "src", "data", "benchmarkCases.ts");

function loadEnvLocalIfPresent(): void {
  const envPath = path.join(repoRoot, ".env.local");
  if (!existsSync(envPath)) return;
  // Strip UTF-8 BOM so line 1 (e.g. GEMINI_API_KEY) is not prefixed with \uFEFF.
  const raw = readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocalIfPresent();

type BenchmarkChartType = "bar" | "line" | "scatter" | "unsupported";

interface BenchmarkVisionAccuracy {
  chartTypeMatch: boolean;
  pointCountMatch: boolean;
  meanAbsoluteYErrorNormalized: number | null;
}

interface BenchmarkVisionExtraction {
  status: "not-run" | "ok" | "error";
  provider?: "primary" | "fallback";
  reason?: string;
  extractionTimeMs?: number;
  accuracy?: BenchmarkVisionAccuracy;
}

interface BenchmarkAutoSpaceResult {
  steps: number;
  finalStatus: "PASS" | "FAIL";
  finalPlateMm: { widthMm: number; depthMm: number };
  dataChanged: boolean;
  summary: string;
  issuesAfter: number;
}

interface BenchmarkSupportedCase {
  file: string;
  description: string;
  chartType: Exclude<BenchmarkChartType, "unsupported">;
  status: "PASS" | "FAIL";
  issueCount: number;
  triangles: number;
  stlBytes: number;
  autoSpace: BenchmarkAutoSpaceResult | null;
  compileTimeMs: number;
  validateTimeMs: number;
  visionExtraction: BenchmarkVisionExtraction;
}

interface BenchmarkUnsupportedCase {
  file: string;
  description: string;
  chartType: "unsupported";
  status: "unsupported";
  reason: string;
  compileIssueId: "unsupported-chart-type";
  visionExtraction: BenchmarkVisionExtraction;
}

type BenchmarkCase = BenchmarkSupportedCase | BenchmarkUnsupportedCase;

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function compareAccuracy(
  groundTruth: ChartSemanticData,
  extracted: ChartSemanticData,
): BenchmarkVisionAccuracy {
  const chartTypeMatch = extracted.chartType === groundTruth.chartType;
  const pointCountMatch = extracted.dataPoints.length === groundTruth.dataPoints.length;

  let meanAbsoluteYErrorNormalized: number | null = null;
  if (groundTruth.dataPoints.length > 0 && extracted.dataPoints.length > 0) {
    const groundY = groundTruth.dataPoints.map((point) => point.y);
    const range = Math.max(...groundY) - Math.min(...groundY);
    if (range > 0) {
      const count = Math.min(groundTruth.dataPoints.length, extracted.dataPoints.length);
      let sum = 0;
      for (let i = 0; i < count; i++) {
        sum += Math.abs(extracted.dataPoints[i].y - groundTruth.dataPoints[i].y);
      }
      meanAbsoluteYErrorNormalized = round4(sum / count / range);
    }
  }

  return { chartTypeMatch, pointCountMatch, meanAbsoluteYErrorNormalized };
}

async function runVision(
  entry: (typeof BENCHMARK_GROUND_TRUTH)[number],
): Promise<BenchmarkVisionExtraction> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  // @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
  const openaiFallback = await import("../src/lib/ai/openaiFallback.ts");
  const fallbackConfig = openaiFallback.getFallbackProviderConfig();
  if (!apiKey && !fallbackConfig) {
    return { status: "not-run", reason: "GEMINI_API_KEY not configured" };
  }

  try {
    // Reuse the exact prompt/schema and Gemini client the API route uses.
    const { createPartFromBase64 } = await import("@google/genai");
    // @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
    const prompt = await import("../src/lib/ai/chartPrompt.ts");
    // @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
    const gemini = await import("../src/lib/ai/geminiClient.ts");
    // @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
    const semantics = await import("../src/lib/ai/chartSemantics.ts");
    // @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
    const { chartSemanticDataSchema } = await import("../src/types/tactile.ts");

    const png = readFileSync(path.join(samplesDir, entry.file));
    const base64Image = png.toString("base64");
    const start = performance.now();
    let provider: "primary" | "fallback" = "primary";
    let responseText: string | undefined;

    if (!apiKey && fallbackConfig) {
      provider = "fallback";
      const fb = await openaiFallback.generateChartContentViaFallback(
        fallbackConfig,
        "image/png",
        base64Image,
        12_000,
      );
      if (!fb.ok) {
        return {
          status: "error",
          provider,
          reason: fb.timedOut
            ? "Fallback extraction service timed out"
            : "Fallback extraction service failed",
        };
      }
      responseText = fb.text;
    } else if (apiKey) {
      const contents = [
        "Extract the chart semantics from this image.",
        createPartFromBase64(base64Image, "image/png"),
      ];
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
      const generate = gemini.createGenerateChartContent(apiKey);
      const extraction = await gemini.generateChartContentWithTimeout(
        generate,
        {
          model,
          contents,
          config: {
            systemInstruction: prompt.chartSystemPrompt,
            responseMimeType: "application/json",
            responseJsonSchema: prompt.chartResponseJsonSchema,
          },
        },
        gemini.getPrimaryTimeoutMs(Boolean(fallbackConfig)),
      );

      if (extraction.ok) {
        responseText = extraction.text;
      } else if (extraction.recoverable && fallbackConfig) {
        provider = "fallback";
        const fb = await openaiFallback.generateChartContentViaFallback(
          fallbackConfig,
          "image/png",
          base64Image,
          12_000,
        );
        if (!fb.ok) {
          return {
            status: "error",
            provider,
            reason: extraction.timedOut
              ? "Primary timed out and fallback failed"
              : "Primary failed and fallback failed",
          };
        }
        responseText = fb.text;
      } else {
        return {
          status: "error",
          provider,
          reason: extraction.timedOut
            ? "Gemini extraction service timed out"
            : "Gemini extraction service failed",
        };
      }
    }

    const extractionTimeMs = Math.round(performance.now() - start);
    let payload: unknown;
    try {
      payload = JSON.parse(responseText ?? "");
    } catch {
      return { status: "error", provider, reason: "Vision returned invalid JSON", extractionTimeMs };
    }

    const parsed = chartSemanticDataSchema.safeParse(payload);
    if (!parsed.success) {
      return { status: "error", provider, reason: "Vision returned invalid chart data", extractionTimeMs };
    }

    const semanticError = semantics.chartSemanticError(parsed.data);
    if (semanticError) {
      return { status: "error", provider, reason: semanticError, extractionTimeMs };
    }

    return {
      status: "ok",
      provider,
      extractionTimeMs,
      accuracy: compareAccuracy(entry.groundTruth, parsed.data),
    };
  } catch (error) {
    return {
      status: "error",
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

function buildCase(entry: (typeof BENCHMARK_GROUND_TRUTH)[number]): BenchmarkSupportedCase {
  const compileStart = performance.now();
  const compiled = compileChart(entry.groundTruth, DEFAULT_PLATE_CONFIG);
  const compileTimeMs = Math.round(performance.now() - compileStart);

  const validateStart = performance.now();
  const report = validateChart(compiled, DEFAULT_PLATE_CONFIG);
  const validateTimeMs = Math.round(performance.now() - validateStart);

  const spaced = report.status === "FAIL" ? autoSpace(entry.groundTruth, DEFAULT_PLATE_CONFIG) : null;
  const finalGroup = spaced ? spaced.compileResult.group : compiled.group;
  const stlBytes = exportGroupToStl(finalGroup).byteLength;

  return {
    file: entry.file,
    description: entry.description,
    chartType: entry.groundTruth.chartType as Exclude<BenchmarkChartType, "unsupported">,
    status: report.status,
    issueCount: report.clarityIssues.length,
    triangles: report.mesh.triangleCount,
    stlBytes,
    autoSpace: spaced
      ? {
          steps: spaced.steps.length,
          finalStatus: spaced.report.status,
          finalPlateMm: spaced.finalPlateMm,
          dataChanged: spaced.dataChanged,
          summary: spaced.summary,
          issuesAfter: spaced.report.clarityIssues.length,
        }
      : null,
    compileTimeMs,
    validateTimeMs,
    visionExtraction: { status: "not-run", reason: "GEMINI_API_KEY not configured" },
  };
}

const TYPES = `export type BenchmarkChartType = "bar" | "line" | "scatter" | "unsupported";

export interface BenchmarkVisionAccuracy {
  chartTypeMatch: boolean;
  pointCountMatch: boolean;
  meanAbsoluteYErrorNormalized: number | null;
}

export interface BenchmarkVisionExtraction {
  status: "not-run" | "ok" | "error";
  provider?: "primary" | "fallback";
  reason?: string;
  extractionTimeMs?: number;
  accuracy?: BenchmarkVisionAccuracy;
}

export interface BenchmarkAutoSpaceResult {
  steps: number;
  finalStatus: "PASS" | "FAIL";
  finalPlateMm: { widthMm: number; depthMm: number };
  dataChanged: boolean;
  summary: string;
  issuesAfter: number;
}

export interface BenchmarkSupportedCase {
  file: string;
  description: string;
  chartType: Exclude<BenchmarkChartType, "unsupported">;
  status: "PASS" | "FAIL";
  issueCount: number;
  triangles: number;
  stlBytes: number;
  autoSpace: BenchmarkAutoSpaceResult | null;
  compileTimeMs: number;
  validateTimeMs: number;
  visionExtraction: BenchmarkVisionExtraction;
}

export interface BenchmarkUnsupportedCase {
  file: string;
  description: string;
  chartType: "unsupported";
  status: "unsupported";
  reason: string;
  compileIssueId: "unsupported-chart-type";
  visionExtraction: BenchmarkVisionExtraction;
}

export type BenchmarkCase = BenchmarkSupportedCase | BenchmarkUnsupportedCase;`;

async function main(): Promise<void> {
  const cases: BenchmarkCase[] = [];

  for (const entry of BENCHMARK_GROUND_TRUTH) {
    const visionExtraction = await runVision(entry);

    if (entry.groundTruth.chartType === "unsupported") {
      cases.push({
        file: entry.file,
        description: entry.description,
        chartType: "unsupported",
        status: "unsupported",
        reason: entry.groundTruth.unsupportedReason ?? "Unsupported chart type.",
        compileIssueId: "unsupported-chart-type",
        visionExtraction,
      });
      continue;
    }

    const result = buildCase(entry);
    result.visionExtraction = visionExtraction;
    cases.push(result);
  }

  const header = [
    "// AUTO-GENERATED FILE - do not edit by hand.",
    `// Generated by scripts/run-benchmark.ts on ${new Date().toISOString()} with Node ${process.version}.`,
    "// Regenerate: node --experimental-strip-types scripts/run-benchmark.ts",
    "// Fields are ordered machine-independent first; *_TimeMs values vary per run.",
    "",
    "",
  ].join("\n");

  writeFileSync(outPath, `${header}${TYPES}\n\nexport const BENCHMARK_CASES: BenchmarkCase[] = ${JSON.stringify(cases, null, 2)};\n`, "utf8");

  console.log(`wrote ${path.relative(repoRoot, outPath)}`);
  console.table(
    cases.map((entry) => ({
      file: entry.file,
      type: entry.chartType,
      status: entry.chartType === "unsupported" ? entry.status : entry.status,
      issues: entry.chartType === "unsupported" ? "-" : entry.issueCount,
      "compile ms": entry.chartType === "unsupported" ? "-" : entry.compileTimeMs,
      "validate ms": entry.chartType === "unsupported" ? "-" : entry.validateTimeMs,
      triangles: entry.chartType === "unsupported" ? "-" : entry.triangles,
      "stl bytes": entry.chartType === "unsupported" ? "-" : entry.stlBytes,
      "auto-space": entry.chartType === "unsupported" ? "-" : entry.autoSpace ? entry.autoSpace.finalStatus : "not needed",
      vision: entry.visionExtraction.status,
    })),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
