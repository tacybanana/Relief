import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { commitNumericInput, parseLiveNumericInput } from "../src/lib/utils/parseNumericInput.ts";

test("parseLiveNumericInput preserves partial inputs as null", () => {
  assert.equal(parseLiveNumericInput(""), null);
  assert.equal(parseLiveNumericInput("-"), null);
  assert.equal(parseLiveNumericInput("+"), null);
  assert.equal(parseLiveNumericInput("."), null);
  assert.equal(parseLiveNumericInput("1."), null);
  assert.equal(parseLiveNumericInput("-3."), null);
  assert.equal(parseLiveNumericInput("1e"), null);
  assert.equal(parseLiveNumericInput("abc"), null);
});

test("parseLiveNumericInput parses complete finite numbers", () => {
  assert.equal(parseLiveNumericInput("1.25"), 1.25);
  assert.equal(parseLiveNumericInput("0.5"), 0.5);
  assert.equal(parseLiveNumericInput("-3"), -3);
  assert.equal(parseLiveNumericInput(" 42 "), 42);
});

test("commitNumericInput accepts trailing decimal on blur and rejects empty/sign-only", () => {
  assert.equal(commitNumericInput("1."), 1);
  assert.equal(commitNumericInput("-3."), -3);
  assert.equal(commitNumericInput("1.25"), 1.25);
  assert.equal(commitNumericInput(""), null);
  assert.equal(commitNumericInput("-"), null);
});
