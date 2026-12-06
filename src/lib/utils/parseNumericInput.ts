const STRICT_NUMERIC_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const PARTIAL_NUMERIC_PATTERN = /^[+-]?(?:(?:\d+(?:\.\d*)?|\.\d*)(?:[eE][+-]?\d*)?)?$/;

/**
 * Normalizes a single `,` decimal separator to `.` when there is no `.` and
 * exactly one `,`. Returns `null` for mixed `.` + `,` or multiple `,`.
 */
export function normalizeDecimalSeparator(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.includes(",")) {
    return trimmed;
  }
  if (trimmed.includes(".")) {
    return null;
  }
  const firstComma = trimmed.indexOf(",");
  if (firstComma !== trimmed.lastIndexOf(",")) {
    return null;
  }
  return `${trimmed.slice(0, firstComma)}.${trimmed.slice(firstComma + 1)}`;
}

/**
 * Returns `true` when a non-empty draft cannot be part of a valid number
 * (e.g., `"1,2,3"`, `"1.2,3"`, `"abc"`, `"12abc"`).
 */
export function isInvalidNumericDraft(raw: string): boolean {
  const normalized = normalizeDecimalSeparator(raw);
  if (normalized === null) {
    return true;
  }
  if (normalized === "") {
    return false;
  }
  return !PARTIAL_NUMERIC_PATTERN.test(normalized);
}

/**
 * Parses a numeric cell string during live typing without clobbering partial
 * inputs (`""`, `"-"`, `"+"`, `"1."`, `"1,"`, `"-."`). Returns `null` until complete.
 */
export function parseLiveNumericInput(raw: string): number | null {
  const normalized = normalizeDecimalSeparator(raw);
  if (normalized === null || normalized === "") {
    return null;
  }
  if (
    normalized === "-" ||
    normalized === "+" ||
    normalized === "." ||
    normalized === "-." ||
    normalized === "+." ||
    normalized.endsWith(".") ||
    /[eE][+-]?$/.test(normalized)
  ) {
    return null;
  }
  if (!STRICT_NUMERIC_PATTERN.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * Parses a numeric cell string on blur/commit (allows trailing decimal like `"1."` or `"1,"`).
 */
export function commitNumericInput(raw: string): number | null {
  const normalized = normalizeDecimalSeparator(raw);
  if (normalized === null || !STRICT_NUMERIC_PATTERN.test(normalized)) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
