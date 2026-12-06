/**
 * Parses a numeric cell string during live typing without clobbering partial
 * inputs (`""`, `"-"`, `"+"`, `"1."`, `"-."`). Returns `null` until complete.
 */
export function parseLiveNumericInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (
    trimmed === "" ||
    trimmed === "-" ||
    trimmed === "+" ||
    trimmed === "." ||
    trimmed === "-." ||
    trimmed === "+." ||
    trimmed.endsWith(".") ||
    /[eE][+-]?$/.test(trimmed)
  ) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/**
 * Parses a numeric cell string on blur/commit (allows trailing decimal like `"1."`).
 */
export function commitNumericInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (
    trimmed === "" ||
    trimmed === "-" ||
    trimmed === "+" ||
    trimmed === "." ||
    trimmed === "-." ||
    trimmed === "+."
  ) {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}
