import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { compileChart } from "../src/lib/compiler/chartGeometry.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "../src/lib/compiler/plateConfig.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { exportGroupToStl } from "../src/lib/compiler/stlExporter.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateMesh } from "../src/lib/validator/meshValidator.ts";
import type { ChartSemanticData } from "../src/types/tactile.ts";

const SAMPLE_CHART: ChartSemanticData = {
  chartType: "bar",
  title: "Planet Gravity",
  xAxisLabel: "Planet",
  yAxisLabel: "m/s2",
  dataPoints: [
    { label: "Mer", x: 1, y: 3.7 },
    { label: "Ven", x: 2, y: 8.9 },
    { label: "Ear", x: 3, y: 9.8 },
    { label: "Mar", x: 4, y: 3.7 },
    { label: "Jup", x: 5, y: 24.8 },
  ],
  confidence: 1,
  audioScript: "Bar chart of surface gravity for five planets.",
};

function quantizeVertex(v: THREE.Vector3): string {
  const q = (n: number) => Math.round(n * 1e4);
  return `${q(v.x)},${q(v.y)},${q(v.z)}`;
}

function edgeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function bbox2D(mesh: THREE.Mesh): { minX: number; minY: number; maxX: number; maxY: number } {
  const box = new THREE.Box3().setFromObject(mesh);
  return { minX: box.min.x, minY: box.min.y, maxX: box.max.x, maxY: box.max.y };
}

function rectGap2D(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): number {
  const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
  const dy = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
  return Math.hypot(dx, dy);
}

function assertAllVerticesInPlateBounds(group: THREE.Group) {
  const maxRelief = Math.max(
    DEFAULT_PLATE_CONFIG.dataReliefHeightMm,
    DEFAULT_PLATE_CONFIG.axisHeightMm,
    DEFAULT_PLATE_CONFIG.brailleDotHeightMm,
  );
  const maxZ = DEFAULT_PLATE_CONFIG.plateThicknessMm + maxRelief;
  const eps = 1e-4;
  const v = new THREE.Vector3();

  group.updateWorldMatrix(true, true);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(
        v.x >= -eps && v.x <= DEFAULT_PLATE_CONFIG.plateWidthMm + eps,
        `x out of bounds: ${v.x}`,
      );
      assert.ok(
        v.y >= -eps && v.y <= DEFAULT_PLATE_CONFIG.plateDepthMm + eps,
        `y out of bounds: ${v.y}`,
      );
      assert.ok(v.z >= -eps && v.z <= maxZ + eps, `z out of bounds: ${v.z}`);
    }
  });
}

test("compileChart is deterministic and produces byte-identical STL", () => {
  const first = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  const second = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);

  const stl1 = Buffer.from(exportGroupToStl(first.group));
  const stl2 = Buffer.from(exportGroupToStl(second.group));

  assert.ok(stl1.byteLength > 84);
  assert.equal(Buffer.compare(stl1, stl2), 0);
});

test("compileChart passes validateMesh and keeps all vertices within plate bounds", () => {
  const { group, elements, compileIssues, unsupportedChars } = compileChart(
    SAMPLE_CHART,
    DEFAULT_PLATE_CONFIG,
  );
  const report = validateMesh(group);

  assert.equal(report.ok, true);
  assert.ok(report.triangleCount > 0);
  assert.equal(report.nanVertexCount, 0);
  assert.equal(report.invalidNormalCount, 0);
  assert.equal(compileIssues.length, 0);
  assert.deepEqual(unsupportedChars, []);
  assert.ok(elements.some((el) => el.kind === "bar"));
  assert.ok(elements.some((el) => el.kind === "braille-title"));
  assertAllVerticesInPlateBounds(group);
});

test("B1 & S6: dot-edge braille clearance >= minBrailleClearanceMm and tick->bar gap >= minTactileGapMm", () => {
  const { group, elements } = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  group.updateWorldMatrix(true, true);

  const structuralBoxes: Array<{
    name: string;
    box: { minX: number; minY: number; maxX: number; maxY: number };
  }> = [];
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (
      mesh.name.startsWith("bar-") ||
      mesh.name.startsWith("axis-") ||
      mesh.name.startsWith("tick-")
    ) {
      structuralBoxes.push({ name: mesh.name, box: bbox2D(mesh) });
    }
  });

  const brailleElements = elements.filter(
    (el) => el.kind === "braille-title" || el.kind === "braille-label",
  );
  assert.ok(brailleElements.length > 0);

  let minBrailleGap = Infinity;
  for (const br of brailleElements) {
    for (const st of structuralBoxes) {
      const gap = rectGap2D(br.boundsMm, st.box);
      if (gap < minBrailleGap) minBrailleGap = gap;
      assert.ok(
        gap >= DEFAULT_PLATE_CONFIG.minBrailleClearanceMm - 1e-4,
        `Braille ${br.id} too close to ${st.name}: ${gap.toFixed(3)} mm`,
      );
    }
  }
  assert.ok(minBrailleGap >= DEFAULT_PLATE_CONFIG.minBrailleClearanceMm - 1e-4);

  // S6: Y-tick right edge to bar-0 left edge >= minTactileGapMm.
  const yTicks = structuralBoxes.filter((s) => s.name.startsWith("tick-y-"));
  const bar0 = structuralBoxes.find((s) => s.name === "bar-0");
  assert.ok(yTicks.length > 0 && bar0);
  const maxTickRight = Math.max(...yTicks.map((t) => t.box.maxX));
  const tickToBarGap = bar0.box.minX - maxTickRight;
  assert.ok(
    tickToBarGap >= DEFAULT_PLATE_CONFIG.minTactileGapMm - 1e-4,
    `tick->bar gap ${tickToBarGap.toFixed(3)} mm < ${DEFAULT_PLATE_CONFIG.minTactileGapMm}`,
  );
});

test("S1: long title wraps at word boundaries without vertices outside plate", () => {
  const longTitleChart: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Annual Average Rainfall by Region 2024",
  };
  const { group, elements } = compileChart(longTitleChart, DEFAULT_PLATE_CONFIG);
  assertAllVerticesInPlateBounds(group);
  const titleLines = elements.filter((el) => el.kind === "braille-title");
  assert.ok(titleLines.length >= 2, `Expected wrapped title lines, got ${titleLines.length}`);
});

test("S2: 10-bar Region0..9 returns label overlap issues while 5-bar sample returns none", () => {
  const fiveBar = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  assert.equal(
    fiveBar.compileIssues.filter((i) => i.kind === "data-braille").length,
    0,
  );

  const tenBarChart: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Ten Regions",
    dataPoints: Array.from({ length: 10 }, (_, idx) => ({
      label: `Region${idx}`,
      x: idx + 1,
      y: 10 + idx,
    })),
  };
  const tenBar = compileChart(tenBarChart, DEFAULT_PLATE_CONFIG);
  const overlaps = tenBar.compileIssues.filter((i) => i.kind === "data-braille");
  assert.ok(overlaps.length > 0, "Expected overlapping X labels for 10 bars");
});

test("S3: unsupported characters are collected in unsupportedChars without throwing", () => {
  const chartWithSymbols: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Temp (°C)",
    xAxisLabel: "Zone @1",
    dataPoints: [{ label: "A#", x: 1, y: 10 }],
  };
  const { unsupportedChars } = compileChart(chartWithSymbols, DEFAULT_PLATE_CONFIG);
  assert.ok(unsupportedChars.includes("°"));
  assert.ok(unsupportedChars.includes("@"));
  assert.ok(unsupportedChars.includes("#"));
});

test("S7: reports narrow bars, skips zero bar (keeps label), rejects negatives, and scales 0..1 by real max", () => {
  const denseChart: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Dense",
    dataPoints: Array.from({ length: 12 }, (_, idx) => ({
      label: `${idx}`,
      x: idx,
      y: idx + 1,
    })),
  };
  const dense = compileChart(denseChart, DEFAULT_PLATE_CONFIG);
  assert.ok(dense.compileIssues.some((i) => i.id === "bar-width-below-min"));

  const zeroNegChart: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Zero Neg",
    dataPoints: [
      { label: "Z", x: 1, y: 0 },
      { label: "N", x: 2, y: -4 },
      { label: "P", x: 3, y: 0.8 },
    ],
  };
  const zn = compileChart(zeroNegChart, DEFAULT_PLATE_CONFIG);
  assert.equal(zn.elements.some((el) => el.id === "bar-0"), false);
  assert.equal(zn.elements.some((el) => el.id === "braille-label-0"), true);
  assert.equal(zn.elements.some((el) => el.id === "bar-1"), false);
  assert.ok(zn.compileIssues.some((i) => i.id === "negative-bar-1"));

  const unitChart: ChartSemanticData = {
    ...SAMPLE_CHART,
    title: "Unit",
    dataPoints: [
      { label: "A", x: 1, y: 0.2 },
      { label: "B", x: 2, y: 0.8 },
    ],
  };
  const unit = compileChart(unitChart, DEFAULT_PLATE_CONFIG);
  const barA = unit.elements.find((el) => el.id === "bar-0")!;
  const barB = unit.elements.find((el) => el.id === "bar-1")!;
  const hA = barA.boundsMm.maxY - barA.boundsMm.minY;
  const hB = barB.boundsMm.maxY - barB.boundsMm.minY;
  assert.ok(Math.abs(hB / hA - 4) < 1e-4, `Expected 4:1 ratio for 0.8 vs 0.2, got ${hB / hA}`);
  assert.ok(hB > 40, `Expected 0.8 bar to scale to full plot height, got ${hB}`);
});

test("S8: every sub-mesh is a closed 2-manifold with positive signed volume", () => {
  const { group } = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const cross = new THREE.Vector3();

  let meshCount = 0;
  let totalEdges = 0;
  let nonManifoldEdges = 0;
  let nonPositiveVolumes = 0;

  group.updateWorldMatrix(true, true);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount++;

    const pos = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : pos.count;
    const edgeCounts = new Map<string, number>();
    let signedVolume6 = 0;

    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = index ? index.getX(i) : i;
      const i1 = index ? index.getX(i + 1) : i + 1;
      const i2 = index ? index.getX(i + 2) : i + 2;

      va.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      vb.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      vc.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      cross.crossVectors(vb, vc);
      signedVolume6 += va.dot(cross);

      const ka = quantizeVertex(va);
      const kb = quantizeVertex(vb);
      const kc = quantizeVertex(vc);

      for (const key of [edgeKey(ka, kb), edgeKey(kb, kc), edgeKey(kc, ka)]) {
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
    }

    if (signedVolume6 <= 0) {
      nonPositiveVolumes++;
    }

    for (const c of edgeCounts.values()) {
      totalEdges++;
      if (c !== 2) {
        nonManifoldEdges++;
      }
    }
  });

  console.log(
    `[closed-mesh] meshes=${meshCount}, uniqueEdges=${totalEdges}, nonManifoldEdges=${nonManifoldEdges}, nonPositiveVolumes=${nonPositiveVolumes}`,
  );
  assert.ok(meshCount > 0);
  assert.ok(totalEdges > 0);
  assert.equal(nonManifoldEdges, 0);
  assert.equal(nonPositiveVolumes, 0);
});
