import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { chartSemanticError } from "../src/lib/ai/chartSemantics.ts";
import type { ChartSemanticData } from "@/types/tactile";

const base: ChartSemanticData = {
  chartType: "bar",
  title: "Plant growth",
  xAxisLabel: "Treatment",
  yAxisLabel: "Height (cm)",
  dataPoints: [{ label: "Control", x: 1, y: 7.5 }],
  confidence: 0.95,
  audioScript: "Find the control bar.",
};

test("accepts unsupported charts with no data points", () => {
  assert.equal(
    chartSemanticError({ ...base, chartType: "unsupported", dataPoints: [], unsupportedReason: "Cell diagram" }),
    null,
  );
});

test("rejects unsupported charts with data points", () => {
  assert.equal(
    chartSemanticError({ ...base, chartType: "unsupported", unsupportedReason: "Cell diagram" }),
    "Unsupported charts must not include data points.",
  );
});

for (const chartType of ["bar", "line", "scatter"] as const) {
  test(`accepts ${chartType} charts with data points`, () => {
    assert.equal(chartSemanticError({ ...base, chartType }), null);
  });

  test(`rejects ${chartType} charts with no data points`, () => {
    assert.equal(
      chartSemanticError({ ...base, chartType, dataPoints: [] }),
      "Supported charts must include at least one data point.",
    );
  });
}
