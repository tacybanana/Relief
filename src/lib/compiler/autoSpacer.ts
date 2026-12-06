import type { ChartSemanticData, CollisionIssue, PlateConfig, ValidationReport } from "../../types/tactile";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { validateChart } from "../validator/clarityValidator.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { compileChart, type CompileChartResult } from "./chartGeometry.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { getPlotBounds } from "./plateBuilder.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "./plateConfig.ts";

export interface AutoSpaceLimits {
  maxPlateWidthMm: number;
  maxPlateDepthMm: number;
  maxIterations: number;
}

export interface AutoSpaceParamChange {
  param: string;
  beforeMm: number;
  afterMm: number;
}

export interface AutoSpaceStep {
  iteration: number;
  action: "widen-width" | "widen-depth" | "simplify-line" | "merge-scatter";
  changed: AutoSpaceParamChange[];
  issuesBefore: number;
  issuesAfter: number;
}

export interface AutoSpaceResult {
  data: ChartSemanticData;
  config: PlateConfig;
  compileResult: CompileChartResult;
  report: ValidationReport;
  steps: AutoSpaceStep[];
}

export const DEFAULT_AUTO_SPACE_LIMITS: AutoSpaceLimits = {
  maxPlateWidthMm: 250,
  maxPlateDepthMm: 200,
  maxIterations: 12,
};

const WIDTH_STEP_MM = 25;
const DEPTH_STEP_MM = 30;
const RDP_EPSILONS_MM = [0.5, 1, 2, 4, 8, 16];

/**
 * Classifies whether current issues require vertical (`plateDepthMm`) widening.
 * Title wrapping, Y-axis label, and Y-tick vertical crowding are vertical;
 * bar width/gap, X-label overlap, and horizontal crowding use `plateWidthMm`.
 */
function hasVerticalIssue(issues: CollisionIssue[]): boolean {
  return issues.some((issue) => {
    if (
      issue.id.includes("title") ||
      issue.id.includes("y-tick") ||
      issue.id.includes("y-axis")
    ) {
      return true;
    }
    return issue.elementIds.some(
      (id) => id.startsWith("braille-title") || id.startsWith("braille-y-"),
    );
  });
}

function perpendicularDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = ((px - ax) * dx + (py - ay) * dy) / len2;
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function rdpRange(
  coords: Array<{ xMm: number; yMm: number }>,
  startIdx: number,
  endIdx: number,
  epsilonMm: number,
  keep: Set<number>,
): void {
  if (endIdx - startIdx <= 1) return;
  let maxDist = -1;
  let maxIdx = -1;
  const a = coords[startIdx];
  const b = coords[endIdx];

  for (let i = startIdx + 1; i < endIdx; i++) {
    const d = perpendicularDistance(coords[i].xMm, coords[i].yMm, a.xMm, a.yMm, b.xMm, b.yMm);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilonMm && maxIdx !== -1) {
    keep.add(maxIdx);
    rdpRange(coords, startIdx, maxIdx, epsilonMm, keep);
    rdpRange(coords, maxIdx, endIdx, epsilonMm, keep);
  }
}

function simplifyLineRdp(
  points: ChartSemanticData["dataPoints"],
  plotWidthMm: number,
  plotHeightMm: number,
  epsilonMm: number,
): ChartSemanticData["dataPoints"] {
  if (points.length <= 3) return points;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const xSpan = maxX - minX;
  const ySpan = maxY - minY;

  const coords = points.map((p) => ({
    xMm: xSpan > 0 ? ((p.x - minX) / xSpan) * plotWidthMm : plotWidthMm / 2,
    yMm: ySpan > 0 ? ((p.y - minY) / ySpan) * plotHeightMm : plotHeightMm / 2,
  }));

  let minYIdx = 0;
  let maxYIdx = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].y < points[minYIdx].y) minYIdx = i;
    if (points[i].y > points[maxYIdx].y) maxYIdx = i;
  }

  const anchors = Array.from(new Set([0, minYIdx, maxYIdx, points.length - 1])).sort(
    (a, b) => a - b,
  );
  const keep = new Set<number>(anchors);
  for (let a = 0; a < anchors.length - 1; a++) {
    rdpRange(coords, anchors[a], anchors[a + 1], epsilonMm, keep);
  }

  return Array.from(keep)
    .sort((a, b) => a - b)
    .map((idx) => ({ ...points[idx] }));
}

function mergeScatterClusters(
  points: ChartSemanticData["dataPoints"],
  plotWidthMm: number,
  plotHeightMm: number,
  minCenterDistMm: number,
): ChartSemanticData["dataPoints"] {
  if (points.length <= 1) return points;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const xSpan = maxX - minX;
  const ySpan = maxY - minY;

  const coords = points.map((p) => ({
    xMm: xSpan > 0 ? ((p.x - minX) / xSpan) * plotWidthMm : plotWidthMm / 2,
    yMm: ySpan > 0 ? ((p.y - minY) / ySpan) * plotHeightMm : plotHeightMm / 2,
  }));

  const visited = new Array<boolean>(points.length).fill(false);
  const merged: ChartSemanticData["dataPoints"] = [];

  for (let i = 0; i < points.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const clusterIndices = [i];

    for (let j = i + 1; j < points.length; j++) {
      if (visited[j]) continue;
      const dist = Math.hypot(
        coords[j].xMm - coords[i].xMm,
        coords[j].yMm - coords[i].yMm,
      );
      if (dist < minCenterDistMm) {
        visited[j] = true;
        clusterIndices.push(j);
      }
    }

    if (clusterIndices.length === 1) {
      merged.push({ ...points[i] });
    } else {
      const avgX =
        clusterIndices.reduce((sum, idx) => sum + points[idx].x, 0) / clusterIndices.length;
      const avgY =
        clusterIndices.reduce((sum, idx) => sum + points[idx].y, 0) / clusterIndices.length;
      merged.push({ x: avgX, y: avgY });
    }
  }

  return merged;
}

/**
 * Deterministically widens the tactile plate (up to `limits`) and, for
 * `line` / `scatter` charts when still failing at max plate size, simplifies
 * point density until `validateChart` returns `PASS` or `maxIterations` is reached.
 */
export function autoSpace(
  data: ChartSemanticData,
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
  limits: AutoSpaceLimits = DEFAULT_AUTO_SPACE_LIMITS,
): AutoSpaceResult {
  let currentData: ChartSemanticData = {
    ...data,
    dataPoints: data.dataPoints.map((p) => ({ ...p })),
  };
  let currentConfig: PlateConfig = { ...config };

  let compileResult = compileChart(currentData, currentConfig);
  let report = validateChart(compileResult, currentConfig);
  const steps: AutoSpaceStep[] = [];

  if (report.status === "PASS") {
    return { data: currentData, config: currentConfig, compileResult, report, steps };
  }

  let rdpAttempt = 0;

  for (let iter = 1; iter <= limits.maxIterations && report.status === "FAIL"; iter++) {
    const issuesBefore = report.clarityIssues.length;
    const preferVertical = hasVerticalIssue(report.clarityIssues);
    let stepAction: AutoSpaceStep["action"] | null = null;
    let changed: AutoSpaceParamChange[] = [];

    if (preferVertical && currentConfig.plateDepthMm < limits.maxPlateDepthMm) {
      const before = currentConfig.plateDepthMm;
      const after = Math.min(limits.maxPlateDepthMm, before + DEPTH_STEP_MM);
      currentConfig = { ...currentConfig, plateDepthMm: after };
      stepAction = "widen-depth";
      changed = [{ param: "plateDepthMm", beforeMm: before, afterMm: after }];
    } else if (currentConfig.plateWidthMm < limits.maxPlateWidthMm) {
      const before = currentConfig.plateWidthMm;
      const after = Math.min(limits.maxPlateWidthMm, before + WIDTH_STEP_MM);
      currentConfig = { ...currentConfig, plateWidthMm: after };
      stepAction = "widen-width";
      changed = [{ param: "plateWidthMm", beforeMm: before, afterMm: after }];
    } else if (currentConfig.plateDepthMm < limits.maxPlateDepthMm && currentData.chartType !== "bar") {
      const before = currentConfig.plateDepthMm;
      const after = Math.min(limits.maxPlateDepthMm, before + DEPTH_STEP_MM);
      currentConfig = { ...currentConfig, plateDepthMm: after };
      stepAction = "widen-depth";
      changed = [{ param: "plateDepthMm", beforeMm: before, afterMm: after }];
    } else if (currentData.chartType === "line" && currentData.dataPoints.length > 3) {
      const bounds = getPlotBounds(currentConfig, {
        hasXAxisLabel: currentData.xAxisLabel.trim().length > 0,
        hasYAxisLabel: currentData.yAxisLabel.trim().length > 0,
      });
      const beforeCount = currentData.dataPoints.length;
      let nextPoints = currentData.dataPoints;
      while (rdpAttempt < RDP_EPSILONS_MM.length) {
        const eps = RDP_EPSILONS_MM[rdpAttempt++];
        const candidate = simplifyLineRdp(
          currentData.dataPoints,
          bounds.widthMm,
          bounds.heightMm,
          eps,
        );
        if (candidate.length < beforeCount) {
          nextPoints = candidate;
          break;
        }
      }
      if (nextPoints.length === beforeCount) break;
      currentData = { ...currentData, dataPoints: nextPoints };
      stepAction = "simplify-line";
      changed = [{ param: "dataPoints.length", beforeMm: beforeCount, afterMm: nextPoints.length }];
    } else if (currentData.chartType === "scatter" && currentData.dataPoints.length > 1) {
      const bounds = getPlotBounds(currentConfig, {
        hasXAxisLabel: currentData.xAxisLabel.trim().length > 0,
        hasYAxisLabel: currentData.yAxisLabel.trim().length > 0,
      });
      const beforeCount = currentData.dataPoints.length;
      const minCenterDist = currentConfig.pointDiameterMm + currentConfig.minTactileGapMm;
      const nextPoints = mergeScatterClusters(
        currentData.dataPoints,
        bounds.widthMm,
        bounds.heightMm,
        minCenterDist,
      );
      if (nextPoints.length === beforeCount) break;
      currentData = { ...currentData, dataPoints: nextPoints };
      stepAction = "merge-scatter";
      changed = [{ param: "dataPoints.length", beforeMm: beforeCount, afterMm: nextPoints.length }];
    } else {
      break;
    }

    compileResult = compileChart(currentData, currentConfig);
    report = validateChart(compileResult, currentConfig);

    steps.push({
      iteration: iter,
      action: stepAction,
      changed,
      issuesBefore,
      issuesAfter: report.clarityIssues.length,
    });
  }

  return {
    data: currentData,
    config: currentConfig,
    compileResult,
    report,
    steps,
  };
}
