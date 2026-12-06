import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { commitNumericInput, isInvalidNumericDraft, parseLiveNumericInput } from "../src/lib/utils/parseNumericInput.ts";

test("parseLiveNumericInput preserves partial inputs as null", () => {
  assert.equal(parseLiveNumericInput(""), null);
  assert.equal(parseLiveNumericInput("-"), null);
  assert.equal(parseLiveNumericInput("+"), null);
  assert.equal(parseLiveNumericInput("."), null);
  assert.equal(parseLiveNumericInput(","), null);
  assert.equal(parseLiveNumericInput("1."), null);
  assert.equal(parseLiveNumericInput("1,"), null);
  assert.equal(parseLiveNumericInput("-3."), null);
  assert.equal(parseLiveNumericInput("1e"), null);
  assert.equal(parseLiveNumericInput("abc"), null);
});

test("parseLiveNumericInput parses complete finite numbers including single comma decimal", () => {
  assert.equal(parseLiveNumericInput("1.25"), 1.25);
  assert.equal(parseLiveNumericInput("1,25"), 1.25);
  assert.equal(parseLiveNumericInput("-3,5"), -3.5);
  assert.equal(parseLiveNumericInput("0.5"), 0.5);
  assert.equal(parseLiveNumericInput("-3"), -3);
  assert.equal(parseLiveNumericInput("0"), 0);
});

test("commitNumericInput handles trailing decimals, single comma, and rejects invalid strings", () => {
  assert.equal(commitNumericInput("1."), 1);
  assert.equal(commitNumericInput("1,"), 1);
  assert.equal(commitNumericInput("1,25"), 1.25);
  assert.equal(commitNumericInput("-3.5"), -3.5);
  assert.equal(commitNumericInput("1,2,3"), null);
  assert.equal(commitNumericInput("1.2,3"), null);
  assert.equal(commitNumericInput("12abc"), null);
  assert.equal(commitNumericInput(""), null);
  assert.equal(commitNumericInput("-"), null);
});

test("isInvalidNumericDraft flags non-numeric, multi-comma, and mixed separator strings", () => {
  assert.equal(isInvalidNumericDraft(""), false);
  assert.equal(isInvalidNumericDraft("-"), false);
  assert.equal(isInvalidNumericDraft("1."), false);
  assert.equal(isInvalidNumericDraft("1,25"), false);
  assert.equal(isInvalidNumericDraft("1,2,3"), true);
  assert.equal(isInvalidNumericDraft("1.2,3"), true);
  assert.equal(isInvalidNumericDraft("abc"), true);
  assert.equal(isInvalidNumericDraft("12abc"), true);
});
