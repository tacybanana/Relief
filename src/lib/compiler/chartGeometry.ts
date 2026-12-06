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

export type ElementShape =
  | { type: "rect"; minX: number; minY: number; maxX: number; maxY: number }
  | { type: "capsule"; ax: number; ay: number; bx: number; by: number; radiusMm: number }
  | { type: "circle"; cx: number; cy: number; radiusMm: number };

export interface TactileElementBounds {
  id: string;
  kind:
    | "bar"
    | "axis"
    | "tick"
    | "line-segment"
    | "scatter-point"
    | "braille-title"
    | "braille-label";
  boundsMm: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  shape: ElementShape;
  groupId?: string;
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

  const bottomCenter = pushVertex(0, 0, -embedMm);
  const bottomRing: number[] = [];
  for (let s = 0; s < radialSegments; s++) {
    const phi = (s / radialSegments) * Math.PI * 2;
    bottomRing.push(pushVertex(radius * Math.cos(phi), radius * Math.sin(phi), -embedMm));
  }

  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    indices.push(bottomCenter, bottomRing[next], bottomRing[s]);
  }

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

  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    const b0 = bottomRing[s];
    const b1 = bottomRing[next];
    const t0 = domeRings[0][s];
    const t1 = domeRings[0][next];
    indices.push(b0, b1, t1, b0, t1, t0);
  }

  for (let r = 0; r < rings - 1; r++) {
    const lower = domeRings[r];
    const upper = domeRings[r + 1];
    for (let s = 0; s < radialSegments; s++) {
      const next = (s + 1) % radialSegments;
      indices.push(lower[s], lower[next], upper[next], lower[s], upper[next], upper[s]);
    }
  }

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

/**
 * Builds a closed, watertight indexed Z-up cylinder (no UV seam duplicates)
 * from z = -embedMm to z = heightMm.
 */
function createClosedCylinderGeometry(
  radiusMm: number,
  heightMm: number,
  embedMm: number,
  radialSegments = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  const pushVertex = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    return idx;
  };

  const bottomCenter = pushVertex(0, 0, -embedMm);
  const topCenter = pushVertex(0, 0, heightMm);
  const bottomRing: number[] = [];
  const topRing: number[] = [];

  for (let s = 0; s < radialSegments; s++) {
    const phi = (s / radialSegments) * Math.PI * 2;
    const x = radiusMm * Math.cos(phi);
    const y = radiusMm * Math.sin(phi);
    bottomRing.push(pushVertex(x, y, -embedMm));
    topRing.push(pushVertex(x, y, heightMm));
  }

  for (let s = 0; s < radialSegments; s++) {
    const next = (s + 1) % radialSegments;
    indices.push(bottomCenter, bottomRing[next], bottomRing[s]);
    indices.push(topRing[s], topRing[next], topCenter);
    indices.push(
      bottomRing[s],
      bottomRing[next],
      topRing[next],
      bottomRing[s],
      topRing[next],
      topRing[s],
    );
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

/**
 * Actual rendered dot bounding-box width of a Braille string. Unlike
 * `measureBrailleSpanMm` (full cell advance), this accounts for blank edge
 * columns such as a leading capital indicator, so fit checks match the emitted
 * dot bounds.
 */
function measureRenderWidthMm(text: string, config: PlateConfig): number {
  const { cells } = textToBraille(text);
  const layout = layoutBraille(cells, { xMm: 0, yMm: 0 }, {
    dotSpacingMm: config.brailleDotSpacingMm,
    cellSpacingMm: config.brailleCellSpacingMm,
  });
  if (layout.dots.length === 0) return 0;
  const radius = config.brailleDotBaseDiameterMm / 2;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const dot of layout.dots) {
    if (dot.xMm - radius < minX) minX = dot.xMm - radius;
    if (dot.xMm + radius > maxX) maxX = dot.xMm + radius;
  }
  return maxX - minX;
}

/**
 * Formats tick numbers compactly without trailing zeros or floating-point noise.
 */
export function formatTickValue(value: number): string {
  if (Math.abs(value) < 1e-12) return "0";
  return String(Number(value.toPrecision(6)));
}

/**
 * Computes deterministic nice tick values using 1/2/5 * 10^n steps (3-6 ticks,
 * preferring 3-5 ticks; e.g. 0..9.8 -> [0, 2, 4, 6, 8, 10]).
 */
export function computeNiceTicks(minVal: number, maxVal: number): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (Math.abs(maxVal - minVal) < 1e-12) {
    const step = minVal === 0 ? 1 : Math.pow(10, Math.floor(Math.log10(Math.abs(minVal))));
    return [minVal - step, minVal, minVal + step];
  }

  const lo = Math.min(minVal, maxVal);
  const hi = Math.max(minVal, maxVal);
  const span = hi - lo;
  const baseExp = Math.floor(Math.log10(span / 4));
  const multipliers = [1, 2, 5];

  let fallback: number[] | null = null;
  for (let exp = baseExp - 1; exp <= baseExp + 3; exp++) {
    const mag = Math.pow(10, exp);
    for (const m of multipliers) {
      const step = m * mag;
      const start = Math.floor(lo / step + 1e-9) * step;
      const end = Math.ceil(hi / step - 1e-9) * step;
      const count = Math.round((end - start) / step) + 1;
      if (count >= 3 && count <= 6) {
        const ticks: number[] = [];
        for (let i = 0; i < count; i++) {
          const val = start + i * step;
          ticks.push(Math.abs(val) < 1e-12 ? 0 : Number(val.toPrecision(10)));
        }
        if (count <= 5 || (lo === 0 && m === 2 && count === 6)) {
          return ticks;
        }
        if (!fallback) fallback = ticks;
      }
    }
  }

  if (fallback) return fallback;
  const step = span / 3;
  return [0, 1, 2, 3].map((i) => Number((lo + i * step).toPrecision(6)));
}

/**
 * Like `computeNiceTicks`, but returns the finest 1/2/5 * 10^n step whose tick
 * count (including both nice endpoints) is at most `maxTickCount`. Used to keep
 * adjacent Braille tick labels from overlapping on short plotted spans.
 */
export function computeNiceTicksForCount(
  minVal: number,
  maxVal: number,
  maxTickCount: number,
): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  const cap = Math.max(2, Math.floor(maxTickCount));
  if (Math.abs(maxVal - minVal) < 1e-12) {
    const base = computeNiceTicks(minVal, maxVal);
    return base.length <= cap ? base : [base[0], base[base.length - 1]];
  }

  const lo = Math.min(minVal, maxVal);
  const hi = Math.max(minVal, maxVal);
  const span = hi - lo;
  const baseExp = Math.floor(Math.log10(span / 4));
  const multipliers = [1, 2, 5];

  for (let exp = baseExp - 1; exp <= baseExp + 4; exp++) {
    const mag = Math.pow(10, exp);
    for (const m of multipliers) {
      const step = m * mag;
      const start = Math.floor(lo / step + 1e-9) * step;
      const end = Math.ceil(hi / step - 1e-9) * step;
      const count = Math.round((end - start) / step) + 1;
      if (count < 2 || count > cap) continue;
      const ticks: number[] = [];
      for (let i = 0; i < count; i++) {
        const val = start + i * step;
        ticks.push(Math.abs(val) < 1e-12 ? 0 : Number(val.toPrecision(10)));
      }
      return ticks;
    }
  }

  return [lo, hi];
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

/**
 * Wraps a bar category label into at most two Braille lines at word
 * boundaries. Returns the original single line (and `overflowed: true`) when
 * no split keeps every chunk within `slotMm`, so no text is ever truncated.
 */
export function wrapCategoryLabel(
  text: string,
  slotMm: number,
  config: PlateConfig,
): { lines: string[]; overflowed: boolean } {
  const trimmed = text.trim();
  const fullWidth = measureRenderWidthMm(trimmed, config);
  if (fullWidth <= slotMm) return { lines: [text], overflowed: false };

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 2) return { lines: [text], overflowed: true };

  let best: { lines: [string, string]; maxWidth: number } | null = null;
  for (let i = 1; i < words.length; i++) {
    const first = words.slice(0, i).join(" ");
    const second = words.slice(i).join(" ");
    const firstWidth = measureRenderWidthMm(first, config);
    const secondWidth = measureRenderWidthMm(second, config);
    const maxWidth = Math.max(firstWidth, secondWidth);
    if (maxWidth <= slotMm && (best === null || maxWidth < best.maxWidth - 1e-9)) {
      best = { lines: [first, second], maxWidth };
    }
  }

  if (best) return { lines: best.lines, overflowed: false };
  return { lines: [text], overflowed: true };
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

  const boundsMm = { minX, minY, maxX, maxY };
  return {
    id: idPrefix,
    kind,
    boundsMm,
    shape: { type: "rect", ...boundsMm },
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
 * Deterministically compiles `ChartSemanticData` (`bar`, `line`, `scatter`,
 * or `unsupported`) into a 3D Three.js `Group` in millimetres, a 2D element
 * bounding/shape list, and compile-time issues / unsupported Braille characters.
 */
export function compileChart(
  data: ChartSemanticData,
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
): CompileChartResult {
  const startMs = performance.now();
  const elements: TactileElementBounds[] = [];
  const compileIssues: CollisionIssue[] = [];
  const unsupportedChars = collectUnsupportedChars(data);

  if (data.chartType === "unsupported") {
    const { group, structuralElements } = buildPlate(config, { xMm: [], yMm: [] });
    elements.push(...structuralElements);
    compileIssues.push({
      id: "unsupported-chart-type",
      kind: "out-of-bounds",
      message:
        data.unsupportedReason?.trim() || "Chart type is unsupported for tactile compilation.",
      positionMm: {
        xMm: config.plateWidthMm / 2,
        yMm: config.plateDepthMm / 2,
        zMm: config.plateThicknessMm,
      },
      measuredGapMm: 0,
      requiredGapMm: 0,
      elementIds: ["axis-x"],
    });
    return {
      group,
      elements,
      compileIssues,
      unsupportedChars,
      compileTimeMs: performance.now() - startMs,
    };
  }

  const points = data.dataPoints;
  const dotRadius = config.brailleDotBaseDiameterMm / 2;
  const hasXAxisLabel = data.xAxisLabel.trim().length > 0;
  const hasYAxisLabel = data.yAxisLabel.trim().length > 0;
  const maxTitleWidthMm = config.plateWidthMm - 2 * config.marginMm - config.cornerNotchMm;
  const wrapped = wrapTitleLines(data.title, maxTitleWidthMm, config);

  const baseBounds = getPlotBounds(config, {
    titleLineCount: 1,
    hasXAxisLabel,
    hasYAxisLabel,
  });
  const maxTitleLinesAllowed = Math.max(
    1,
    Math.floor((baseBounds.maxYMm - baseBounds.originYMm - 15) / config.brailleLineSpacingMm) + 1,
  );
  const emittedTitleLines = wrapped.lines.slice(0, maxTitleLinesAllowed);
  const titleTruncated = wrapped.overflowed || wrapped.lines.length > emittedTitleLines.length;

  const brailleLineHeightMm =
    config.brailleDotSpacingMm * 2 + config.brailleDotBaseDiameterMm;
  const minYLabelPitchMm = brailleLineHeightMm + config.minBrailleClearanceMm;
  const maxTicksForSpan = (spanMm: number, pitchMm: number): number =>
    Math.max(2, Math.floor(spanMm / pitchMm) + 1);
  const maxLabelWidthMm = (labels: string[]): number =>
    labels.reduce(
      (maxW, s) => Math.max(maxW, measureBrailleSpanMm(textToBraille(s).cells.length, config)),
      0,
    );

  // Candidate Y ticks only size the left margin. The final count is derived from
  // the real vertical span so adjacent Braille tick labels keep 3 mm clearance.
  const isBarChart = data.chartType === "bar";
  const positiveBarMax = isBarChart
    ? Math.max(...points.map((p) => p.y).filter((y) => y > 0), 0)
    : 0;
  const yRangeMin = isBarChart
    ? 0
    : points.length > 0
      ? Math.min(...points.map((p) => p.y))
      : 0;
  const yRangeMax = isBarChart
    ? positiveBarMax > 0
      ? positiveBarMax
      : 1
    : points.length > 0
      ? Math.max(...points.map((p) => p.y))
      : 1;

  const candidateYTicks = isBarChart
    ? computeNiceTicks(0, yRangeMax)
    : computeNiceTicks(yRangeMin, yRangeMax);
  const candidateYWidthMm = maxLabelWidthMm(candidateYTicks.map(formatTickValue));

  const titleBoundsOptions = {
    titleLineCount: Math.max(1, emittedTitleLines.length),
    hasXAxisLabel,
    hasYAxisLabel,
  };

  const preliminaryBounds = getPlotBounds(config, {
    ...titleBoundsOptions,
    yTickLabelMaxWidthMm: candidateYWidthMm,
    categoryLabelLineCount: 1,
  });

  const barLayoutFor = (bounds: ReturnType<typeof getPlotBounds>) => {
    const baseStartX =
      bounds.originXMm +
      config.axisWidthMm / 2 +
      config.tickLengthMm / 2 +
      config.minTactileGapMm;
    const availW = Math.max(10, bounds.maxXMm - baseStartX);
    const barCount = points.length;
    let barWidthMm = 0;
    let gapMm = config.minTactileGapMm;
    if (barCount > 0) {
      const targetGap = config.minTactileGapMm + 1e-6;
      const rawBarWidth = (availW - (barCount - 1) * targetGap) / barCount;
      if (rawBarWidth >= config.minBarWidthMm) {
        barWidthMm = Math.min(25, rawBarWidth);
        if (barCount > 1) {
          gapMm = (availW - barCount * barWidthMm) / (barCount - 1);
        }
      } else {
        barWidthMm = Math.max(1, rawBarWidth);
        gapMm =
          barCount > 1
            ? Math.max(0.5, (availW - barCount * barWidthMm) / (barCount - 1))
            : 0;
      }
    }
    return { baseStartX, availW, barWidthMm, gapMm };
  };

  let categoryLabelLineCount = 1;
  if (isBarChart && points.length > 0) {
    const layout = barLayoutFor(preliminaryBounds);
    const slotMm =
      points.length > 1
        ? layout.barWidthMm + layout.gapMm
        : config.plateWidthMm - 2 * config.marginMm;
    for (const point of points) {
      const plan = wrapCategoryLabel(point.label ?? String(point.x), slotMm, config);
      if (plan.lines.length > categoryLabelLineCount) {
        categoryLabelLineCount = plan.lines.length;
      }
    }
  }

  const spanBounds = getPlotBounds(config, {
    ...titleBoundsOptions,
    yTickLabelMaxWidthMm: candidateYWidthMm,
    categoryLabelLineCount,
  });
  const dataHalfWidthMm =
    data.chartType === "line"
      ? config.tactileLineWidthMm / 2
      : data.chartType === "scatter"
        ? config.pointDiameterMm / 2
        : 0;
  const spanStartY = isBarChart
    ? spanBounds.originYMm
    : spanBounds.originYMm +
      config.tickLengthMm / 2 +
      config.minTactileGapMm +
      dataHalfWidthMm;
  const spanEndY = isBarChart
    ? spanBounds.maxYMm
    : Math.max(spanStartY + 1, spanBounds.maxYMm - dataHalfWidthMm);
  const yTickCap = maxTicksForSpan(spanEndY - spanStartY, minYLabelPitchMm);

  const yTickValues =
    candidateYTicks.length <= yTickCap
      ? candidateYTicks
      : computeNiceTicksForCount(yRangeMin, yRangeMax, yTickCap);
  const yTickStrings = yTickValues.map(formatTickValue);
  const yTickLabelMaxWidthMm = Math.max(
    candidateYWidthMm,
    maxLabelWidthMm(yTickStrings),
  );

  const finalBounds = getPlotBounds(config, {
    ...titleBoundsOptions,
    yTickLabelMaxWidthMm,
    categoryLabelLineCount,
  });

  if (titleTruncated) {
    compileIssues.push({
      id: "title-out-of-bounds",
      kind: "out-of-bounds",
      message: "Braille title exceeds available plate bounds after word wrapping.",
      positionMm: {
        xMm: finalBounds.titleOriginMm.xMm,
        yMm: finalBounds.titleOriginMm.yMm,
        zMm: config.plateThicknessMm + config.brailleDotHeightMm,
      },
      measuredGapMm: 0,
      requiredGapMm: config.marginMm,
      elementIds: ["braille-title"],
    });
  }

  const dataMaterial = new THREE.MeshStandardMaterial({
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

  // S6: Keep data elements clear of Y-axis tick right tip by at least minTactileGapMm.
  const baseStartX =
    finalBounds.originXMm +
    config.axisWidthMm / 2 +
    config.tickLengthMm / 2 +
    config.minTactileGapMm;

  const yScaleMin = yTickValues[0];
  const yScaleMax = yTickValues[yTickValues.length - 1];
  const yTickPositionsFor = (minPlotY: number, maxPlotY: number): number[] => {
    const span = yScaleMax - yScaleMin;
    return yTickValues.map((v) =>
      span > 0 ? minPlotY + ((v - yScaleMin) / span) * (maxPlotY - minPlotY) : (minPlotY + maxPlotY) / 2,
    );
  };

  let group: THREE.Group;
  let plotBounds: ReturnType<typeof getPlotBounds>;
  let yTickPositionsMm: number[] = [];
  const labelElements: TactileElementBounds[] = [];

  if (data.chartType === "bar") {
    const n = points.length;
    const { barWidthMm, gapMm } = barLayoutFor(finalBounds);

    if (n > 0) {
      if (barWidthMm < config.minBarWidthMm) {
        compileIssues.push({
          id: "bar-width-below-min",
          kind: "data-data",
          message: `Bar width (${barWidthMm.toFixed(2)} mm) is below BANA minimum (${config.minBarWidthMm} mm).`,
          positionMm: {
            xMm: baseStartX + barWidthMm / 2,
            yMm: finalBounds.originYMm,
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
            xMm: baseStartX + barWidthMm + gapMm / 2,
            yMm: finalBounds.originYMm,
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
      barCentersX.push(baseStartX + i * (barWidthMm + gapMm) + barWidthMm / 2);
    }

    yTickPositionsMm = yTickPositionsFor(finalBounds.originYMm, finalBounds.maxYMm);
    const built = buildPlate(config, {
      xMm: barCentersX,
      yMm: yTickPositionsMm,
      ...titleBoundsOptions,
      yTickLabelMaxWidthMm,
      categoryLabelLineCount,
    });
    group = built.group;
    plotBounds = built.plotBounds;
    elements.push(...built.structuralElements);

    const maxY = yScaleMax > 0 ? yScaleMax : 1;
    const maxBarHeight = Math.max(1, plotBounds.heightMm - config.axisWidthMm / 2);

    points.forEach((point, index) => {
      const xMin = baseStartX + index * (barWidthMm + gapMm);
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
          dataMaterial,
        );
        group.add(barMesh);

        const boundsMm = {
          minX: xMin,
          minY: yMin,
          maxX: xMin + barWidthMm,
          maxY: yMin + barHeightMm,
        };
        elements.push({
          id: `bar-${index}`,
          kind: "bar",
          boundsMm,
          shape: { type: "rect", ...boundsMm },
        });
      }

      const labelText = point.label ?? String(point.x);
      const labelSpanMm = measureBrailleSpanMm(textToBraille(labelText).cells.length, config);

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

      const slotMm =
        n > 1 ? barWidthMm + gapMm : config.plateWidthMm - 2 * config.marginMm;
      const labelPlan = wrapCategoryLabel(labelText, slotMm, config);
      if (labelPlan.overflowed) {
        compileIssues.push({
          id: `label-slot-overflow-${index}`,
          kind: "data-braille",
          message: `Braille label "${labelText}" is wider than its ${slotMm.toFixed(2)} mm bar slot and was not truncated.`,
          positionMm: {
            xMm: barCentersX[index],
            yMm: plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm,
            zMm: config.plateThicknessMm + config.brailleDotHeightMm,
          },
          measuredGapMm: slotMm - measureRenderWidthMm(labelText, config),
          requiredGapMm: 0,
          elementIds: [`braille-label-${index}`],
        });
      }

      const labelOriginY =
        plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm - dotRadius;

      labelPlan.lines.forEach((lineText, lineIndex) => {
        const lineSpanMm = measureBrailleSpanMm(textToBraille(lineText).cells.length, config);
        const labelLeftEdge = Math.max(
          config.marginMm,
          Math.min(
            config.plateWidthMm - config.marginMm - lineSpanMm,
            barCentersX[index] - lineSpanMm / 2,
          ),
        );
        const labelBounds = addBrailleText(
          group,
          lineIndex === 0
            ? `braille-label-${index}`
            : `braille-label-${index}-${lineIndex + 1}`,
          "braille-label",
          lineText,
          {
            xMm: labelLeftEdge + dotRadius,
            yMm: labelOriginY - lineIndex * config.brailleLineSpacingMm,
          },
          config,
          dotGeometry,
          brailleMaterial,
        );
        if (labelBounds) {
          elements.push(labelBounds);
          labelElements.push(labelBounds);
        }
      });
    });
  } else if (data.chartType === "line") {
    // Use tactileLineWidthMm / tactileLineHeightMm for raised curve relief.
    const halfWidth = config.tactileLineWidthMm / 2;
    const startX = baseStartX + halfWidth;
    const endX = Math.max(startX + 1, finalBounds.maxXMm - halfWidth);

    const candidateXTicks = computeNiceTicks(
      points.length > 0 ? Math.min(...points.map((p) => p.x)) : 0,
      points.length > 0 ? Math.max(...points.map((p) => p.x)) : 1,
    );
    const xLabelWidthMm = maxLabelWidthMm(candidateXTicks.map(formatTickValue));
    const xTickCap = maxTicksForSpan(
      endX - startX,
      xLabelWidthMm + config.minBrailleClearanceMm,
    );
    const xTickValues =
      candidateXTicks.length <= xTickCap
        ? candidateXTicks
        : computeNiceTicksForCount(
            points.length > 0 ? Math.min(...points.map((p) => p.x)) : 0,
            points.length > 0 ? Math.max(...points.map((p) => p.x)) : 1,
            xTickCap,
          );
    const xScaleMin = xTickValues[0];
    const xScaleMax = xTickValues[xTickValues.length - 1];
    const xSpan = xScaleMax - xScaleMin;
    const xTicks = xTickValues.map((v) =>
      xSpan > 0 ? startX + ((v - xScaleMin) / xSpan) * (endX - startX) : (startX + endX) / 2,
    );

    const startY =
      finalBounds.originYMm + config.tickLengthMm / 2 + config.minTactileGapMm + halfWidth;
    const endY = Math.max(startY + 1, finalBounds.maxYMm - halfWidth);
    yTickPositionsMm = yTickPositionsFor(startY, endY);

    const built = buildPlate(config, {
      xMm: xTicks,
      yMm: yTickPositionsMm,
      ...titleBoundsOptions,
      yTickLabelMaxWidthMm,
      categoryLabelLineCount,
    });
    group = built.group;
    plotBounds = built.plotBounds;
    elements.push(...built.structuralElements);

    const ySpan = yScaleMax - yScaleMin;
    const scaled = points.map((p) => ({
      xMm: xSpan > 0 ? startX + ((p.x - xScaleMin) / xSpan) * (endX - startX) : (startX + endX) / 2,
      yMm: ySpan > 0 ? startY + ((p.y - yScaleMin) / ySpan) * (endY - startY) : (startY + endY) / 2,
    }));

    const jointGeometry = createClosedCylinderGeometry(
      halfWidth,
      config.tactileLineHeightMm,
      config.embedMm,
      12,
    );
    const totalHeight = config.embedMm + config.tactileLineHeightMm;
    const centerZ = config.plateThicknessMm - config.embedMm + totalHeight / 2;

    if (scaled.length === 1) {
      const pt = scaled[0];
      const ptMesh = new THREE.Mesh(jointGeometry, dataMaterial);
      ptMesh.name = "line-point-0";
      ptMesh.position.set(pt.xMm, pt.yMm, config.plateThicknessMm);
      group.add(ptMesh);
      elements.push({
        id: "line-point-0",
        kind: "scatter-point",
        boundsMm: {
          minX: pt.xMm - halfWidth,
          minY: pt.yMm - halfWidth,
          maxX: pt.xMm + halfWidth,
          maxY: pt.yMm + halfWidth,
        },
        shape: {
          type: "circle",
          cx: pt.xMm,
          cy: pt.yMm,
          radiusMm: halfWidth,
        },
      });
    } else {
      scaled.forEach((pt, idx) => {
        const joint = new THREE.Mesh(jointGeometry, dataMaterial);
        joint.name = `line-joint-${idx}`;
        joint.position.set(pt.xMm, pt.yMm, config.plateThicknessMm);
        group.add(joint);
      });
    }

    for (let i = 0; i < scaled.length - 1; i++) {
      const a = scaled[i];
      const b = scaled[i + 1];
      const dx = b.xMm - a.xMm;
      const dy = b.yMm - a.yMm;
      const len = Math.hypot(dx, dy);

      if (len > 1e-6) {
        const segGeo = new THREE.BoxGeometry(len, config.tactileLineWidthMm, totalHeight);
        const segMesh = new THREE.Mesh(segGeo, dataMaterial);
        segMesh.name = `line-segment-${i}`;
        segMesh.position.set((a.xMm + b.xMm) / 2, (a.yMm + b.yMm) / 2, centerZ);
        segMesh.rotation.z = Math.atan2(dy, dx);
        group.add(segMesh);
      }

      elements.push({
        id: `line-segment-${i}`,
        kind: "line-segment",
        groupId: "line-series-0",
        boundsMm: {
          minX: Math.min(a.xMm, b.xMm) - halfWidth,
          minY: Math.min(a.yMm, b.yMm) - halfWidth,
          maxX: Math.max(a.xMm, b.xMm) + halfWidth,
          maxY: Math.max(a.yMm, b.yMm) + halfWidth,
        },
        shape: {
          type: "capsule",
          ax: a.xMm,
          ay: a.yMm,
          bx: b.xMm,
          by: b.yMm,
          radiusMm: halfWidth,
        },
      });
    }

    // Numeric X-tick Braille labels.
    xTickValues.forEach((val, idx) => {
      const labelText = formatTickValue(val);
      const spanMm = measureBrailleSpanMm(textToBraille(labelText).cells.length, config);
      const leftEdge = Math.max(
        config.marginMm,
        Math.min(config.plateWidthMm - config.marginMm - spanMm, xTicks[idx] - spanMm / 2),
      );
      const labelBounds = addBrailleText(
        group,
        `braille-x-tick-${idx}`,
        "braille-label",
        labelText,
        {
          xMm: leftEdge + dotRadius,
          yMm:
            plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm - dotRadius,
        },
        config,
        dotGeometry,
        brailleMaterial,
      );
      if (labelBounds) {
        elements.push(labelBounds);
        labelElements.push(labelBounds);
      }
    });
  } else {
    // scatter
    const radius = config.pointDiameterMm / 2;
    const startX = baseStartX + radius;
    const endX = Math.max(startX + 1, finalBounds.maxXMm - radius);

    const candidateXTicks = computeNiceTicks(
      points.length > 0 ? Math.min(...points.map((p) => p.x)) : 0,
      points.length > 0 ? Math.max(...points.map((p) => p.x)) : 1,
    );
    const xLabelWidthMm = maxLabelWidthMm(candidateXTicks.map(formatTickValue));
    const xTickCap = maxTicksForSpan(
      endX - startX,
      xLabelWidthMm + config.minBrailleClearanceMm,
    );
    const xTickValues =
      candidateXTicks.length <= xTickCap
        ? candidateXTicks
        : computeNiceTicksForCount(
            points.length > 0 ? Math.min(...points.map((p) => p.x)) : 0,
            points.length > 0 ? Math.max(...points.map((p) => p.x)) : 1,
            xTickCap,
          );
    const xScaleMin = xTickValues[0];
    const xScaleMax = xTickValues[xTickValues.length - 1];
    const xSpan = xScaleMax - xScaleMin;
    const xTicks = xTickValues.map((v) =>
      xSpan > 0 ? startX + ((v - xScaleMin) / xSpan) * (endX - startX) : (startX + endX) / 2,
    );

    const startY =
      finalBounds.originYMm + config.tickLengthMm / 2 + config.minTactileGapMm + radius;
    const endY = Math.max(startY + 1, finalBounds.maxYMm - radius);
    yTickPositionsMm = yTickPositionsFor(startY, endY);

    const built = buildPlate(config, {
      xMm: xTicks,
      yMm: yTickPositionsMm,
      ...titleBoundsOptions,
      yTickLabelMaxWidthMm,
      categoryLabelLineCount,
    });
    group = built.group;
    plotBounds = built.plotBounds;
    elements.push(...built.structuralElements);

    const ySpan = yScaleMax - yScaleMin;
    const scaled = points.map((p) => ({
      xMm: xSpan > 0 ? startX + ((p.x - xScaleMin) / xSpan) * (endX - startX) : (startX + endX) / 2,
      yMm: ySpan > 0 ? startY + ((p.y - yScaleMin) / ySpan) * (endY - startY) : (startY + endY) / 2,
    }));

    const pointGeometry = createClosedCylinderGeometry(
      radius,
      config.dataReliefHeightMm,
      config.embedMm,
      12,
    );

    scaled.forEach((pt, idx) => {
      const mesh = new THREE.Mesh(pointGeometry, dataMaterial);
      mesh.name = `scatter-point-${idx}`;
      mesh.position.set(pt.xMm, pt.yMm, config.plateThicknessMm);
      group.add(mesh);

      elements.push({
        id: `scatter-point-${idx}`,
        kind: "scatter-point",
        boundsMm: {
          minX: pt.xMm - radius,
          minY: pt.yMm - radius,
          maxX: pt.xMm + radius,
          maxY: pt.yMm + radius,
        },
        shape: {
          type: "circle",
          cx: pt.xMm,
          cy: pt.yMm,
          radiusMm: radius,
        },
      });
    });

    // Numeric X-tick Braille labels.
    xTickValues.forEach((val, idx) => {
      const labelText = formatTickValue(val);
      const spanMm = measureBrailleSpanMm(textToBraille(labelText).cells.length, config);
      const leftEdge = Math.max(
        config.marginMm,
        Math.min(config.plateWidthMm - config.marginMm - spanMm, xTicks[idx] - spanMm / 2),
      );
      const labelBounds = addBrailleText(
        group,
        `braille-x-tick-${idx}`,
        "braille-label",
        labelText,
        {
          xMm: leftEdge + dotRadius,
          yMm:
            plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm - dotRadius,
        },
        config,
        dotGeometry,
        brailleMaterial,
      );
      if (labelBounds) {
        elements.push(labelBounds);
        labelElements.push(labelBounds);
      }
    });
  }

  // Y-axis tick Braille labels (all chart types: right-aligned toward each Y-tick, 3 mm dot-edge clearance).
  const yTickRightEdgeMm =
    plotBounds.originXMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm;
  const yTickLabelElements: TactileElementBounds[] = [];
  yTickStrings.forEach((text, idx) => {
    const spanMm = measureBrailleSpanMm(textToBraille(text).cells.length, config);
    const leftEdge = yTickRightEdgeMm - spanMm;
    const tickY = yTickPositionsMm[idx];
    if (leftEdge < config.marginMm - 1e-6) {
      compileIssues.push({
        id: `y-tick-out-of-bounds-${idx}`,
        kind: "out-of-bounds",
        message: `Y-axis tick label "${text}" exceeds left plate margin.`,
        positionMm: {
          xMm: config.marginMm,
          yMm: tickY,
          zMm: config.plateThicknessMm + config.brailleDotHeightMm,
        },
        measuredGapMm: leftEdge - config.marginMm,
        requiredGapMm: 0,
        elementIds: [`braille-y-tick-${idx}`],
      });
      return;
    }

    const yLabelBounds = addBrailleText(
      group,
      `braille-y-tick-${idx}`,
      "braille-label",
      text,
      {
        xMm: Math.max(config.marginMm, leftEdge) + dotRadius,
        yMm: tickY + config.brailleDotSpacingMm,
      },
      config,
      dotGeometry,
      brailleMaterial,
    );
    if (yLabelBounds) {
      elements.push(yLabelBounds);
      yTickLabelElements.push(yLabelBounds);
    }
  });

  for (let i = 0; i < yTickLabelElements.length - 1; i++) {
    const lower = yTickLabelElements[i];
    const upper = yTickLabelElements[i + 1];
    const verticalGap = upper.boundsMm.minY - lower.boundsMm.maxY;
    if (verticalGap < 0) {
      compileIssues.push({
        id: `y-tick-overlap-${i}-${i + 1}`,
        kind: "data-braille",
        message: `Y-tick labels ${lower.id} and ${upper.id} overlap vertically.`,
        positionMm: {
          xMm: yTickRightEdgeMm,
          yMm: (lower.boundsMm.maxY + upper.boundsMm.minY) / 2,
          zMm: config.plateThicknessMm + config.brailleDotHeightMm,
        },
        measuredGapMm: verticalGap,
        requiredGapMm: 0,
        elementIds: [lower.id, upper.id],
      });
    }
  }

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

  if (hasXAxisLabel) {
    const xLabelSpan = measureBrailleSpanMm(textToBraille(data.xAxisLabel).cells.length, config);
    if (plotBounds.xAxisLabelOriginMm.xMm - dotRadius + xLabelSpan <= config.plateWidthMm - config.marginMm) {
      const xBounds = addBrailleText(
        group,
        "braille-x-axis",
        "braille-label",
        data.xAxisLabel,
        plotBounds.xAxisLabelOriginMm,
        config,
        dotGeometry,
        brailleMaterial,
      );
      if (xBounds) elements.push(xBounds);
    } else {
      compileIssues.push({
        id: "x-axis-label-out-of-bounds",
        kind: "out-of-bounds",
        message: "Braille X-axis label exceeds plate width.",
        positionMm: {
          xMm: plotBounds.xAxisLabelOriginMm.xMm,
          yMm: plotBounds.xAxisLabelOriginMm.yMm,
          zMm: config.plateThicknessMm + config.brailleDotHeightMm,
        },
        measuredGapMm:
          config.plateWidthMm - config.marginMm - (plotBounds.xAxisLabelOriginMm.xMm - dotRadius + xLabelSpan),
        requiredGapMm: 0,
        elementIds: ["braille-x-axis"],
      });
    }
  }

  if (hasYAxisLabel) {
    const yLabelSpan = measureBrailleSpanMm(textToBraille(data.yAxisLabel).cells.length, config);
    if (
      plotBounds.yAxisLabelOriginMm.xMm - dotRadius + yLabelSpan <=
      config.plateWidthMm - config.marginMm - config.cornerNotchMm
    ) {
      const yBounds = addBrailleText(
        group,
        "braille-y-axis",
        "braille-label",
        data.yAxisLabel,
        plotBounds.yAxisLabelOriginMm,
        config,
        dotGeometry,
        brailleMaterial,
      );
      if (yBounds) elements.push(yBounds);
    } else {
      compileIssues.push({
        id: "y-axis-label-out-of-bounds",
        kind: "out-of-bounds",
        message: "Braille Y-axis label exceeds plate width.",
        positionMm: {
          xMm: plotBounds.yAxisLabelOriginMm.xMm,
          yMm: plotBounds.yAxisLabelOriginMm.yMm,
          zMm: config.plateThicknessMm + config.brailleDotHeightMm,
        },
        measuredGapMm:
          config.plateWidthMm -
          config.marginMm -
          config.cornerNotchMm -
          (plotBounds.yAxisLabelOriginMm.xMm - dotRadius + yLabelSpan),
        requiredGapMm: 0,
        elementIds: ["braille-y-axis"],
      });
    }
  }

  const hasDataElement = elements.some(
    (el) => el.kind === "bar" || el.kind === "line-segment" || el.kind === "scatter-point",
  );
  if (!hasDataElement) {
    compileIssues.push({
      id: "no-plottable-data",
      kind: "out-of-bounds",
      message: "No plottable data elements were generated.",
      positionMm: {
        xMm: plotBounds.originXMm + plotBounds.widthMm / 2,
        yMm: plotBounds.originYMm + plotBounds.heightMm / 2,
        zMm: config.plateThicknessMm,
      },
      measuredGapMm: 0,
      requiredGapMm: 0,
      elementIds: ["axis-x"],
    });
  }

  return {
    group,
    elements,
    compileIssues,
    unsupportedChars,
    compileTimeMs: performance.now() - startMs,
  };
}
