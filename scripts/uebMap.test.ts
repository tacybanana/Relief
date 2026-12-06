import test from "node:test";
import assert from "node:assert/strict";
// Node --experimental-strip-types resolves the explicit .ts extension at runtime.
// tsc would require allowImportingTsExtensions, which this project's tsconfig
// does not enable, so suppress that single diagnostic here.
// @ts-expect-error TS5097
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

test("NASA uses one capitals word indicator", () => {
  assert.deepEqual(textToBraille("NASA").cells, [
    [6, 6],
    [1, 3, 4, 5],
    [1],
    [2, 3, 4],
    [1],
  ]);
});

test("CO2 uses capitals word for CO then numeric for 2", () => {
  assert.deepEqual(textToBraille("CO2").cells, [
    [6, 6],
    [1, 4],
    [1, 3, 5],
    [3, 4, 5, 6],
    [1, 2],
  ]);
});

test("-5 uses the UEB minus sign, not a hyphen", () => {
  assert.deepEqual(textToBraille("-5").cells, [
    [5],
    [3, 6],
    [3, 4, 5, 6],
    [1, 5],
  ]);
});

test("5 - 3 spaced numbers use the UEB minus sign", () => {
  assert.deepEqual(textToBraille("5 - 3").cells, [
    [3, 4, 5, 6],
    [1, 5],
    [],
    [5],
    [3, 6],
    [],
    [3, 4, 5, 6],
    [1, 4],
  ]);
});

test("4.b keeps grade 1 mode through the period", () => {
  assert.deepEqual(textToBraille("4.b").cells, [
    [3, 4, 5, 6],
    [1, 4, 5],
    [2, 5, 6],
    [5, 6],
    [1, 2],
  ]);
});

test("leading .5 puts the numeric indicator before the decimal point", () => {
  assert.deepEqual(textToBraille(".5").cells, [
    [3, 4, 5, 6],
    [2, 5, 6],
    [1, 5],
  ]);
});

test("18-24 keeps a hyphen and a fresh numeric indicator", () => {
  assert.deepEqual(textToBraille("18-24").cells, [
    [3, 4, 5, 6],
    [1],
    [1, 2, 5],
    [3, 6],
    [3, 4, 5, 6],
    [1, 2],
    [1, 4, 5],
  ]);
});

test("1-5 keeps a hyphen between numbers", () => {
  assert.deepEqual(textToBraille("1-5").cells, [
    [3, 4, 5, 6],
    [1],
    [3, 6],
    [3, 4, 5, 6],
    [1, 5],
  ]);
});

test("2020-2024 keeps a hyphen between ranges", () => {
  assert.deepEqual(textToBraille("2020-2024").cells, [
    [3, 4, 5, 6],
    [1, 2],
    [2, 4, 5],
    [1, 2],
    [2, 4, 5],
    [3, 6],
    [3, 4, 5, 6],
    [1, 2],
    [2, 4, 5],
    [1, 2],
    [1, 4, 5],
  ]);
});

test("a-5 keeps a hyphen after a letter", () => {
  assert.deepEqual(textToBraille("a-5").cells, [
    [1],
    [3, 6],
    [3, 4, 5, 6],
    [1, 5],
  ]);
});

test("(-5) still uses the minus sign after a parenthesis", () => {
  assert.deepEqual(textToBraille("(-5)").cells, [
    [5],
    [1, 2, 6],
    [5],
    [3, 6],
    [3, 4, 5, 6],
    [1, 5],
    [5],
    [3, 4, 5],
  ]);
});

test("unsupported character is reported, not thrown", () => {
  assert.deepEqual(textToBraille("€"), { cells: [], unsupported: ["€"] });
});
