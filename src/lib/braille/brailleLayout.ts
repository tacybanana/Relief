/**
 * Deterministic physical layout of Grade 1 Braille cells, in millimetres.
 * Pure TypeScript: no dependencies, no defaults.
 *
 * Standard 6-dot cell: dots 1-3 run top-to-bottom down the left column and
 * dots 4-6 down the right column. The origin is the center of dot 1 of the
 * first cell, +y points UP on the plate, so lower rows have smaller yMm.
 * Blank cells emit no dots but still advance one cell position.
 *
 * No BANA spacing constants live here; callers pass them in.
 */

import type { Vec2Mm } from "../../types/tactile";
import type { BrailleCell } from "./uebMap";

export function layoutBraille(
  cells: BrailleCell[],
  originMm: Vec2Mm,
  spacing: { dotSpacingMm: number; cellSpacingMm: number },
): { dots: Vec2Mm[]; widthMm: number; heightMm: number } {
  const { dotSpacingMm, cellSpacingMm } = spacing;
  const dots: Vec2Mm[] = [];

  for (let cellIndex = 0; cellIndex < cells.length; cellIndex++) {
    const cellOriginX = originMm.xMm + cellIndex * cellSpacingMm;
    for (const dot of cells[cellIndex]) {
      const column = dot <= 3 ? 0 : 1;
      const row = (dot - 1) % 3;
      dots.push({
        xMm: cellOriginX + column * dotSpacingMm,
        yMm: originMm.yMm - row * dotSpacingMm,
      });
    }
  }

  if (dots.length === 0) {
    return { dots, widthMm: 0, heightMm: 0 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { xMm, yMm } of dots) {
    if (xMm < minX) minX = xMm;
    if (xMm > maxX) maxX = xMm;
    if (yMm < minY) minY = yMm;
    if (yMm > maxY) maxY = yMm;
  }

  return { dots, widthMm: maxX - minX, heightMm: maxY - minY };
}
