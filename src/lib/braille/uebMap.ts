/**
 * Deterministic text -> Unified English Braille (UEB) Grade 1 (uncontracted)
 * 6-dot cell map. Pure TypeScript: no LLM, no network, no dependencies.
 *
 * Cell encoding: ascending dot numbers 1..6. An empty array is a blank cell
 * (space). Unknown characters never throw; they are collected in `unsupported`.
 *
 * Code references (The Rules of Unified English Braille, 2nd ed. 2013,
 * International Council on English Braille, iceb.org):
 * - Letters: standard 6-dot English Braille alphabet.
 * - Capital indicator (dot 6): 8.3.1. Capitals word indicator (6,6) for two or
 *   more successive capitals: 8.4.1-8.4.2.
 * - Numeric indicator (3-4-5-6) and a-j digits: section 6. Numeric indicator
 *   before a leading decimal point: 6.4.1. Comma/period continue numeric mode:
 *   6.2.1, 6.3.1. Grade 1 indicator after a digit/period/comma: 6.5.2.
 * - Minus sign (dot 5 then 3-6): 3.17, 11.2. Hyphen (3-6): 7.2; a hyphen
 *   terminates numeric mode (6.3.1), so a following number reuses the indicator.
 * - Punctuation: section 7 (period/decimal 2-5-6, comma 2, hyphen 3-6,
 *   colon 2-5, question mark 2-3-6).
 * - Percent 4-6 + 3-5-6, slash 4-5-6 + 3-4, parentheses 5 + 1-2-6 / 5 + 3-4-5.
 */

export type BrailleCell = readonly number[];

const CAPITAL: BrailleCell = [6];
const CAPITAL_WORD: BrailleCell = [6, 6];
const NUMERIC: BrailleCell = [3, 4, 5, 6];
const GRADE_1: BrailleCell = [5, 6];
const MINUS_PREFIX: BrailleCell = [5];
const MINUS_ROOT: BrailleCell = [3, 6];

const LETTERS: Record<string, BrailleCell> = {
  a: [1],
  b: [1, 2],
  c: [1, 4],
  d: [1, 4, 5],
  e: [1, 5],
  f: [1, 2, 4],
  g: [1, 2, 4, 5],
  h: [1, 2, 5],
  i: [2, 4],
  j: [2, 4, 5],
  k: [1, 3],
  l: [1, 2, 3],
  m: [1, 3, 4],
  n: [1, 3, 4, 5],
  o: [1, 3, 5],
  p: [1, 2, 3, 4],
  q: [1, 2, 3, 4, 5],
  r: [1, 2, 3, 5],
  s: [2, 3, 4],
  t: [2, 3, 4, 5],
  u: [1, 3, 6],
  v: [1, 2, 3, 6],
  w: [2, 4, 5, 6],
  x: [1, 3, 4, 6],
  y: [1, 3, 4, 5, 6],
  z: [1, 3, 5, 6],
};

const SYMBOLS: Record<string, BrailleCell[]> = {
  " ": [[]],
  ".": [[2, 5, 6]],
  ",": [[2]],
  "-": [[3, 6]],
  ":": [[2, 5]],
  "?": [[2, 3, 6]],
  "%": [[4, 6], [3, 5, 6]],
  "/": [[4, 5, 6], [3, 4]],
  "(": [[5], [1, 2, 6]],
  ")": [[5], [3, 4, 5]],
};

const DECIMAL: BrailleCell = [2, 5, 6];
const COMMA: BrailleCell = [2];

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isLetter(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z");
}

function digitToLetter(d: string): string {
  return d === "0" ? "j" : String.fromCharCode(96 + Number(d));
}

/**
 * A "-" is a minus sign only at the start of the text or after a space, "(" or
 * another operator, and only when a digit (or ".digit") follows. A "-" after a
 * digit or letter stays a hyphen, so numeric ranges keep dots 3-6.
 */
function isMinusSign(text: string, index: number): boolean {
  const prev = text.charAt(index - 1);
  const precedingQualifies =
    index === 0 || prev === " " || prev === "(" || "+-*/=<>×÷".includes(prev);
  if (!precedingQualifies) {
    return false;
  }
  let next = index + 1;
  while (next < text.length && text.charAt(next) === " ") next++;
  const nextChar = text.charAt(next);
  if (isDigit(nextChar)) {
    return true;
  }
  return nextChar === "." && isDigit(text.charAt(next + 1));
}

export function textToBraille(text: string): {
  cells: BrailleCell[];
  unsupported: string[];
} {
  const cells: BrailleCell[] = [];
  const unsupported: string[] = [];
  let inNumber = false;
  let afterNumber = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    // A period keeps numeric mode (6.2.1). A leading ".5" takes the numeric
    // indicator before the decimal point (6.4.1; e.g. .7 -> ⠼⠲⠛).
    if (ch === ".") {
      if (inNumber || isDigit(text.charAt(i + 1))) {
        if (!inNumber) {
          cells.push(NUMERIC);
          inNumber = true;
        }
        cells.push(DECIMAL);
        afterNumber = true;
        continue;
      }
    } else if (ch === ",") {
      // A comma continues numeric mode, so 1,000 needs no second indicator
      // (6.2.1, 6.3.1).
      if (inNumber) {
        cells.push(COMMA);
        afterNumber = true;
        continue;
      }
    }

    if (isDigit(ch)) {
      if (!inNumber) {
        cells.push(NUMERIC);
        inNumber = true;
      }
      cells.push(LETTERS[digitToLetter(ch)]);
      afterNumber = true;
      continue;
    }

    if (isLetter(ch)) {
      const isUpper = ch >= "A" && ch <= "Z";

      if (isUpper) {
        let runEnd = i;
        while (
          runEnd < text.length &&
          text.charAt(runEnd) >= "A" &&
          text.charAt(runEnd) <= "Z"
        ) {
          runEnd++;
        }
        const runLength = runEnd - i;
        const next = text.charAt(runEnd);
        const followedByLowercase = next >= "a" && next <= "z";

        // Two or more successive capitals forming a word use the capitals word
        // indicator (6,6) once (8.4.1). A nonalphabetic symbol such as a digit
        // terminates it without a terminator (8.4.2), so CO2 -> ⠠⠠⠉⠕⠼⠃.
        if (runLength >= 2 && !followedByLowercase) {
          cells.push(CAPITAL_WORD);
          for (let k = i; k < runEnd; k++) {
            cells.push(LETTERS[text.charAt(k).toLowerCase()]);
          }
          i = runEnd - 1;
          inNumber = false;
          afterNumber = false;
          continue;
        }

        // A single capital keeps dot 6 (8.3.1).
        cells.push(CAPITAL);
        cells.push(LETTERS[ch.toLowerCase()]);
        inNumber = false;
        afterNumber = false;
        continue;
      }

      // Grade 1 indicator before a lowercase a-j that follows a digit, period
      // or comma while grade 1 mode is in effect (6.5.2).
      if (afterNumber && "abcdefghij".includes(ch)) {
        cells.push(GRADE_1);
      }
      inNumber = false;
      afterNumber = false;
      cells.push(LETTERS[ch]);
      continue;
    }

    if (ch === "-") {
      // Minus sign is dot 5 then 3-6, distinct from the hyphen (3.17, 11.2).
      // A hyphen is not a numeric-mode symbol, so it terminates numeric mode
      // (6.3.1): 18-24 -> ⠼⠁⠓⠤⠼⠃⠙, with a second numeric indicator.
      if (isMinusSign(text, i)) {
        cells.push(MINUS_PREFIX);
        cells.push(MINUS_ROOT);
        inNumber = false;
        afterNumber = false;
        continue;
      }
      // Otherwise it is a hyphen; fall through to the punctuation table.
    }

    inNumber = false;
    afterNumber = false;

    const sequence = SYMBOLS[ch];
    if (!sequence) {
      // ponytail: dedupe by character; per-occurrence detail is not needed.
      if (!unsupported.includes(ch)) {
        unsupported.push(ch);
      }
      continue;
    }
    cells.push(...sequence);
  }

  return { cells, unsupported };
}
