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
 * - Capital indicator (dot 6): section 8.
 * - Numeric indicator (3-4-5-6) and a-j digits: section 6.
 * - Grade 1 symbol indicator (5-6) before a-j after a number: section 6.
 * - Punctuation: section 7 (period/decimal 2-5-6, comma 2, hyphen 3-6,
 *   colon 2-5, question mark 2-3-6).
 * - Percent 4-6 + 3-5-6, slash 4-5-6 + 3-4, parentheses 5 + 1-2-6 / 5 + 3-4-5.
 */

export type BrailleCell = readonly number[];

const CAPITAL: BrailleCell = [6];
const NUMERIC: BrailleCell = [3, 4, 5, 6];
const GRADE_1: BrailleCell = [5, 6];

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

export function textToBraille(text: string): {
  cells: BrailleCell[];
  unsupported: string[];
} {
  const cells: BrailleCell[] = [];
  const unsupported: string[] = [];
  let inNumber = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    // Decimal point stays inside a numeric run; a standalone period does not.
    if (ch === "." && inNumber && isDigit(text[i + 1])) {
      cells.push(DECIMAL);
      continue;
    }

    // A comma between digits also continues numeric mode, so no second numeric
    // indicator is emitted for e.g. 1,000 (UEB Rulebook 6.2.1, 6.3.1).
    if (ch === "," && inNumber && isDigit(text[i + 1])) {
      cells.push(COMMA);
      continue;
    }

    if (isDigit(ch)) {
      if (!inNumber) {
        cells.push(NUMERIC);
        inNumber = true;
      }
      cells.push(LETTERS[digitToLetter(ch)]);
      continue;
    }

    if (isLetter(ch)) {
      const lower = ch.toLowerCase();
      // Grade 1 indicator only precedes a lowercase a-j after a digit, period
      // or comma. An uppercase letter's capital indicator (dot 6) already ends
      // numeric mode, so no grade 1 indicator is used (UEB Rulebook 6.5.2;
      // e.g. 3B -> ⠼⠉⠠⠃).
      if (inNumber && ch === lower && "abcdefghij".includes(lower)) {
        cells.push(GRADE_1);
      }
      inNumber = false;
      if (ch !== lower) {
        cells.push(CAPITAL);
      }
      cells.push(LETTERS[lower]);
      continue;
    }

    inNumber = false;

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
