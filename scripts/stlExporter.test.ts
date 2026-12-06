import assert from "node:assert/strict";
import test from "node:test";
import { BoxGeometry, Group, Mesh } from "three";
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { exportGroupToStl } from "../src/lib/compiler/stlExporter.ts";

test("exports a 10 x 10 x 2 mm box as 12 binary STL triangles", () => {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(10, 10, 2)));

  const buffer = exportGroupToStl(group);
  const view = new DataView(buffer);
  assert.equal(buffer.byteLength, 84 + 50 * 12);
  assert.equal(view.getUint32(80, true), 12);

  for (let offset = 84; offset < 84 + 48; offset += 4) {
    assert.ok(Number.isFinite(view.getFloat32(offset, true)));
  }
});
