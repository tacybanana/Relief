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

test("compileChart is deterministic and produces byte-identical STL", () => {
  const first = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  const second = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);

  const stl1 = Buffer.from(exportGroupToStl(first.group));
  const stl2 = Buffer.from(exportGroupToStl(second.group));

  assert.ok(stl1.byteLength > 84);
  assert.equal(Buffer.compare(stl1, stl2), 0);
});

test("compileChart passes validateMesh and keeps all vertices within plate bounds", () => {
  const { group, elements } = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  const report = validateMesh(group);

  assert.equal(report.ok, true);
  assert.ok(report.triangleCount > 0);
  assert.equal(report.nanVertexCount, 0);
  assert.equal(report.invalidNormalCount, 0);
  assert.ok(elements.some((el) => el.kind === "bar"));
  assert.ok(elements.some((el) => el.kind === "braille-title"));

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
});

test("every sub-mesh is a closed 2-manifold (every edge shared by exactly 2 triangles)", () => {
  const { group } = compileChart(SAMPLE_CHART, DEFAULT_PLATE_CONFIG);
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();

  let meshCount = 0;
  let totalEdges = 0;
  let nonManifoldEdges = 0;

  group.updateWorldMatrix(true, true);
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount++;

    const pos = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : pos.count;
    const edgeCounts = new Map<string, number>();

    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = index ? index.getX(i) : i;
      const i1 = index ? index.getX(i + 1) : i + 1;
      const i2 = index ? index.getX(i + 2) : i + 2;

      va.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      vb.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      vc.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      const ka = quantizeVertex(va);
      const kb = quantizeVertex(vb);
      const kc = quantizeVertex(vc);

      for (const key of [edgeKey(ka, kb), edgeKey(kb, kc), edgeKey(kc, ka)]) {
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
    }

    for (const c of edgeCounts.values()) {
      totalEdges++;
      if (c !== 2) {
        nonManifoldEdges++;
      }
    }
  });

  console.log(
    `[closed-mesh] meshes=${meshCount}, uniqueEdges=${totalEdges}, nonManifoldEdges=${nonManifoldEdges}`,
  );
  assert.ok(meshCount > 0);
  assert.ok(totalEdges > 0);
  assert.equal(nonManifoldEdges, 0);
});
