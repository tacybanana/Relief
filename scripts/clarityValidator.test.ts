import assert from "node:assert/strict";
import test from "node:test";
import { BoxGeometry, Group, Mesh } from "three";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateChart, validateClarity } from "../src/lib/validator/clarityValidator.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "../src/lib/compiler/plateConfig.ts";
import type {
  CompileChartResult,
  TactileElementBounds,
} from "../src/lib/compiler/chartGeometry";
import type { CollisionIssue } from "../src/types/tactile";

const config = DEFAULT_PLATE_CONFIG;

function rectElement(
  id: string,
  kind: TactileElementBounds["kind"],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  groupId?: string,
): TactileElementBounds {
  return {
    id,
    kind,
    groupId,
    boundsMm: { minX, minY, maxX, maxY },
    shape: { type: "rect", minX, minY, maxX, maxY },
  };
}

function capsuleElement(
  id: string,
  kind: TactileElementBounds["kind"],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radiusMm: number,
  groupId?: string,
): TactileElementBounds {
  return {
    id,
    kind,
    groupId,
    boundsMm: {
      minX: Math.min(ax, bx) - radiusMm,
      minY: Math.min(ay, by) - radiusMm,
      maxX: Math.max(ax, bx) + radiusMm,
      maxY: Math.max(ay, by) + radiusMm,
    },
    shape: { type: "capsule", ax, ay, bx, by, radiusMm },
  };
}

function circleElement(
  id: string,
  kind: TactileElementBounds["kind"],
  cx: number,
  cy: number,
  radiusMm: number,
): TactileElementBounds {
  return {
    id,
    kind,
    boundsMm: {
      minX: cx - radiusMm,
      minY: cy - radiusMm,
      maxX: cx + radiusMm,
      maxY: cy + radiusMm,
    },
    shape: { type: "circle", cx, cy, radiusMm },
  };
}

function pair(
  a: TactileElementBounds,
  b: TactileElementBounds,
): CollisionIssue[] {
  return validateClarity([a, b], config);
}

test("rect-rect: two bars 2 mm apart FAIL with gap 2.00", () => {
  const issues = pair(
    rectElement("bar-a", "bar", 40, 50, 44, 60),
    rectElement("bar-b", "bar", 46, 50, 50, 60),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 2);
  assert.deepEqual(issues[0].elementIds, ["bar-a", "bar-b"]);
  assert.equal(issues[0].positionMm.zMm, 0);
});

test("rect-rect: two bars 4 mm apart PASS", () => {
  const issues = pair(
    rectElement("bar-a", "bar", 40, 50, 44, 60),
    rectElement("bar-b", "bar", 48, 50, 52, 60),
  );
  assert.deepEqual(issues, []);
});

test("rect-capsule: bar to line segment gap 1.50", () => {
  const issues = pair(
    rectElement("bar-a", "bar", 40, 50, 44, 58),
    capsuleElement("line-a", "line-segment", 46.5, 52, 46.5, 56, 1, "g1"),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 1.5);
});

test("rect-circle: bar to scatter point gap 2.00", () => {
  const issues = pair(
    rectElement("bar-a", "bar", 40, 50, 44, 58),
    circleElement("dot-a", "scatter-point", 47, 54, 1),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 2);
});

test("capsule-capsule: parallel lines gap 1.50", () => {
  const issues = pair(
    capsuleElement("line-a", "line-segment", 40, 50, 44, 50, 0.75, "g1"),
    capsuleElement("line-b", "line-segment", 40, 53, 44, 53, 0.75, "g2"),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 1.5);
});

test("capsule-circle: line to scatter point gap 0.75", () => {
  const issues = pair(
    capsuleElement("line-a", "line-segment", 40, 50, 44, 50, 0.75, "g1"),
    circleElement("dot-a", "scatter-point", 42, 52.5, 1),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 0.75);
});

test("circle-circle: scatter points gap 0.50", () => {
  const issues = pair(
    circleElement("dot-a", "scatter-point", 40, 50, 1),
    circleElement("dot-b", "scatter-point", 42.5, 50, 1),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 0.5);
});

test("consecutive line segments sharing an endpoint are skipped", () => {
  const issues = validateClarity(
    [
      capsuleElement("line-segment-0", "line-segment", 40, 50, 50, 50, 0.6, "s"),
      capsuleElement("line-segment-1", "line-segment", 50, 50, 55, 53, 0.6, "s"),
    ],
    config,
  );
  assert.deepEqual(issues, []);
});

test("non-adjacent segments folding back within 1 mm FAIL", () => {
  const issues = validateClarity(
    [
      capsuleElement("line-segment-0", "line-segment", 40, 50, 50, 50, 0.5, "s"),
      capsuleElement("line-segment-1", "line-segment", 50, 50, 55, 55, 0.5, "s"),
      capsuleElement("line-segment-2", "line-segment", 55, 55, 40.5, 50.8, 0.5, "s"),
    ],
    config,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.deepEqual(issues[0].elementIds, ["line-segment-0", "line-segment-2"]);
});

test("scatter points 1 mm apart FAIL", () => {
  const issues = pair(
    circleElement("dot-a", "scatter-point", 40, 50, 1),
    circleElement("dot-b", "scatter-point", 43, 50, 1),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.equal(issues[0].measuredGapMm, 1);
});

test("braille label 2 mm from a bar is data-braille", () => {
  const issues = pair(
    rectElement("bar-a", "bar", 40, 50, 44, 58),
    rectElement("label-a", "braille-label", 46, 50, 50, 54),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-braille");
  assert.equal(issues[0].measuredGapMm, 2);
  assert.equal(issues[0].requiredGapMm, config.minBrailleClearanceMm);
});

test("braille-braille too close is data-braille label-label", () => {
  const issues = pair(
    rectElement("label-a", "braille-label", 40, 50, 44, 54),
    rectElement("label-b", "braille-label", 45, 50, 49, 54),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-braille");
  assert.match(issues[0].message, /label-label/);
  assert.equal(issues[0].measuredGapMm, 1);
});

test("structure-data touching by design is not an issue", () => {
  const issues = validateClarity(
    [
      rectElement("axis-y", "axis", 20, 50, 24, 54),
      rectElement("bar-a", "bar", 24, 50, 28, 58),
    ],
    config,
  );
  assert.deepEqual(issues, []);
});

test("bar resting on the x-axis is not an issue", () => {
  const issues = validateClarity(
    [
      rectElement("axis-x", "axis", 20, 50, 60, 51),
      rectElement("bar-0", "bar", 40, 50.5, 44, 60),
    ],
    config,
  );
  assert.deepEqual(issues, []);
});

test("line segment 0.5 mm above an x-tick is data-data FAIL", () => {
  const issues = pair(
    capsuleElement("line-segment-0", "line-segment", 39, 54, 43, 54, 0.5, "g1"),
    rectElement("tick-x-0", "tick", 40, 47, 41, 53),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.deepEqual(issues[0].elementIds, ["line-segment-0", "tick-x-0"]);
  assert.equal(issues[0].measuredGapMm, 0.5);
});

test("line segment 3 mm above an x-tick passes", () => {
  const issues = pair(
    capsuleElement("line-segment-0", "line-segment", 39, 56.5, 43, 56.5, 0.5, "g1"),
    rectElement("tick-x-0", "tick", 40, 47, 41, 53),
  );
  assert.deepEqual(issues, []);
});

test("scatter point 1 mm from a y-tick is data-data FAIL", () => {
  const issues = pair(
    circleElement("scatter-point-0", "scatter-point", 45, 50.5, 1),
    rectElement("tick-y-0", "tick", 37, 50, 43, 51),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.deepEqual(issues[0].elementIds, ["scatter-point-0", "tick-y-0"]);
  assert.equal(issues[0].measuredGapMm, 1);
});

test("bar vs its own category x-tick is skipped", () => {
  const issues = validateClarity(
    [
      rectElement("bar-0", "bar", 40, 50.5, 50, 60),
      rectElement("tick-x-0", "tick", 44.5, 47, 45.5, 53),
    ],
    config,
  );
  assert.deepEqual(issues, []);
});

test("bar vs a tick it does not sit on is data-data FAIL", () => {
  const issues = pair(
    rectElement("bar-0", "bar", 40, 50.5, 50, 60),
    rectElement("tick-x-1", "tick", 51, 47, 52, 53),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-data");
  assert.deepEqual(issues[0].elementIds, ["bar-0", "tick-x-1"]);
  assert.equal(issues[0].measuredGapMm, 1);
});

test("structure-braille too close is data-braille", () => {
  const issues = validateClarity(
    [
      rectElement("axis-x", "axis", 20, 50, 24, 54),
      rectElement("label-a", "braille-label", 25, 50, 29, 54),
    ],
    config,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "data-braille");
  assert.deepEqual(issues[0].elementIds, ["axis-x", "label-a"]);
});

test("element outside the margin is out-of-bounds", () => {
  const issues = validateClarity(
    [rectElement("bar-oob", "bar", -1, 50, 3, 60)],
    config,
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "out-of-bounds");
  assert.deepEqual(issues[0].elementIds, ["bar-oob"]);
});

test("output is deterministic and sorted by kind then id", () => {
  const elements = [
    rectElement("bar-a", "bar", 40, 50, 44, 60),
    rectElement("bar-b", "bar", 46, 50, 50, 60),
    rectElement("label-a", "braille-label", 46, 52, 50, 56),
    rectElement("bar-oob", "bar", -1, 50, 3, 60),
  ];
  const first = validateClarity(elements, config);
  const second = validateClarity(elements, config);
  assert.deepEqual(first, second);
  const kinds = first.map((issue) => issue.kind);
  assert.deepEqual(kinds, [...kinds].sort());
});

function compileResult(
  elements: TactileElementBounds[],
  group: Group,
  compileIssues: CollisionIssue[] = [],
): CompileChartResult {
  return {
    group,
    elements,
    compileIssues,
    unsupportedChars: [],
    compileTimeMs: 7,
  };
}

function validGroup(): Group {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(10, 10, 2)));
  return group;
}

test("validateChart PASS when no issues and mesh is valid", () => {
  const report = validateChart(compileResult([], validGroup()), config);
  assert.equal(report.status, "PASS");
  assert.deepEqual(report.clarityIssues, []);
  assert.equal(report.mesh.ok, true);
  assert.equal(report.compileTimeMs, 7);
});

test("validateChart FAIL on a clarity issue", () => {
  const report = validateChart(
    compileResult(
      [rectElement("bar-oob", "bar", -1, 50, 3, 60)],
      validGroup(),
    ),
    config,
  );
  assert.equal(report.status, "FAIL");
  assert.equal(report.clarityIssues.length, 1);
});

test("validateChart FAIL on a compile issue", () => {
  const compileIssue: CollisionIssue = {
    id: "compile-x",
    kind: "out-of-bounds",
    message: "compile problem",
    positionMm: { xMm: 0, yMm: 0, zMm: 0 },
    measuredGapMm: 0,
    requiredGapMm: 0,
    elementIds: ["x"],
  };
  const report = validateChart(
    compileResult([], validGroup(), [compileIssue]),
    config,
  );
  assert.equal(report.status, "FAIL");
  assert.deepEqual(report.clarityIssues, [compileIssue]);
});

test("validateChart FAIL when the mesh is invalid", () => {
  const report = validateChart(compileResult([], new Group()), config);
  assert.equal(report.status, "FAIL");
  assert.equal(report.mesh.ok, false);
});
