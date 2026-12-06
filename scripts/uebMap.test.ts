import test from "node:test";
import assert from "node:assert/strict";
// Node --experimental-strip-types resolves the explicit .ts extension at runtime.
// tsc would require allowImportingTsExtensions, which this project's tsconfig
// does not enable, so suppress that single diagnostic here.
// @ts-expect-error TS5097: Node's type stripping requires the .ts extension.
import { textToBraille } from "../src/lib/braille/uebMap.ts";

test("abc lowercase letters", () => {
  assert.deepEqual(textToBraille("abc").cells, [[1], [1, 2], [1, 4]]);
});

test("Hello uses the capital indicator", () => {
  assert.deepEqual(textToBraille("Hello").cells, [
    [6],
    [1, 2, 5],
    [1, 5],
    [1, 2, 3],
    [1, 2, 3],
    [1, 3, 5],
  ]);
});

test("2024 numeric indicator once, then a-j letters", () => {
  assert.deepEqual(textToBraille("2024").cells, [
    [3, 4, 5, 6],
    [1, 2],
    [2, 4, 5],
    [1, 2],
    [1, 4, 5],
  ]);
});

test("3.5 keeps one numeric run across the decimal point", () => {
  assert.deepEqual(textToBraille("3.5").cells, [
    [3, 4, 5, 6],
    [1, 4],
    [2, 5, 6],
    [1, 5],
  ]);
});

test("12a inserts the grade 1 indicator", () => {
  assert.deepEqual(textToBraille("12a").cells, [
    [3, 4, 5, 6],
    [1],
    [1, 2],
    [5, 6],
    [1],
  ]);
});

test("x-axis hyphen", () => {
  assert.deepEqual(textToBraille("x-axis").cells, [
    [1, 3, 4, 6],
    [3, 6],
    [1],
    [1, 3, 4, 6],
    [2, 4],
    [2, 3, 4],
  ]);
});

test("50% percent sign", () => {
  assert.deepEqual(textToBraille("50%").cells, [
    [3, 4, 5, 6],
    [1, 5],
    [2, 4, 5],
    [4, 6],
    [3, 5, 6],
  ]);
});

test("1,000 keeps numeric mode through the comma", () => {
  assert.deepEqual(textToBraille("1,000").cells, [
    [3, 4, 5, 6],
    [1],
    [2],
    [2, 4, 5],
    [2, 4, 5],
    [2, 4, 5],
  ]);
});

test("12A omits the grade 1 indicator before a capital", () => {
  assert.deepEqual(textToBraille("12A").cells, [
    [3, 4, 5, 6],
    [1],
    [1, 2],
    [6],
    [1],
  ]);
});

test("unsupported character is reported, not thrown", () => {
  assert.deepEqual(textToBraille("€"), { cells: [], unsupported: ["€"] });
});
