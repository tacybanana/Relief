import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { validateChartImage } from "../src/lib/ai/validateChartImage.ts";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { chartSemanticDataSchema } from "../src/types/tactile.ts";

test("accepts a valid bar chart", () => {
  const chart = {
    chartType: "bar",
    title: "Plant growth",
    xAxisLabel: "Treatment",
    yAxisLabel: "Height (cm)",
    dataPoints: [{ label: "Control", x: 1, y: 7.5 }],
    confidence: 0.95,
    audioScript: "Find the control bar and trace it upward from the horizontal axis.",
  };

  assert.deepEqual(chartSemanticDataSchema.parse(chart), chart);
});

test("requires a reason for unsupported charts", () => {
  const chart = {
    chartType: "unsupported",
    title: "",
    xAxisLabel: "",
    yAxisLabel: "",
    dataPoints: [],
    confidence: 1,
    audioScript: "",
  };
  const result = chartSemanticDataSchema.safeParse(chart);

  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues[0].path, ["unsupportedReason"]);
  assert.ok(chartSemanticDataSchema.safeParse({
    ...chart,
    unsupportedReason: "The image shows a cell diagram.",
  }).success);
});

test("rejects GIF uploads even with a PNG MIME type", async () => {
  const gif = new File(["GIF89a"], "chart.gif", { type: "image/gif" });
  const spoofed = new File([gif], "chart.png", { type: "image/png" });

  const gifError = await validateChartImage(gif);
  assert.equal(gifError?.status, 400);
  assert.match(gifError.error, /PNG, JPEG, and WebP/);
  assert.match((await validateChartImage(spoofed))?.error ?? "", /declared image format/);
});

test("rejects uploads over 4 MiB with 413 and accepts exactly 4 MiB", async () => {
  const bytes = new Uint8Array(4 * 1024 * 1024);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const limit = new File([bytes], "chart.png", { type: "image/png" });
  const oversize = new File([limit, "x"], "chart.png", { type: "image/png" });

  assert.deepEqual(await validateChartImage(oversize), {
    status: 413,
    error: "The image must be at most 4 MB (4,194,304 bytes).",
  });
  assert.equal(await validateChartImage(limit), null);
});
