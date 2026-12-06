import type {
  CollisionIssue,
  PlateConfig,
  ValidationReport,
} from "@/types/tactile";
import type {
  CompileChartResult,
  ElementShape,
  TactileElementBounds,
} from "../compiler/chartGeometry";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateMesh } from "./meshValidator.ts";

type RectShape = Extract<ElementShape, { type: "rect" }>;
type CapsuleShape = Extract<ElementShape, { type: "capsule" }>;
type CircleShape = Extract<ElementShape, { type: "circle" }>;

interface Closest {
  /** Edge-to-edge gap in mm. Overlaps are clamped to 0 (never negative). */
  gap: number;
  /** Midpoint between the two closest points, in plate mm. */
  midX: number;
  midY: number;
}

function isData(el: TactileElementBounds): boolean {
  return (
    el.kind === "bar" ||
    el.kind === "line-segment" ||
    el.kind === "scatter-point"
  );
}

function isStructure(el: TactileElementBounds): boolean {
  return el.kind === "axis" || el.kind === "tick";
}

function isBraille(el: TactileElementBounds): boolean {
  return el.kind === "braille-title" || el.kind === "braille-label";
}

/**
 * A bar is emitted centered on its category x tick (`bar-N` over `tick-x-N`),
 * so the bar base overlaps that tick by design. Skip only that exact pair;
 * any other bar/tick pairing is still checked.
 */
function isBarOwnCategoryTick(
  a: TactileElementBounds,
  b: TactileElementBounds,
): boolean {
  const bar = a.kind === "bar" ? a : b.kind === "bar" ? b : null;
  const tick = a.kind === "tick" ? a : b.kind === "tick" ? b : null;
  if (!bar || !tick) return false;
  const barMatch = /^bar-(\d+)$/.exec(bar.id);
  const tickMatch = /^tick-x-(\d+)$/.exec(tick.id);
  if (!barMatch || !tickMatch) return false;
  return Number(barMatch[1]) === Number(tickMatch[1]);
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function pointInRect(px: number, py: number, r: RectShape): boolean {
  return px >= r.minX && px <= r.maxX && py >= r.minY && py <= r.maxY;
}

/** Closest point on an axis-aligned rect (area) to a point. */
function pointRect(
  px: number,
  py: number,
  r: RectShape,
): { dist: number; qx: number; qy: number } {
  const qx = Math.min(Math.max(px, r.minX), r.maxX);
  const qy = Math.min(Math.max(py, r.minY), r.maxY);
  return { dist: Math.hypot(px - qx, py - qy), qx, qy };
}

/** Closest point on segment AB to point P. */
function pointSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { dist: number; qx: number; qy: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? clamp01(((px - ax) * dx + (py - ay) * dy) / len2) : 0;
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return { dist: Math.hypot(px - qx, py - qy), qx, qy };
}

/**
 * Closest points between segments AB and CD (Ericson, Real-Time Collision
 * Detection): exact minimum, with c1 on AB and c2 on CD.
 */
function segmentSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): { dist: number; c1x: number; c1y: number; c2x: number; c2y: number } {
  const d1x = bx - ax;
  const d1y = by - ay;
  const d2x = dx - cx;
  const d2y = dy - cy;
  const rx = ax - cx;
  const ry = ay - cy;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  const EPS = 1e-12;
  let s = 0;
  let t = 0;

  if (a <= EPS && e <= EPS) {
    s = 0;
    t = 0;
  } else if (a <= EPS) {
    s = 0;
    t = clamp01(f / e);
  } else {
    const c = d1x * rx + d1y * ry;
    if (e <= EPS) {
      t = 0;
      s = clamp01(-c / a);
    } else {
      const b = d1x * d2x + d1y * d2y;
      const denom = a * e - b * b;
      s = Math.abs(denom) > EPS ? clamp01((b * f - c * e) / denom) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }

  const c1x = ax + s * d1x;
  const c1y = ay + s * d1y;
  const c2x = cx + t * d2x;
  const c2y = cy + t * d2y;
  return { dist: Math.hypot(c1x - c2x, c1y - c2y), c1x, c1y, c2x, c2y };
}

/** Closest points between segment AB and the rect's boundary (exact). */
function segmentRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: RectShape,
): { dist: number; c1x: number; c1y: number; c2x: number; c2y: number } {
  const insideA = pointInRect(ax, ay, r);
  const insideB = pointInRect(bx, by, r);
  if (insideA || insideB) {
    const px = insideA ? ax : bx;
    const py = insideA ? ay : by;
    return { dist: 0, c1x: px, c1y: py, c2x: px, c2y: py };
  }

  const edges: Array<[number, number, number, number]> = [
    [r.minX, r.minY, r.maxX, r.minY],
    [r.maxX, r.minY, r.maxX, r.maxY],
    [r.maxX, r.maxY, r.minX, r.maxY],
    [r.minX, r.maxY, r.minX, r.minY],
  ];
  let best = segmentSegment(ax, ay, bx, by, ...edges[0]);
  for (let i = 1; i < edges.length; i++) {
    const candidate = segmentSegment(ax, ay, bx, by, ...edges[i]);
    if (candidate.dist < best.dist) best = candidate;
  }
  return best;
}

/** Shrink a core distance by two radii and move the closest points outward. */
function withRadii(
  coreDist: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  r1: number,
  r2: number,
): Closest {
  const gap = Math.max(0, coreDist - r1 - r2);
  if (coreDist <= 1e-9) {
    return { gap, midX: (c1x + c2x) / 2, midY: (c1y + c2y) / 2 };
  }
  const ux = (c1x - c2x) / coreDist;
  const uy = (c1y - c2y) / coreDist;
  const p1x = c1x - r1 * ux;
  const p1y = c1y - r1 * uy;
  const p2x = c2x + r2 * ux;
  const p2y = c2y + r2 * uy;
  return { gap, midX: (p1x + p2x) / 2, midY: (p1y + p2y) / 2 };
}

function rectRect(a: RectShape, b: RectShape): Closest {
  const gapX = Math.max(a.minX - b.maxX, b.minX - a.maxX);
  const gapY = Math.max(a.minY - b.maxY, b.minY - a.maxY);

  let ax: number;
  let bx: number;
  let ay: number;
  let by: number;

  if (gapX > 0) {
    if (b.minX >= a.maxX) {
      ax = a.maxX;
      bx = b.minX;
    } else {
      ax = a.minX;
      bx = b.maxX;
    }
  } else {
    const lo = Math.max(a.minX, b.minX);
    const hi = Math.min(a.maxX, b.maxX);
    ax = bx = (lo + hi) / 2;
  }

  if (gapY > 0) {
    if (b.minY >= a.maxY) {
      ay = a.maxY;
      by = b.minY;
    } else {
      ay = a.minY;
      by = b.maxY;
    }
  } else {
    const lo = Math.max(a.minY, b.minY);
    const hi = Math.min(a.maxY, b.maxY);
    ay = by = (lo + hi) / 2;
  }

  return {
    gap: Math.max(0, Math.hypot(bx - ax, by - ay)),
    midX: (ax + bx) / 2,
    midY: (ay + by) / 2,
  };
}

function rectCapsule(rect: RectShape, cap: CapsuleShape): Closest {
  const s = segmentRect(cap.ax, cap.ay, cap.bx, cap.by, rect);
  return withRadii(s.dist, s.c1x, s.c1y, s.c2x, s.c2y, cap.radiusMm, 0);
}

function rectCircle(rect: RectShape, circle: CircleShape): Closest {
  const p = pointRect(circle.cx, circle.cy, rect);
  return withRadii(
    p.dist,
    circle.cx,
    circle.cy,
    p.qx,
    p.qy,
    circle.radiusMm,
    0,
  );
}

function capsuleCapsule(a: CapsuleShape, b: CapsuleShape): Closest {
  const s = segmentSegment(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
  return withRadii(
    s.dist,
    s.c1x,
    s.c1y,
    s.c2x,
    s.c2y,
    a.radiusMm,
    b.radiusMm,
  );
}

function capsuleCircle(cap: CapsuleShape, circle: CircleShape): Closest {
  const p = pointSegment(circle.cx, circle.cy, cap.ax, cap.ay, cap.bx, cap.by);
  return withRadii(
    p.dist,
    p.qx,
    p.qy,
    circle.cx,
    circle.cy,
    cap.radiusMm,
    circle.radiusMm,
  );
}

function circleCircle(a: CircleShape, b: CircleShape): Closest {
  const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
  return withRadii(
    dist,
    a.cx,
    a.cy,
    b.cx,
    b.cy,
    a.radiusMm,
    b.radiusMm,
  );
}

/** Exact edge-to-edge gap and closest-point midpoint for any shape pair. */
function shapeGap(a: ElementShape, b: ElementShape): Closest {
  if (a.type === "rect") {
    if (b.type === "rect") return rectRect(a, b);
    if (b.type === "capsule") return rectCapsule(a, b);
    return rectCircle(a, b);
  }
  if (a.type === "capsule") {
    if (b.type === "capsule") return capsuleCapsule(a, b);
    if (b.type === "circle") return capsuleCircle(a, b);
    return rectCapsule(b, a);
  }
  if (b.type === "circle") return circleCircle(a, b);
  if (b.type === "capsule") return capsuleCircle(b, a);
  return rectCircle(b, a);
}

function boundsGap(a: TactileElementBounds, b: TactileElementBounds): number {
  const dx = Math.max(
    0,
    a.boundsMm.minX - b.boundsMm.maxX,
    b.boundsMm.minX - a.boundsMm.maxX,
  );
  const dy = Math.max(
    0,
    a.boundsMm.minY - b.boundsMm.maxY,
    b.boundsMm.minY - a.boundsMm.maxY,
  );
  return Math.hypot(dx, dy);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function makePairIssue(
  kind: "data-data" | "data-braille",
  a: TactileElementBounds,
  b: TactileElementBounds,
  requiredGapMm: number,
  message: string,
  closest: Closest,
): CollisionIssue {
  return {
    id: `clarity-${kind}-${a.id}-${b.id}`,
    kind,
    message,
    positionMm: { xMm: closest.midX, yMm: closest.midY, zMm: 0 },
    measuredGapMm: round2(closest.gap),
    requiredGapMm,
    elementIds: [a.id, b.id],
  };
}

/**
 * Deterministic tactile-clarity validation in plate millimetres.
 *
 * - data-data: two data elements closer than `minTactileGapMm`. Consecutive
 *   segments of the same line series (adjacent in emission order) are skipped;
 *   non-adjacent segments of the same line are still checked.
 * - data-braille: data or structure vs Braille, and Braille vs Braille
 *   (reported as "label-label"), closer than `minBrailleClearanceMm`.
 * - out-of-bounds: element bounds outside the plate margin.
 *
 * Overlapping shapes report a 0 mm gap (never negative).
 */
export function validateClarity(
  elements: TactileElementBounds[],
  config: PlateConfig,
  plate: { widthMm: number; depthMm: number } = {
    widthMm: config.plateWidthMm,
    depthMm: config.plateDepthMm,
  },
): CollisionIssue[] {
  const issues: CollisionIssue[] = [];

  for (const el of elements) {
    const { minX, minY, maxX, maxY } = el.boundsMm;
    if (
      minX < config.marginMm ||
      minY < config.marginMm ||
      maxX > plate.widthMm - config.marginMm ||
      maxY > plate.depthMm - config.marginMm
    ) {
      issues.push({
        id: `clarity-out-of-bounds-${el.id}`,
        kind: "out-of-bounds",
        message: `Element ${el.id} (${el.kind}) extends outside the plate margin.`,
        positionMm: {
          xMm: (minX + maxX) / 2,
          yMm: (minY + maxY) / 2,
          zMm: 0,
        },
        measuredGapMm: 0,
        requiredGapMm: 0,
        elementIds: [el.id],
      });
    }
  }

  // Emission order within each line series, used to skip only adjacent segments.
  const groupOrder = new Map<TactileElementBounds, number>();
  const counters = new Map<string, number>();
  for (const el of elements) {
    if (el.kind === "line-segment" && el.groupId) {
      const order = counters.get(el.groupId) ?? 0;
      groupOrder.set(el, order);
      counters.set(el.groupId, order + 1);
    }
  }

  const isConsecutiveSegmentPair = (
    a: TactileElementBounds,
    b: TactileElementBounds,
  ): boolean => {
    if (a.kind !== "line-segment" || b.kind !== "line-segment") return false;
    if (!a.groupId || a.groupId !== b.groupId) return false;
    const oa = groupOrder.get(a);
    const ob = groupOrder.get(b);
    return oa !== undefined && ob !== undefined && Math.abs(oa - ob) === 1;
  };

  const minTactileGapMm = config.minTactileGapMm;
  const minBrailleClearanceMm = config.minBrailleClearanceMm;

  for (let i = 0; i < elements.length; i++) {
    const a = elements[i];
    for (let j = i + 1; j < elements.length; j++) {
      const b = elements[j];
      const aData = isData(a);
      const bData = isData(b);
      const aBraille = isBraille(a);
      const bBraille = isBraille(b);
      const aStructure = isStructure(a);
      const bStructure = isStructure(b);
      const aTick = a.kind === "tick";
      const bTick = b.kind === "tick";

      const checkTactileDataPair = () => {
        if (boundsGap(a, b) >= minTactileGapMm) return;
        const closest = shapeGap(a.shape, b.shape);
        if (closest.gap >= minTactileGapMm) return;
        issues.push(
          makePairIssue(
            "data-data",
            a,
            b,
            minTactileGapMm,
            `Data ${a.id} and ${b.id} are ${round2(closest.gap).toFixed(2)} mm apart (minimum ${minTactileGapMm} mm).`,
            closest,
          ),
        );
      };

      // data-data.
      if (aData && bData) {
        if (isConsecutiveSegmentPair(a, b)) continue;
        checkTactileDataPair();
        continue;
      }

      // data vs tick is data-data. Only a bar vs its own category x tick is
      // skipped (the bar base is centered on and overlaps that tick by design);
      // data vs axis stays skipped because bars rest on the x-axis and lines
      // start from the axis region.
      if ((aData && bTick) || (aTick && bData)) {
        if (isBarOwnCategoryTick(a, b)) continue;
        checkTactileDataPair();
        continue;
      }

      // data-braille (data vs Braille, and structure vs Braille).
      if ((aData && bBraille) || (aBraille && bData) || (aStructure && bBraille) || (aBraille && bStructure)) {
        if (boundsGap(a, b) >= minBrailleClearanceMm) continue;
        const closest = shapeGap(a.shape, b.shape);
        if (closest.gap >= minBrailleClearanceMm) continue;
        issues.push(
          makePairIssue(
            "data-braille",
            a,
            b,
            minBrailleClearanceMm,
            `${a.id} (${a.kind}) is ${round2(closest.gap).toFixed(2)} mm from Braille ${b.id} (minimum ${minBrailleClearanceMm} mm).`,
            closest,
          ),
        );
        continue;
      }

      // braille-braille is reported under data-braille as label-label.
      if (aBraille && bBraille) {
        if (boundsGap(a, b) >= minBrailleClearanceMm) continue;
        const closest = shapeGap(a.shape, b.shape);
        if (closest.gap >= minBrailleClearanceMm) continue;
        issues.push(
          makePairIssue(
            "data-braille",
            a,
            b,
            minBrailleClearanceMm,
            `Braille label-label ${a.id} and ${b.id} are ${round2(closest.gap).toFixed(2)} mm apart (minimum ${minBrailleClearanceMm} mm).`,
            closest,
          ),
        );
      }

      // Remaining pairs are touching by design: data vs axis (bars sit on the
      // x-axis, lines start from the axis region), axis vs tick, and tick vs tick.
    }
  }

  issues.sort((x, y) => {
    if (x.kind !== y.kind) return x.kind < y.kind ? -1 : 1;
    return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
  });
  return issues;
}

/** Combines clarity issues, compile issues, and mesh integrity into a report. */
export function validateChart(
  compileResult: CompileChartResult,
  config: PlateConfig,
): ValidationReport {
  const clarityIssues = [
    ...validateClarity(compileResult.elements, config, {
      widthMm: config.plateWidthMm,
      depthMm: config.plateDepthMm,
    }),
    ...compileResult.compileIssues,
  ];
  const mesh = validateMesh(compileResult.group);
  return {
    status: clarityIssues.length === 0 && mesh.ok ? "PASS" : "FAIL",
    clarityIssues,
    mesh,
    compileTimeMs: compileResult.compileTimeMs,
  };
}
