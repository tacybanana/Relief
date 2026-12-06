import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { BENCHMARK_CASES } from "../src/data/benchmarkCases.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { BENCHMARK_GROUND_TRUTH } from "../src/data/benchmarkGroundTruth.ts";

function assertFiniteNumbers(value: unknown, file: string): void {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${file}: non-finite number ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) assertFiniteNumbers(item, file);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) assertFiniteNumbers(item, file);
  }
}

test("every ground-truth case has a benchmark row in the same order", () => {
  assert.equal(BENCHMARK_CASES.length, BENCHMARK_GROUND_TRUTH.length);
  for (let i = 0; i < BENCHMARK_GROUND_TRUTH.length; i++) {
    assert.equal(BENCHMARK_CASES[i].file, BENCHMARK_GROUND_TRUTH[i].file);
    assert.equal(
      BENCHMARK_CASES[i].chartType,
      BENCHMARK_GROUND_TRUTH[i].groundTruth.chartType,
    );
  }
});

test("clean cases pass at default and dense line fails then passes", () => {
  const byFile = new Map(BENCHMARK_CASES.map((entry) => [entry.file, entry]));

  const cleanBar = byFile.get("clean-bar-5.png");
  assert.ok(cleanBar);
  assert.equal(cleanBar.status, "PASS");
  assert.equal(cleanBar.autoSpace, null);

  const cleanLine = byFile.get("line-time-series.png");
  assert.ok(cleanLine);
  assert.equal(cleanLine.status, "PASS");
  assert.equal(cleanLine.autoSpace, null);

  const denseLine = byFile.get("dense-collision-line.png");
  assert.ok(denseLine);
  assert.equal(denseLine.status, "FAIL");
  assert.ok(denseLine.autoSpace, "dense line must record an auto-space step");
  assert.equal(denseLine.autoSpace.finalStatus, "PASS");
});

test("unsupported diagram is marked unsupported with a reason", () => {
  const cell = BENCHMARK_CASES.find((entry) => entry.file === "cell-diagram.png");
  assert.ok(cell);
  assert.equal(cell.chartType, "unsupported");
  assert.equal(cell.status, "unsupported");
  if (cell.chartType === "unsupported") {
    assert.equal(cell.compileIssueId, "unsupported-chart-type");
    assert.match(cell.reason, /not a quantitative/i);
  }
});

test("stress case records an honest result", () => {
  const stress = BENCHMARK_CASES.find((entry) => entry.file === "stress-30-bar.png");
  assert.ok(stress);
  if (stress.chartType === "unsupported") {
    assert.fail("stress case should be a supported chart");
  } else if (stress.status === "FAIL") {
    assert.ok(stress.autoSpace, "a FAIL must record auto-space");
    assert.ok(
      stress.autoSpace.finalStatus === "PASS" || stress.autoSpace.finalStatus === "FAIL",
    );
    assert.ok(stress.autoSpace.steps > 0);
  } else {
    assert.equal(stress.autoSpace, null);
  }
});

test("supported rows keep status, auto-space, and STL metrics consistent", () => {
  for (const entry of BENCHMARK_CASES) {
    if (entry.chartType === "unsupported") {
      assert.equal(entry.status, "unsupported");
      continue;
    }
    assert.ok(entry.issueCount >= 0, `${entry.file}: issueCount`);
    assert.ok(entry.triangles > 0, `${entry.file}: triangles`);
    assert.ok(entry.stlBytes > 0, `${entry.file}: stlBytes`);
    if (entry.status === "PASS") {
      assert.equal(entry.autoSpace, null, `${entry.file}: PASS should not auto-space`);
    } else {
      assert.ok(entry.autoSpace, `${entry.file}: FAIL must record auto-space`);
      assert.ok(entry.autoSpace.steps > 0, `${entry.file}: auto-space steps`);
    }
  }
});

test("benchmark results contain no NaN or Infinity", () => {
  for (const entry of BENCHMARK_CASES) {
    assertFiniteNumbers(entry, entry.file);
  }
});

test("vision extraction is honestly not-run without an API key", () => {
  const keyConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  for (const entry of BENCHMARK_CASES) {
    if (!keyConfigured) {
      assert.equal(entry.visionExtraction.status, "not-run");
      assert.equal(entry.visionExtraction.reason, "GEMINI_API_KEY not configured");
    } else {
      assert.ok(
        ["not-run", "ok", "error"].includes(entry.visionExtraction.status),
        `${entry.file}: vision status`,
      );
    }
  }
});
