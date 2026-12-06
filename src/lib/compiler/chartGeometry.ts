import * as THREE from "three";
import type { ChartSemanticData, CollisionIssue, PlateConfig } from "../../types/tactile";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { layoutBraille } from "../braille/brailleLayout.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { textToBraille } from "../braille/uebMap.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { buildPlate, createRaisedBoxMesh, getPlotBounds } from "./plateBuilder.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "./plateConfig.ts";

export interface TactileElementBounds {
  id: string;
  kind: "bar" | "braille-title" | "braille-label";
  boundsMm: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

export interface CompileChartResult {
  group: THREE.Group;
  elements: TactileElementBounds[];
  compileIssues: CollisionIssue[];
  unsupportedChars: string[];
  compileTimeMs: number;
}

/**
 * Builds a closed, watertight low-poly Braille dome geometry (hemisphere cap
 * with `rings` latitude rings and `radialSegments` sides, plus an `embedMm`
 * bottom skirt and flat base cap). Origin is at (x=0, y=0, z=0) on the plate
 * top surface; base sits at z = -embedMm and apex at z = heightMm.
 */
export function createBrailleDotGeometry(
  baseDiameterMm: number,
  heightMm: number,
  embedMm: number,
  radialSegments = 8,
  rings = 3,
): THREE.BufferGeometry {
  const radius = baseDiameterMm / 2;
  const positions: number[] = [];
  const indices: number[] = [];

  const pushVertex = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    return idx;
  };

  // Bottom center vertex at z = -embedMm (index 0).
  const bottomCenter = pushVertex(0, 0, -embedMm);

  // Bottom ring at z = -embedMm.
  const bottomRing: number[] = [];
  for (let s = 0; s < radialSegments; s++) {
    const phi = (s / radialSegments) * Math.PI * 2;
    bottomRing.push(pushVertex(radius * Math.cos(phi), radius * Math.sin(phi), -embedMm));
  }

  // Bottom cap triangles (normal points -Z).
  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    indices.push(bottomCenter, bottomRing[next], bottomRing[s]);
  }

  // Dome rings from z = 0 (theta = 0) up toward apex (theta < PI/2).
  const domeRings: number[][] = [];
  for (let r = 0; r < rings; r++) {
    const theta = (r / rings) * (Math.PI / 2);
    const ringRadius = radius * Math.cos(theta);
    const z = heightMm * Math.sin(theta);
    const ring: number[] = [];
    for (let s = 0; s < radialSegments; s++) {
      const phi = (s / radialSegments) * Math.PI * 2;
      ring.push(pushVertex(ringRadius * Math.cos(phi), ringRadius * Math.sin(phi), z));
    }
    domeRings.push(ring);
  }

  // Connect bottom ring (-embedMm) to domeRings[0] (z = 0).
  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    const b0 = bottomRing[s];
    const b1 = bottomRing[next];
    const t0 = domeRings[0][s];
    const t1 = domeRings[0][next];
    indices.push(b0, b1, t1, b0, t1, t0);
  }

  // Connect consecutive dome rings.
  for (let r = 0; r < rings - 1; r++) {
    const lower = domeRings[r];
    const upper = domeRings[r + 1];
    for (let s = 0; s < radialSegments; s++) {
      const next = (s + 1) % radialSegments;
      indices.push(lower[s], lower[next], upper[next], lower[s], upper[next], upper[s]);
    }
  }

  // Top cap to apex at z = heightMm.
  const apex = pushVertex(0, 0, heightMm);
  const topRing = domeRings[rings - 1];
  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    indices.push(topRing[s], topRing[next], apex);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function measureBrailleSpanMm(cellCount: number, config: PlateConfig): number {
  if (cellCount <= 0) return 0;
  return (
    (cellCount - 1) * config.brailleCellSpacingMm +
    config.brailleDotSpacingMm +
    config.brailleDotBaseDiameterMm
  );
}

function wrapTitleLines(
  title: string,
  maxWidthMm: number,
  config: PlateConfig,
): { lines: string[]; overflowed: boolean } {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lines: [], overflowed: false };

  const lines: string[] = [];
  let currentLine = "";
  let overflowed = false;

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    const candidateWidth = measureBrailleSpanMm(textToBraille(candidate).cells.length, config);

    if (candidateWidth <= maxWidthMm) {
      currentLine = candidate;
      continue;
    }

    if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }

    const wordWidth = measureBrailleSpanMm(textToBraille(word).cells.length, config);
    if (wordWidth <= maxWidthMm) {
      currentLine = word;
    } else {
      overflowed = true;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return { lines, overflowed };
}

function addBrailleText(
  parent: THREE.Group,
  idPrefix: string,
  kind: "braille-title" | "braille-label",
  text: string,
  originMm: { xMm: number; yMm: number },
  config: PlateConfig,
  dotGeometry: THREE.BufferGeometry,
  material: THREE.Material,
): TactileElementBounds | null {
  const { cells } = textToBraille(text);
  const layout = layoutBraille(cells, originMm, {
    dotSpacingMm: config.brailleDotSpacingMm,
    cellSpacingMm: config.brailleCellSpacingMm,
  });

  if (layout.dots.length === 0) return null;

  const dotRadius = config.brailleDotBaseDiameterMm / 2;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  layout.dots.forEach((dot, idx) => {
    const mesh = new THREE.Mesh(dotGeometry, material);
    mesh.name = `${idPrefix}-dot-${idx}`;
    mesh.position.set(dot.xMm, dot.yMm, config.plateThicknessMm);
    parent.add(mesh);

    if (dot.xMm - dotRadius < minX) minX = dot.xMm - dotRadius;
    if (dot.xMm + dotRadius > maxX) maxX = dot.xMm + dotRadius;
    if (dot.yMm - dotRadius < minY) minY = dot.yMm - dotRadius;
    if (dot.yMm + dotRadius > maxY) maxY = dot.yMm + dotRadius;
  });

  return {
    id: idPrefix,
    kind,
    boundsMm: { minX, minY, maxX, maxY },
  };
}

function collectUnsupportedChars(data: ChartSemanticData): string[] {
  const collected: string[] = [];
  const pushFrom = (text: string) => {
    for (const ch of textToBraille(text).unsupported) {
      if (!collected.includes(ch)) collected.push(ch);
    }
  };

  pushFrom(data.title);
  pushFrom(data.xAxisLabel);
  pushFrom(data.yAxisLabel);
  for (const point of data.dataPoints) {
    if (point.label) pushFrom(point.label);
  }
  return collected;
}

/**
 * Deterministically compiles `ChartSemanticData` (Phase 1: `'bar'` charts)
 * into a 3D Three.js `Group` in millimetres, a 2D element bounding list,
 * and compile-time issues / unsupported Braille character diagnostics.
 */
export function compileChart(
  data: ChartSemanticData,
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
): CompileChartResult {
  const startMs = performance.now();

  if (data.chartType !== "bar") {
    throw new Error(`Unsupported chartType "${data.chartType}" in Phase 1 bar-only compiler.`);
  }

  const points = data.dataPoints;
  const elements: TactileElementBounds[] = [];
  const compileIssues: CollisionIssue[] = [];
  const unsupportedChars = collectUnsupportedChars(data);

  const dotRadius = config.brailleDotBaseDiameterMm / 2;
  const maxTitleWidthMm = config.plateWidthMm - 2 * config.marginMm - config.cornerNotchMm;
  const wrapped = wrapTitleLines(data.title, maxTitleWidthMm, config);

  // Reserve at least 15 mm of plot height; drop overflowing title lines rather than clipping plot.
  const baseBounds = getPlotBounds(config, 1);
  const maxTitleLinesAllowed = Math.max(
    1,
    Math.floor((baseBounds.maxYMm - baseBounds.originYMm - 15) / config.brailleLineSpacingMm) + 1,
  );
  const emittedTitleLines = wrapped.lines.slice(0, maxTitleLinesAllowed);
  const titleTruncated = wrapped.overflowed || wrapped.lines.length > emittedTitleLines.length;

  const preliminaryBounds = getPlotBounds(config, Math.max(1, emittedTitleLines.length));

  if (titleTruncated) {
    compileIssues.push({
      id: "title-out-of-bounds",
      kind: "out-of-bounds",
      message: "Braille title exceeds available plate bounds after word wrapping.",
      positionMm: {
        xMm: preliminaryBounds.titleOriginMm.xMm,
        yMm: preliminaryBounds.titleOriginMm.yMm,
        zMm: config.plateThicknessMm + config.brailleDotHeightMm,
      },
      measuredGapMm: 0,
      requiredGapMm: config.marginMm,
      elementIds: ["braille-title"],
    });
  }

  // S6: Keep bar 0 clear of Y-axis tick right tip by at least minTactileGapMm.
  const startX =
    preliminaryBounds.originXMm +
    config.axisWidthMm / 2 +
    config.tickLengthMm / 2 +
    config.minTactileGapMm;
  const availW = Math.max(10, preliminaryBounds.maxXMm - startX);
  const n = points.length;

  let barWidthMm = 0;
  let gapMm = config.minTactileGapMm;
  if (n > 0) {
    const rawBarWidth = (availW - (n - 1) * config.minTactileGapMm) / n;
    if (rawBarWidth >= config.minBarWidthMm) {
      barWidthMm = Math.min(25, rawBarWidth);
      if (n > 1) {
        gapMm = (availW - n * barWidthMm) / (n - 1);
      }
    } else {
      barWidthMm = Math.max(1, rawBarWidth);
      gapMm = n > 1 ? Math.max(0.5, (availW - n * barWidthMm) / (n - 1)) : 0;
    }

    if (barWidthMm < config.minBarWidthMm) {
      compileIssues.push({
        id: "bar-width-below-min",
        kind: "data-data",
        message: `Bar width (${barWidthMm.toFixed(2)} mm) is below BANA minimum (${config.minBarWidthMm} mm).`,
        positionMm: {
          xMm: startX + barWidthMm / 2,
          yMm: preliminaryBounds.originYMm,
          zMm: config.plateThicknessMm + config.dataReliefHeightMm,
        },
        measuredGapMm: barWidthMm,
        requiredGapMm: config.minBarWidthMm,
        elementIds: ["bar-0"],
      });
    }

    if (n > 1 && gapMm < config.minTactileGapMm) {
      compileIssues.push({
        id: "bar-gap-below-min",
        kind: "data-data",
        message: `Bar gap (${gapMm.toFixed(2)} mm) is below minimum tactile gap (${config.minTactileGapMm} mm).`,
        positionMm: {
          xMm: startX + barWidthMm + gapMm / 2,
          yMm: preliminaryBounds.originYMm,
          zMm: config.plateThicknessMm + config.dataReliefHeightMm,
        },
        measuredGapMm: gapMm,
        requiredGapMm: config.minTactileGapMm,
        elementIds: ["bar-0", "bar-1"],
      });
    }
  }

  const barCentersX: number[] = [];
  for (let i = 0; i < n; i++) {
    barCentersX.push(startX + i * (barWidthMm + gapMm) + barWidthMm / 2);
  }

  const { group, plotBounds } = buildPlate(config, {
    xMm: barCentersX,
    titleLineCount: Math.max(1, emittedTitleLines.length),
  });

  const barMaterial = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.1,
  });
  const brailleMaterial = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.05,
  });

  const dotGeometry = createBrailleDotGeometry(
    config.brailleDotBaseDiameterMm,
    config.brailleDotHeightMm,
    config.embedMm,
  );

  // S7: Scale strictly by positive maxY (so 0..1 charts use their real max).
  const positiveValues = points.map((p) => p.y).filter((y) => y > 0);
  const maxY = positiveValues.length > 0 ? Math.max(...positiveValues) : 1;
  const maxBarHeight = Math.max(1, plotBounds.heightMm - config.axisWidthMm / 2);

  const labelElements: TactileElementBounds[] = [];

  points.forEach((point, index) => {
    const xMin = startX + index * (barWidthMm + gapMm);
    const yMin = plotBounds.originYMm + config.axisWidthMm / 2;

    if (point.y < 0) {
      compileIssues.push({
        id: `negative-bar-${index}`,
        kind: "out-of-bounds",
        message: `Negative bar value (${point.y}) at index ${index} is not supported in MVP.`,
        positionMm: {
          xMm: barCentersX[index],
          yMm: plotBounds.originYMm,
          zMm: config.plateThicknessMm,
        },
        measuredGapMm: point.y,
        requiredGapMm: 0,
        elementIds: [`bar-${index}`],
      });
    } else if (point.y > 0) {
      const barHeightMm = Math.max(0.5, (point.y / maxY) * maxBarHeight);
      const barMesh = createRaisedBoxMesh(
        `bar-${index}`,
        xMin,
        yMin,
        barWidthMm,
        barHeightMm,
        config.dataReliefHeightMm,
        config,
        barMaterial,
      );
      group.add(barMesh);

      elements.push({
        id: `bar-${index}`,
        kind: "bar",
        boundsMm: {
          minX: xMin,
          minY: yMin,
          maxX: xMin + barWidthMm,
          maxY: yMin + barHeightMm,
        },
      });
    }

    const labelText = point.label ?? String(point.x);
    const { cells } = textToBraille(labelText);
    const labelSpanMm = measureBrailleSpanMm(cells.length, config);

    if (labelSpanMm > config.plateWidthMm - 2 * config.marginMm) {
      compileIssues.push({
        id: `label-out-of-bounds-${index}`,
        kind: "out-of-bounds",
        message: `Braille label "${labelText}" exceeds plate width.`,
        positionMm: {
          xMm: barCentersX[index],
          yMm: plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm,
          zMm: config.plateThicknessMm + config.brailleDotHeightMm,
        },
        measuredGapMm: config.plateWidthMm - 2 * config.marginMm - labelSpanMm,
        requiredGapMm: 0,
        elementIds: [`braille-label-${index}`],
      });
      return;
    }

    // B1: Offset labelY by dotRadius so the top EDGE of dots 1/4 clears X-tick by minBrailleClearanceMm.
    const labelLeftEdge = Math.max(
      config.marginMm,
      Math.min(
        config.plateWidthMm - config.marginMm - labelSpanMm,
        barCentersX[index] - labelSpanMm / 2,
      ),
    );
    const labelOriginX = labelLeftEdge + dotRadius;
    const labelOriginY =
      plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm - dotRadius;

    const labelBounds = addBrailleText(
      group,
      `braille-label-${index}`,
      "braille-label",
      labelText,
      { xMm: labelOriginX, yMm: labelOriginY },
      config,
      dotGeometry,
      brailleMaterial,
    );
    if (labelBounds) {
      elements.push(labelBounds);
      labelElements.push(labelBounds);
    }
  });

  // S2: Detect overlapping category Braille labels without truncating.
  for (let i = 0; i < labelElements.length; i++) {
    for (let j = i + 1; j < labelElements.length; j++) {
      const a = labelElements[i];
      const b = labelElements[j];
      const overlapX =
        Math.min(a.boundsMm.maxX, b.boundsMm.maxX) - Math.max(a.boundsMm.minX, b.boundsMm.minX);
      const overlapY =
        Math.min(a.boundsMm.maxY, b.boundsMm.maxY) - Math.max(a.boundsMm.minY, b.boundsMm.minY);
      if (overlapX > 0 && overlapY > 0) {
        compileIssues.push({
          id: `braille-overlap-${i}-${j}`,
          kind: "data-braille",
          message: `Braille labels ${a.id} and ${b.id} overlap by ${overlapX.toFixed(2)} mm.`,
          positionMm: {
            xMm:
              (Math.max(a.boundsMm.minX, b.boundsMm.minX) +
                Math.min(a.boundsMm.maxX, b.boundsMm.maxX)) /
              2,
            yMm: (a.boundsMm.minY + a.boundsMm.maxY) / 2,
            zMm: config.plateThicknessMm + config.brailleDotHeightMm,
          },
          measuredGapMm: -overlapX,
          requiredGapMm: 0,
          elementIds: [a.id, b.id],
        });
      }
    }
  }

  emittedTitleLines.forEach((lineText, lineIndex) => {
    const titleBounds = addBrailleText(
      group,
      lineIndex === 0 ? "braille-title" : `braille-title-${lineIndex}`,
      "braille-title",
      lineText,
      {
        xMm: plotBounds.titleOriginMm.xMm,
        yMm: plotBounds.titleOriginMm.yMm - lineIndex * config.brailleLineSpacingMm,
      },
      config,
      dotGeometry,
      brailleMaterial,
    );
    if (titleBounds) {
      elements.push(titleBounds);
    }
  });

  return {
    group,
    elements,
    compileIssues,
    unsupportedChars,
    compileTimeMs: performance.now() - startMs,
  };
}
