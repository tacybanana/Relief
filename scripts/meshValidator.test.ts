import assert from "node:assert/strict";
import test from "node:test";
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh } from "three";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { validateMesh } from "../src/lib/validator/meshValidator.ts";

test("passes an indexed box with 12 triangles", () => {
  assert.deepEqual(validateMesh(new Mesh(new BoxGeometry(10, 10, 2))), {
    triangleCount: 12,
    nanVertexCount: 0,
    invalidNormalCount: 0,
    ok: true,
  });
});

test("fails a mesh with a non-finite vertex", () => {
  const geometry = new BoxGeometry(10, 10, 2);
  const position = geometry.getAttribute("position");

  for (const value of [NaN, Infinity]) {
    position.setX(0, value);
    const report = validateMesh(new Mesh(geometry));
    assert.equal(report.nanVertexCount, 1);
    assert.equal(report.ok, false);
  }
});

test("counts a collinear non-indexed triangle as degenerate", () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 2, 0, 0], 3));

  const report = validateMesh(new Mesh(geometry));
  assert.equal(report.triangleCount, 1);
  assert.equal(report.invalidNormalCount, 1);
  assert.equal(report.ok, false);
});

test("fails an empty group", () => {
  assert.equal(validateMesh(new Group()).ok, false);
});

test("counts faces collapsed by an ancestor's world transform", () => {
  const parent = new Group();
  const mesh = new Mesh(new BoxGeometry(10, 10, 2));
  parent.add(mesh);
  parent.scale.x = 0;

  const report = validateMesh(mesh);
  assert.equal(report.invalidNormalCount, 8);
  assert.equal(report.ok, false);
});

test("counts non-finite and non-unit stored normals once each", () => {
  const geometry = new BoxGeometry(10, 10, 2);
  const normal = geometry.getAttribute("normal");
  normal.setXYZ(0, NaN, 0, 0);
  normal.setXYZ(1, 0, 0, 0.998);
  normal.setXYZ(2, 0, 0, 1.0005);

  const report = validateMesh(new Mesh(geometry));
  assert.equal(report.invalidNormalCount, 2);
  assert.equal(report.ok, false);
});
