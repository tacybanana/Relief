import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { chartSemanticDataSchema } from "../../src/types/tactile.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { BENCHMARK_GROUND_TRUTH } from "../../src/data/benchmarkGroundTruth.ts";

const samplesDir = fileURLToPath(new URL("../../public/samples/", import.meta.url));

test("there are eight unique benchmark cases", () => {
  assert.equal(BENCHMARK_GROUND_TRUTH.length, 8);
  const files = BENCHMARK_GROUND_TRUTH.map((entry) => entry.file);
  assert.equal(new Set(files).size, files.length);
});

test("every benchmark ground truth satisfies chartSemanticDataSchema", () => {
  for (const entry of BENCHMARK_GROUND_TRUTH) {
    const parsed = chartSemanticDataSchema.safeParse(entry.groundTruth);
    assert.ok(
      parsed.success,
      `${entry.file}: ${parsed.success ? "" : parsed.error.message}`,
    );
  }
});

test("benchmark set covers bar, line, scatter, and unsupported", () => {
  const types = new Set(BENCHMARK_GROUND_TRUTH.map((entry) => entry.groundTruth.chartType));
  for (const expected of ["bar", "line", "scatter", "unsupported"] as const) {
    assert.ok(types.has(expected), `missing ${expected} case`);
  }
});

test("every referenced benchmark PNG exists", () => {
  for (const entry of BENCHMARK_GROUND_TRUTH) {
    const pngPath = path.join(samplesDir, entry.file);
    assert.ok(existsSync(pngPath), `missing ${entry.file}`);
  }
});

test("every benchmark PNG is under 300 KB and at most 1200x800", () => {
  for (const entry of BENCHMARK_GROUND_TRUTH) {
    const pngPath = path.join(samplesDir, entry.file);
    const size = statSync(pngPath).size;
    assert.ok(size < 300 * 1024, `${entry.file} is ${size} bytes`);

    const header = readFileSync(pngPath).subarray(0, 24);
    assert.equal(header.toString("ascii", 1, 4), "PNG", `${entry.file} is not a PNG`);
    const width = header.readUInt32BE(16);
    const height = header.readUInt32BE(20);
    assert.ok(width <= 1200 && height <= 800, `${entry.file} is ${width}x${height}`);
  }
});
