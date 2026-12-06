import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { compileChart, computeNiceTicks, computeNiceTicksForCount, formatTickValue } from "../src/lib/compiler/chartGeometry.ts";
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

const SAMPLE_LINE_CHART: ChartSemanticData = {
  chartType: "line",
  title: "Velocity vs Time",
  xAxisLabel: "Time s",
  yAxisLabel: "m/s",
  dataPoints: [
    { x: 0, y: 0 },
    { x: 2, y: 4.5 },
    { x: 4, y: 3.2 },
    { x: 6, y: 9.8 },
    { x: 8, y: 12.1 },
  ],
  confidence: 1,
  audioScript: "Line chart of velocity over time.",
};

const SAMPLE_SCATTER_CHART: ChartSemanticData = {
  chartType: "scatter",
  title: "Height vs Mass",
  xAxisLabel: "Mass kg",
  yAxisLabel: "Height cm",
  dataPoints: [
    { x: 45, y: 152 },
    { x: 58, y: 165 },
    { x: 64, y: 171 },
    { x: 75, y: 179 },
    { x: 88, y: 185 },
  ],
  confidence: 1,
  audioScript: "Scatter plot of height versus mass.",
};

function assertClosedManifoldGroup(group: THREE.Group, label: string) {
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let meshCount = 0;
  let totalEdges = 0;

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

    assert.ok(signedVolume6 > 0, `${label} ${mesh.name} non-positive volume: ${signedVolume6}`);
    for (const c of edgeCounts.values()) {
      totalEdges++;
      assert.equal(c, 2, `${label} ${mesh.name} non-manifold edge count ${c}`);
    }
  });
  assert.ok(meshCount > 0 && totalEdges > 0);
}

test("line chart: deterministic STL, closed meshes, capsule contract, shared groupId, axis labels", () => {
  const res1 = compileChart(SAMPLE_LINE_CHART, DEFAULT_PLATE_CONFIG);
  const res2 = compileChart(SAMPLE_LINE_CHART, DEFAULT_PLATE_CONFIG);

  const stl1 = Buffer.from(exportGroupToStl(res1.group));
  const stl2 = Buffer.from(exportGroupToStl(res2.group));
  assert.equal(Buffer.compare(stl1, stl2), 0);
  assert.equal(validateMesh(res1.group).ok, true);
  assertAllVerticesInPlateBounds(res1.group);
  assertClosedManifoldGroup(res1.group, "line");

  assert.ok(res1.elements.some((el) => el.kind === "axis" && el.shape.type === "rect"));
  assert.ok(res1.elements.some((el) => el.kind === "tick" && el.shape.type === "rect"));
  assert.ok(res1.elements.some((el) => el.id === "braille-x-axis"));
  assert.ok(res1.elements.some((el) => el.id === "braille-y-axis"));

  const segs = res1.elements.filter((el) => el.kind === "line-segment");
  assert.equal(segs.length, SAMPLE_LINE_CHART.dataPoints.length - 1);
  for (let i = 0; i < segs.length; i++) {
    assert.equal(segs[i].shape.type, "capsule");
    assert.equal(segs[i].groupId, "line-series-0");
    if (i > 0) {
      const prev = segs[i - 1].shape;
      const curr = segs[i].shape;
      if (prev.type === "capsule" && curr.type === "capsule") {
        assert.ok(Math.abs(prev.bx - curr.ax) < 1e-6);
        assert.ok(Math.abs(prev.by - curr.ay) < 1e-6);
      }
    }
  }
});

test("scatter chart: deterministic STL, closed meshes, circle contract, in-bounds", () => {
  const res1 = compileChart(SAMPLE_SCATTER_CHART, DEFAULT_PLATE_CONFIG);
  const res2 = compileChart(SAMPLE_SCATTER_CHART, DEFAULT_PLATE_CONFIG);

  const stl1 = Buffer.from(exportGroupToStl(res1.group));
  const stl2 = Buffer.from(exportGroupToStl(res2.group));
  assert.equal(Buffer.compare(stl1, stl2), 0);
  assert.equal(validateMesh(res1.group).ok, true);
  assertAllVerticesInPlateBounds(res1.group);
  assertClosedManifoldGroup(res1.group, "scatter");

  const pts = res1.elements.filter((el) => el.kind === "scatter-point");
  assert.equal(pts.length, SAMPLE_SCATTER_CHART.dataPoints.length);
  for (const pt of pts) {
    assert.equal(pt.shape.type, "circle");
    if (pt.shape.type === "circle") {
      assert.equal(pt.shape.radiusMm, DEFAULT_PLATE_CONFIG.pointDiameterMm / 2);
    }
  }
});

test("unsupported chart: does not throw and returns empty plate with compileIssue", () => {
  const unsupported: ChartSemanticData = {
    chartType: "unsupported",
    title: "Cell Diagram",
    xAxisLabel: "",
    yAxisLabel: "",
    dataPoints: [],
    confidence: 0.9,
    audioScript: "Biological cell diagram.",
    unsupportedReason: "Organic anatomy diagram is not a STEM bar/line/scatter chart.",
  };
  const res = compileChart(unsupported, DEFAULT_PLATE_CONFIG);
  assert.equal(validateMesh(res.group).ok, true);
  assert.ok(res.compileIssues.length >= 1);
  assert.equal(res.elements.some((el) => el.kind === "bar" || el.kind === "line-segment" || el.kind === "scatter-point"), false);
});

test("nice tick values and compact formatting across sample ranges", () => {
  assert.deepEqual(computeNiceTicks(0, 9.8), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(computeNiceTicks(0, 24.8), [0, 10, 20, 30]);
  assert.deepEqual(computeNiceTicks(45, 88), [40, 60, 80, 100]);
  assert.deepEqual(computeNiceTicks(-5, 5), [-5, 0, 5]);
  assert.equal(formatTickValue(2.5), "2.5");
  assert.equal(formatTickValue(-0), "0");
  assert.equal(formatTickValue(0.30000000000000004), "0.3");
});

test("Braille Y-tick (all types) and X-tick (line/scatter) labels are in-bounds and >= 3 mm clear", () => {
  const barRes = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  assert.ok(barRes.elements.some((el) => el.id.startsWith("braille-y-tick-")));
  assert.equal(barRes.elements.some((el) => el.id.startsWith("braille-x-tick-")), false);

  for (const sample of [SAMPLE_CHART, SAMPLE_LINE_CHART, SAMPLE_SCATTER_CHART]) {
    const res = compileChart(sample, DEFAULT_PLATE_CONFIG);
    assert.equal(res.compileIssues.length, 0, `Unexpected issues for ${sample.chartType}`);
    assertAllVerticesInPlateBounds(res.group);
    assert.ok(res.elements.some((el) => el.id.startsWith("braille-y-tick-")));
    if (sample.chartType !== "bar") {
      assert.ok(res.elements.some((el) => el.id.startsWith("braille-x-tick-")));
    }

    const brailleLabels = res.elements.filter(
      (el) => el.kind === "braille-title" || el.kind === "braille-label",
    );
    const nonBraille = res.elements.filter(
      (el) => el.kind !== "braille-title" && el.kind !== "braille-label",
    );
    for (const br of brailleLabels) {
      for (const nb of nonBraille) {
        const gap = rectGap2D(br.boundsMm, nb.boundsMm);
        assert.ok(
          gap >= DEFAULT_PLATE_CONFIG.minBrailleClearanceMm - 1e-4,
          `${sample.chartType}: ${br.id} too close to ${nb.id}: ${gap.toFixed(3)} mm`,
        );
      }
    }
  }
});

test("B1: line and scatter data-to-tick edge gaps >= minTactileGapMm including min x=0, y=0", () => {
  const zeroOriginScatter: ChartSemanticData = {
    chartType: "scatter",
    title: "Zero Origin",
    xAxisLabel: "X",
    yAxisLabel: "Y",
    dataPoints: [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
      { x: 10, y: 10 },
    ],
    confidence: 1,
    audioScript: "Scatter from origin.",
  };

  for (const sample of [SAMPLE_LINE_CHART, SAMPLE_SCATTER_CHART, zeroOriginScatter]) {
    const res = compileChart(sample, DEFAULT_PLATE_CONFIG);
    const dataEls = res.elements.filter(
      (el) => el.kind === "line-segment" || el.kind === "scatter-point",
    );
    const tickEls = res.elements.filter((el) => el.kind === "tick");
    assert.ok(dataEls.length > 0 && tickEls.length > 0);
    for (const d of dataEls) {
      for (const t of tickEls) {
        const gap = rectGap2D(d.boundsMm, t.boundsMm);
        assert.ok(
          gap >= DEFAULT_PLATE_CONFIG.minTactileGapMm - 1e-4,
          `${sample.title}: ${d.id} too close to ${t.id}: ${gap.toFixed(3)} mm`,
        );
      }
    }
  }
});

test("S1: empty/all-zero charts emit no-plottable-data issue; single-point line emits scatter-point", () => {
  const emptyCases: ChartSemanticData[] = [
    { ...SAMPLE_CHART, dataPoints: [] },
    { ...SAMPLE_CHART, dataPoints: [{ label: "A", x: 1, y: 0 }, { label: "B", x: 2, y: 0 }] },
    { ...SAMPLE_LINE_CHART, dataPoints: [] },
    { ...SAMPLE_SCATTER_CHART, dataPoints: [] },
  ];
  for (const c of emptyCases) {
    const res = compileChart(c, DEFAULT_PLATE_CONFIG);
    assert.ok(
      res.compileIssues.some((i) => i.id === "no-plottable-data" && i.kind === "out-of-bounds"),
      `Expected no-plottable-data issue for ${c.chartType}`,
    );
  }

  const singleLine: ChartSemanticData = {
    ...SAMPLE_LINE_CHART,
    dataPoints: [{ x: 3, y: 7 }],
  };
  const res = compileChart(singleLine, DEFAULT_PLATE_CONFIG);
  assert.equal(res.elements.some((el) => el.id === "line-point-0" && el.kind === "scatter-point"), true);
  assert.equal(validateMesh(res.group).ok, true);
});

test("Y-axis tick labels never overlap across representative y ranges", () => {
  const ranges: Array<{ name: string; ys: number[] }> = [
    { name: "0..1", ys: [0, 0.5, 1] },
    { name: "0..100", ys: [0, 50, 100] },
    { name: "0..9.8", ys: [0, 4.9, 9.8] },
    { name: "-5..5", ys: [-5, 0, 5] },
  ];

  for (const range of ranges) {
    const chart: ChartSemanticData = {
      chartType: "scatter",
      title: "Range",
      xAxisLabel: "x",
      yAxisLabel: "y",
      dataPoints: range.ys.map((y, i) => ({ x: i * 10, y })),
      confidence: 1,
      audioScript: "Representative numeric range.",
    };
    const compiled = compileChart(chart, DEFAULT_PLATE_CONFIG);
    assert.equal(
      compiled.compileIssues.filter((issue) => issue.id.startsWith("y-tick-overlap")).length,
      0,
      `${range.name}: unexpected y-tick overlap issue`,
    );

    const yLabels = compiled.elements
      .filter((el) => el.id.startsWith("braille-y-tick-"))
      .sort((a, b) => a.boundsMm.minY - b.boundsMm.minY);
    assert.ok(yLabels.length >= 2, `${range.name}: expected at least two y labels`);
    for (let i = 1; i < yLabels.length; i++) {
      const gap = yLabels[i].boundsMm.minY - yLabels[i - 1].boundsMm.maxY;
      assert.ok(gap >= -1e-6, `${range.name}: y labels overlap by ${-gap.toFixed(3)} mm`);
    }
  }
});

test("2-line category labels wrap at word boundaries and stay clear/deterministic", () => {
  const chart: ChartSemanticData = {
    chartType: "bar",
    title: "Wrap",
    xAxisLabel: "Cat",
    yAxisLabel: "Val",
    dataPoints: [
      { label: "Alpha Bravo", x: 1, y: 10 },
      { label: "Delta Echo", x: 2, y: 20 },
      { label: "Bravo Lima", x: 3, y: 30 },
    ],
    confidence: 1,
    audioScript: "Bar chart with wrapped category labels.",
  };

  const res = compileChart(chart, DEFAULT_PLATE_CONFIG);
  assert.equal(res.compileIssues.length, 0, JSON.stringify(res.compileIssues));
  assert.equal(validateMesh(res.group).ok, true);
  assertAllVerticesInPlateBounds(res.group);
  assertClosedManifoldGroup(res.group, "wrapped-category");
  for (let i = 0; i < chart.dataPoints.length; i++) {
    assert.ok(
      res.elements.some((el) => el.id === `braille-label-${i}`),
      `missing first wrapped line for bar ${i}`,
    );
    assert.ok(
      res.elements.some((el) => el.id === `braille-label-${i}-2`),
      `missing second wrapped line for bar ${i}`,
    );
  }

  const again = compileChart(chart, DEFAULT_PLATE_CONFIG);
  assert.equal(
    Buffer.compare(
      Buffer.from(exportGroupToStl(res.group)),
      Buffer.from(exportGroupToStl(again.group)),
    ),
    0,
  );
});

test("computeNiceTicksForCount caps ticks while bracketing the data range", () => {
  const cases: Array<[number, number, number]> = [
    [0, 100, 5],
    [0, 9.8, 5],
    [0, 1, 5],
    [-5, 5, 4],
    [3, 4.2, 2],
  ];
  for (const [lo, hi, cap] of cases) {
    const ticks = computeNiceTicksForCount(lo, hi, cap);
    assert.ok(ticks.length >= 2 && ticks.length <= cap, `${lo}..${hi}: count ${ticks.length}`);
    assert.ok(ticks[0] <= lo + 1e-9, `${lo}..${hi}: first tick ${ticks[0]} > ${lo}`);
    assert.ok(
      ticks[ticks.length - 1] >= hi - 1e-9,
      `${lo}..${hi}: last tick ${ticks[ticks.length - 1]} < ${hi}`,
    );
  }
});

test("default tactile and Braille clearances remain 3 mm", () => {
  assert.equal(DEFAULT_PLATE_CONFIG.minTactileGapMm, 3);
  assert.equal(DEFAULT_PLATE_CONFIG.minBrailleClearanceMm, 3);
});

