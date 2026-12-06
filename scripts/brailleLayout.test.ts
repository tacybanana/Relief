import test from "node:test";
import assert from "node:assert/strict";
// Node --experimental-strip-types resolves the explicit .ts extension at runtime.
// tsc would require allowImportingTsExtensions, which this project's tsconfig
// does not enable, so suppress that single diagnostic here.
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { layoutBraille } from "../src/lib/braille/brailleLayout.ts";

const spacing = { dotSpacingMm: 2.5, cellSpacingMm: 6 };

test("single dot a sits at the origin", () => {
  const { dots, widthMm, heightMm } = layoutBraille(
    [[1]],
    { xMm: 10, yMm: 20 },
    spacing,
  );
  assert.deepEqual(dots, [{ xMm: 10, yMm: 20 }]);
  assert.equal(widthMm, 0);
  assert.equal(heightMm, 0);
});

test("l (1,2,3) stacks down the left column at 0, -s, -2s", () => {
  const { dots, widthMm, heightMm } = layoutBraille(
    [[1, 2, 3]],
    { xMm: 0, yMm: 0 },
    spacing,
  );
  assert.deepEqual(dots, [
    { xMm: 0, yMm: 0 },
    { xMm: 0, yMm: -2.5 },
    { xMm: 0, yMm: -5 },
  ]);
  assert.equal(widthMm, 0);
  assert.equal(heightMm, 5);
});

test("two cells ab offset b's dots by cellSpacingMm", () => {
  const { dots } = layoutBraille(
    [[1], [1, 2]],
    { xMm: 0, yMm: 0 },
    spacing,
  );
  assert.deepEqual(dots, [
    { xMm: 0, yMm: 0 },
    { xMm: 6, yMm: 0 },
    { xMm: 6, yMm: -2.5 },
  ]);
});

test("blank cell advances without dots", () => {
  const { dots } = layoutBraille(
    [[1], [], [1]],
    { xMm: 0, yMm: 0 },
    spacing,
  );
  assert.deepEqual(dots, [
    { xMm: 0, yMm: 0 },
    { xMm: 12, yMm: 0 },
  ]);
});
