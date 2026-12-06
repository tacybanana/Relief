import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { autoSpace, DEFAULT_AUTO_SPACE_LIMITS } from "../src/lib/compiler/autoSpacer.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { compileChart } from "../src/lib/compiler/chartGeometry.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "../src/lib/compiler/plateConfig.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { exportGroupToStl } from "../src/lib/compiler/stlExporter.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateChart } from "../src/lib/validator/clarityValidator.ts";
import type { ChartSemanticData } from "../src/types/tactile.ts";

const CLEAN_BAR: ChartSemanticData = {
  chartType: "bar",
  title: "Planet Gravity",
  xAxisLabel: "Planet",
  yAxisLabel: "m/s2",
  dataPoints: [
    { label: "a", x: 1, y: 3.7 },
    { label: "b", x: 2, y: 8.9 },
    { label: "c", x: 3, y: 9.8 },
    { label: "d", x: 4, y: 24.8 },
  ],
  confidence: 1,
  audioScript: "Bar chart of surface gravity.",
};

const DENSE_BAR_12: ChartSemanticData = {
  chartType: "bar",
  title: "Monthly Output",
  xAxisLabel: "Month",
  yAxisLabel: "kW",
  dataPoints: Array.from({ length: 12 }, (_, i) => ({
    label: String.fromCharCode(97 + i),
    x: i + 1,
    y: 10 + ((i * 7) % 20),
  })),
  confidence: 1,
  audioScript: "Dense 12-month bar chart.",
};

const DENSE_LINE_200: ChartSemanticData = {
  chartType: "line",
  title: "Sensor Signal",
  xAxisLabel: "Time",
  yAxisLabel: "V",
  dataPoints: Array.from({ length: 200 }, (_, i) => ({
    x: i,
    y: Math.sin(i / 25) * 10 + (i % 2 === 0 ? 0.12 : -0.12),
  })),
  confidence: 1,
  audioScript: "Dense 200-point sensor line chart.",
};

const DENSE_SCATTER: ChartSemanticData = {
  chartType: "scatter",
  title: "Clustered Samples",
  xAxisLabel: "X",
  yAxisLabel: "Y",
  dataPoints: [
    { x: 10, y: 20 },
    { x: 10.4, y: 20.3 },
    { x: 10.8, y: 20.1 },
    { x: 50, y: 60 },
    { x: 50.5, y: 60.4 },
    { x: 90, y: 95 },
  ],
  confidence: 1,
  audioScript: "Clustered scatter plot.",
};

const IMPOSSIBLE_BAR_40: ChartSemanticData = {
  chartType: "bar",
  title: "Impossible",
  xAxisLabel: "Category",
  yAxisLabel: "Val",
  dataPoints: Array.from({ length: 40 }, (_, i) => ({
    label: `LongRegionName${i}`,
    x: i + 1,
    y: 5 + i,
  })),
  confidence: 1,
  audioScript: "Forty long-label bars.",
};

test("already-PASS sample returns PASS with zero steps", () => {
  const res = autoSpace(CLEAN_BAR, DEFAULT_PLATE_CONFIG);
  assert.equal(res.report.status, "PASS");
  assert.equal(res.steps.length, 0);
  assert.equal(res.config.plateWidthMm, DEFAULT_PLATE_CONFIG.plateWidthMm);
});

test("dense 12-bar chart FAILS at default and PASSES after widening", () => {
  const initial = validateChart(
    compileChart(DENSE_BAR_12, DEFAULT_PLATE_CONFIG),
    DEFAULT_PLATE_CONFIG,
  );
  assert.equal(initial.status, "FAIL");

  const res = autoSpace(DENSE_BAR_12, DEFAULT_PLATE_CONFIG);
  assert.equal(res.report.status, "PASS");
  assert.equal(res.report.mesh.ok, true);
  assert.ok(res.config.plateWidthMm > DEFAULT_PLATE_CONFIG.plateWidthMm);
  assert.ok(res.steps.some((s) => s.action === "widen-width"));
  assert.equal(res.data.dataPoints.length, 12);
});

test("dense 200-point zigzag line FAILS at default and PASSES after RDP simplification keeping endpoints", () => {
  const initial = validateChart(
    compileChart(DENSE_LINE_200, DEFAULT_PLATE_CONFIG),
    DEFAULT_PLATE_CONFIG,
  );
  assert.equal(initial.status, "FAIL");

  const res = autoSpace(DENSE_LINE_200, DEFAULT_PLATE_CONFIG);
  assert.equal(res.report.status, "PASS");
  assert.equal(res.report.mesh.ok, true);
  assert.ok(res.steps.some((s) => s.action === "simplify-line"));
  assert.ok(res.data.dataPoints.length < 200);
  assert.deepEqual(res.data.dataPoints[0], DENSE_LINE_200.dataPoints[0]);
  assert.deepEqual(
    res.data.dataPoints[res.data.dataPoints.length - 1],
    DENSE_LINE_200.dataPoints[DENSE_LINE_200.dataPoints.length - 1],
  );
});

test("dense clustered scatter FAILS at default and PASSES after cluster merge", () => {
  const initial = validateChart(
    compileChart(DENSE_SCATTER, DEFAULT_PLATE_CONFIG),
    DEFAULT_PLATE_CONFIG,
  );
  assert.equal(initial.status, "FAIL");

  const res = autoSpace(DENSE_SCATTER, DEFAULT_PLATE_CONFIG);
  assert.equal(res.report.status, "PASS");
  assert.equal(res.report.mesh.ok, true);
  assert.ok(res.steps.some((s) => s.action === "merge-scatter"));
  assert.ok(res.data.dataPoints.length < DENSE_SCATTER.dataPoints.length);
});

test("impossible 40-bar chart ends FAIL within maxIterations with steps", () => {
  const res = autoSpace(IMPOSSIBLE_BAR_40, DEFAULT_PLATE_CONFIG, DEFAULT_AUTO_SPACE_LIMITS);
  assert.equal(res.report.status, "FAIL");
  assert.ok(res.steps.length > 0);
  assert.ok(res.steps.length <= DEFAULT_AUTO_SPACE_LIMITS.maxIterations);
  assert.equal(res.data.dataPoints.length, 40);
});

test("autoSpace is deterministic and produces identical steps, config, and STL bytes", () => {
  const first = autoSpace(DENSE_BAR_12, DEFAULT_PLATE_CONFIG);
  const second = autoSpace(DENSE_BAR_12, DEFAULT_PLATE_CONFIG);

  assert.deepEqual(first.steps, second.steps);
  assert.deepEqual(first.config, second.config);
  assert.deepEqual(first.data, second.data);

  const stl1 = Buffer.from(exportGroupToStl(first.compileResult.group));
  const stl2 = Buffer.from(exportGroupToStl(second.compileResult.group));
  assert.equal(Buffer.compare(stl1, stl2), 0);
});
