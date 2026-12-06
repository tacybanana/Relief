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
  param: "plateWidthMm" | "plateDepthMm";
  beforeMm: number;
  afterMm: number;
}

export interface ScatterMergedCluster {
  sourceIndices: number[];
  resultPoint: { x: number; y: number; label?: string; merged: true };
  boundsData: { minX: number; minY: number; maxX: number; maxY: number };
}

export type AutoSpaceStep =
  | {
      iteration: number;
      action: "widen-width" | "widen-depth";
      changed: AutoSpaceParamChange[];
      issuesBefore: number;
      issuesAfter: number;
    }
  | {
      iteration: number;
      action: "simplify-line";
      pointsBefore: number;
      pointsAfter: number;
      epsilonMm: number;
      perpendicularDeviationMm: number;
      maxDeviationData: number;
      verticalDeviationData: number;
      issuesBefore: number;
      issuesAfter: number;
    }
  | {
      iteration: number;
      action: "merge-scatter";
      pointsBefore: number;
      pointsAfter: number;
      mergedClusters: ScatterMergedCluster[];
      issuesBefore: number;
      issuesAfter: number;
    };

export interface AutoSpaceResult {
  data: ChartSemanticData;
  config: PlateConfig;
  compileResult: CompileChartResult;
  report: ValidationReport;
  steps: AutoSpaceStep[];
  dataChanged: boolean;
  summary: string;
  finalPlateMm: { widthMm: number; depthMm: number };
  bedWarning?: string;
}

/**
 * Default printer bed limits: 220 x 220 mm (Ender-3 class, Prusa MK3/MK4,
 * Bambu X1/P1/A1). Smaller beds such as Bambu A1 mini / Prusa Mini (180 x 180 mm)
 * are not covered by the default and must pass explicit smaller limits.
 */
export const DEFAULT_AUTO_SPACE_LIMITS: AutoSpaceLimits = {
  maxPlateWidthMm: 220,
  maxPlateDepthMm: 220,
  maxIterations: 12,
};

const WIDTH_STEP_MM = 20;
const DEPTH_STEP_MM = 20;
const RDP_EPSILONS_MM = [0.5, 1, 2, 4, 8, 16];
const HARD_COMPILE_CAP = 30;

function hasVerticalIssue(issues: CollisionIssue[]): boolean {
  return issues.some((issue) => {
    if (issue.id.includes("title") || issue.id.includes("y-tick-overlap")) {
      return true;
    }
    const allTitleOrY =
      issue.elementIds.length > 0 &&
      issue.elementIds.every(
        (id) => id.startsWith("braille-title") || id.startsWith("braille-y-"),
      );
    return allTitleOrY;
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
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** y of the simplified segment at a given original x (data units). */
function interpolateYAtX(
  x: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  if (Math.abs(dx) < 1e-12) return ay;
  const t = (x - ax) / dx;
  return ay + t * (by - ay);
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
): {
  points: ChartSemanticData["dataPoints"];
  perpendicularDeviationMm: number;
  maxDeviationData: number;
  verticalDeviationData: number;
} {
  if (points.length <= 3) {
    return {
      points,
      perpendicularDeviationMm: 0,
      maxDeviationData: 0,
      verticalDeviationData: 0,
    };
  }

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

  const keptIndices = Array.from(keep).sort((a, b) => a - b);
  let perpendicularDeviationMm = 0;
  let maxDeviationData = 0;
  let verticalDeviationData = 0;

  for (let k = 0; k < keptIndices.length - 1; k++) {
    const start = keptIndices[k];
    const end = keptIndices[k + 1];
    for (let i = start + 1; i < end; i++) {
      const devMm = perpendicularDistance(
        coords[i].xMm,
        coords[i].yMm,
        coords[start].xMm,
        coords[start].yMm,
        coords[end].xMm,
        coords[end].yMm,
      );
      const devData = perpendicularDistance(
        points[i].x,
        points[i].y,
        points[start].x,
        points[start].y,
        points[end].x,
        points[end].y,
      );
      const simplifiedY = interpolateYAtX(
        points[i].x,
        points[start].x,
        points[start].y,
        points[end].x,
        points[end].y,
      );
      const verticalDev = Math.abs(points[i].y - simplifiedY);
      if (devMm > perpendicularDeviationMm) perpendicularDeviationMm = devMm;
      if (devData > maxDeviationData) maxDeviationData = devData;
      if (verticalDev > verticalDeviationData) verticalDeviationData = verticalDev;
    }
  }

  return {
    points: keptIndices.map((idx) => ({ ...points[idx] })),
    perpendicularDeviationMm: Math.round(perpendicularDeviationMm * 1000) / 1000,
    maxDeviationData: Math.round(maxDeviationData * 1000) / 1000,
    verticalDeviationData: Math.round(verticalDeviationData * 1000) / 1000,
  };
}

function mergeScatterClusters(
  points: ChartSemanticData["dataPoints"],
  plotWidthMm: number,
  plotHeightMm: number,
  minCenterDistMm: number,
): { points: ChartSemanticData["dataPoints"]; mergedClusters: ScatterMergedCluster[] } {
  if (points.length <= 1) return { points, mergedClusters: [] };

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const xSpan = maxX - minX;
  const ySpan = maxY - minY;

  // Global min/max X and Y points are anchors: they pin the axis ranges.
  let minXIdx = 0;
  let maxXIdx = 0;
  let minYIdx = 0;
  let maxYIdx = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].x < points[minXIdx].x) minXIdx = i;
    if (points[i].x > points[maxXIdx].x) maxXIdx = i;
    if (points[i].y < points[minYIdx].y) minYIdx = i;
    if (points[i].y > points[maxYIdx].y) maxYIdx = i;
  }
  const anchored = new Set<number>([minXIdx, maxXIdx, minYIdx, maxYIdx]);

  const coords = points.map((p) => ({
    xMm: xSpan > 0 ? ((p.x - minX) / xSpan) * plotWidthMm : plotWidthMm / 2,
    yMm: ySpan > 0 ? ((p.y - minY) / ySpan) * plotHeightMm : plotHeightMm / 2,
  }));

  const visited = new Array<boolean>(points.length).fill(false);
  const merged: ChartSemanticData["dataPoints"] = [];
  const mergedClusters: ScatterMergedCluster[] = [];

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
      continue;
    }

    // A cluster that contains an anchor folds every member onto that anchor so
    // the extreme stays exact instead of drifting to a fabricated average.
    // If two distinct anchors share a cluster, keep the one farther from the
    // cluster centroid (the more extreme outlier; ties -> lowest index); the
    // other anchor is within the merge tolerance, and computeNiceTicks rounds
    // the axis range to the same nice bounds, so axis ranges stay unchanged.
    const anchorIdxs = clusterIndices.filter((idx) => anchored.has(idx));
    let repX: number;
    let repY: number;
    if (anchorIdxs.length === 0) {
      repX =
        clusterIndices.reduce((sum, idx) => sum + points[idx].x, 0) / clusterIndices.length;
      repY =
        clusterIndices.reduce((sum, idx) => sum + points[idx].y, 0) / clusterIndices.length;
    } else {
      const centroidX =
        clusterIndices.reduce((sum, idx) => sum + coords[idx].xMm, 0) / clusterIndices.length;
      const centroidY =
        clusterIndices.reduce((sum, idx) => sum + coords[idx].yMm, 0) / clusterIndices.length;
      let repIdx = anchorIdxs[0];
      let repDist = -1;
      for (const idx of anchorIdxs) {
        const dist = Math.hypot(coords[idx].xMm - centroidX, coords[idx].yMm - centroidY);
        if (dist > repDist + 1e-12 || (Math.abs(dist - repDist) <= 1e-12 && idx < repIdx)) {
          repIdx = idx;
          repDist = dist;
        }
      }
      repX = points[repIdx].x;
      repY = points[repIdx].y;
    }

    const firstLabel = clusterIndices
      .map((idx) => points[idx].label)
      .find((label) => label !== undefined);
    const label = firstLabel ? `${firstLabel} +${clusterIndices.length - 1}` : undefined;
    const resultPoint = label ? { x: repX, y: repY, label } : { x: repX, y: repY };
    merged.push(resultPoint);

    const cxs = clusterIndices.map((idx) => points[idx].x);
    const cys = clusterIndices.map((idx) => points[idx].y);
    mergedClusters.push({
      sourceIndices: clusterIndices,
      resultPoint: { ...resultPoint, merged: true },
      boundsData: {
        minX: Math.min(...cxs),
        minY: Math.min(...cys),
        maxX: Math.max(...cxs),
        maxY: Math.max(...cys),
      },
    });
  }

  return { points: merged, mergedClusters };
}

function buildSummary(
  originalData: ChartSemanticData,
  finalData: ChartSemanticData,
  originalConfig: PlateConfig,
  finalConfig: PlateConfig,
  steps: AutoSpaceStep[],
  report: ValidationReport,
): string {
  if (steps.length === 0) {
    return "No changes needed; plate already passes.";
  }

  const parts: string[] = [];
  if (
    finalConfig.plateWidthMm !== originalConfig.plateWidthMm ||
    finalConfig.plateDepthMm !== originalConfig.plateDepthMm
  ) {
    parts.push(
      `Widened plate ${originalConfig.plateWidthMm}x${originalConfig.plateDepthMm} -> ${finalConfig.plateWidthMm}x${finalConfig.plateDepthMm} mm`,
    );
  }

  const lineSteps = steps.filter(
    (s): s is Extract<AutoSpaceStep, { action: "simplify-line" }> => s.action === "simplify-line",
  );
  if (lineSteps.length > 0) {
    const maxDev = Math.max(...lineSteps.map((s) => s.perpendicularDeviationMm));
    parts.push(
      `Simplified ${originalData.dataPoints.length} -> ${finalData.dataPoints.length} points (max deviation ${maxDev.toFixed(2)} mm)`,
    );
  }

  const scatterSteps = steps.filter(
    (s): s is Extract<AutoSpaceStep, { action: "merge-scatter" }> => s.action === "merge-scatter",
  );
  if (scatterSteps.length > 0) {
    const clusterCount = scatterSteps.reduce((sum, s) => sum + s.mergedClusters.length, 0);
    parts.push(
      `Merged ${originalData.dataPoints.length} -> ${finalData.dataPoints.length} points across ${clusterCount} cluster(s)`,
    );
  }

  parts.push(`Status: ${report.status}`);
  return parts.join("; ") + ".";
}

/**
 * Deterministically widens the tactile plate (up to `limits`) and, for
 * `line` / `scatter` charts, simplifies point density until `validateChart`
 * returns `PASS` or limits are reached.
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
  let totalCompiles = 1;
  const steps: AutoSpaceStep[] = [];

  const finalize = (): AutoSpaceResult => {
    const finalPlateMm = {
      widthMm: currentConfig.plateWidthMm,
      depthMm: currentConfig.plateDepthMm,
    };
    const exceedsBed =
      finalPlateMm.widthMm > limits.maxPlateWidthMm ||
      finalPlateMm.depthMm > limits.maxPlateDepthMm;
    const bedWarning = exceedsBed
      ? `Plate ${finalPlateMm.widthMm}x${finalPlateMm.depthMm} mm exceeds bed limit ${limits.maxPlateWidthMm}x${limits.maxPlateDepthMm} mm.`
      : undefined;

    return {
      data: currentData,
      config: currentConfig,
      compileResult,
      report,
      steps,
      dataChanged: currentData.dataPoints.length !== data.dataPoints.length,
      summary: buildSummary(data, currentData, config, currentConfig, steps, report),
      finalPlateMm,
      ...(bedWarning ? { bedWarning } : {}),
    };
  };

  if (report.status === "PASS") {
    return finalize();
  }

  let rdpAttempt = 0;
  let widenCount = 0;
  let widenWidthStalled = false;
  let productiveSteps = 0;

  const issueDeficit = (issues: CollisionIssue[]): number =>
    issues.reduce((sum, i) => sum + Math.max(0, i.requiredGapMm - i.measuredGapMm), 0);

  while (
    report.status === "FAIL" &&
    productiveSteps < limits.maxIterations &&
    totalCompiles < HARD_COMPILE_CAP
  ) {
    const issuesBefore = report.clarityIssues.length;
    const deficitBefore = issueDeficit(report.clarityIssues);
    const dataDataBefore = report.clarityIssues.filter((i) => i.kind === "data-data").length;
    const preferVertical = hasVerticalIssue(report.clarityIssues);

    const canSimplifyLine =
      currentData.chartType === "line" &&
      currentData.dataPoints.length > 3 &&
      rdpAttempt < RDP_EPSILONS_MM.length;
    const canMergeScatter =
      currentData.chartType === "scatter" && currentData.dataPoints.length > 1;
    const hasDataData = dataDataBefore > 0;
    const preferSimplifyNow =
      (canSimplifyLine || canMergeScatter) && hasDataData && (widenCount >= 2 || widenWidthStalled);

    // Phase A: Widen plate when not stalled and before 3rd widen on line/scatter data-data.
    if (!preferSimplifyNow && !widenWidthStalled) {
      let nextConfig: PlateConfig | null = null;
      let action: "widen-width" | "widen-depth" | null = null;
      let changed: AutoSpaceParamChange[] = [];

      if (preferVertical && currentConfig.plateDepthMm < limits.maxPlateDepthMm) {
        const before = currentConfig.plateDepthMm;
        const after = Math.min(limits.maxPlateDepthMm, before + DEPTH_STEP_MM);
        nextConfig = { ...currentConfig, plateDepthMm: after };
        action = "widen-depth";
        changed = [{ param: "plateDepthMm", beforeMm: before, afterMm: after }];
      } else if (currentConfig.plateWidthMm < limits.maxPlateWidthMm) {
        const before = currentConfig.plateWidthMm;
        const after = Math.min(limits.maxPlateWidthMm, before + WIDTH_STEP_MM);
        nextConfig = { ...currentConfig, plateWidthMm: after };
        action = "widen-width";
        changed = [{ param: "plateWidthMm", beforeMm: before, afterMm: after }];
      } else if (
        currentConfig.plateDepthMm < limits.maxPlateDepthMm &&
        currentData.chartType !== "bar"
      ) {
        const before = currentConfig.plateDepthMm;
        const after = Math.min(limits.maxPlateDepthMm, before + DEPTH_STEP_MM);
        nextConfig = { ...currentConfig, plateDepthMm: after };
        action = "widen-depth";
        changed = [{ param: "plateDepthMm", beforeMm: before, afterMm: after }];
      }

      if (nextConfig && action) {
        const candCompile = compileChart(currentData, nextConfig);
        const candReport = validateChart(candCompile, nextConfig);
        totalCompiles++;
        widenCount++;

        const issuesAfter = candReport.clarityIssues.length;
        const deficitAfter = issueDeficit(candReport.clarityIssues);
        const dataDataAfter = candReport.clarityIssues.filter((i) => i.kind === "data-data").length;
        const improved =
          issuesAfter < issuesBefore ||
          dataDataAfter < dataDataBefore ||
          deficitAfter < deficitBefore - 1e-4;

        if (action === "widen-width" && !improved) {
          widenWidthStalled = true;
        }

        if (improved) {
          currentConfig = nextConfig;
          compileResult = candCompile;
          report = candReport;
          productiveSteps++;
          steps.push({
            iteration: productiveSteps,
            action,
            changed,
            issuesBefore,
            issuesAfter,
          });
          continue;
        }

        if (!canSimplifyLine && !canMergeScatter) {
          break;
        }
      }
    }

    // Phase B: Line simplification or scatter cluster merge.
    if (canSimplifyLine) {
      const bounds = getPlotBounds(currentConfig, {
        hasXAxisLabel: currentData.xAxisLabel.trim().length > 0,
        hasYAxisLabel: currentData.yAxisLabel.trim().length > 0,
      });
      const beforeCount = currentData.dataPoints.length;
      let simplified: ReturnType<typeof simplifyLineRdp> | null = null;
      let usedEpsilon = 0;

      while (rdpAttempt < RDP_EPSILONS_MM.length) {
        const eps = RDP_EPSILONS_MM[rdpAttempt++];
        const cand = simplifyLineRdp(currentData.dataPoints, bounds.widthMm, bounds.heightMm, eps);
        if (cand.points.length < beforeCount) {
          simplified = cand;
          usedEpsilon = eps;
          break;
        }
      }

      if (!simplified) break;

      currentData = { ...currentData, dataPoints: simplified.points };
      compileResult = compileChart(currentData, currentConfig);
      report = validateChart(compileResult, currentConfig);
      totalCompiles++;
      productiveSteps++;

      steps.push({
        iteration: productiveSteps,
        action: "simplify-line",
        pointsBefore: beforeCount,
        pointsAfter: simplified.points.length,
        epsilonMm: usedEpsilon,
        perpendicularDeviationMm: simplified.perpendicularDeviationMm,
        maxDeviationData: simplified.maxDeviationData,
        verticalDeviationData: simplified.verticalDeviationData,
        issuesBefore,
        issuesAfter: report.clarityIssues.length,
      });
      continue;
    }

    if (canMergeScatter) {
      const bounds = getPlotBounds(currentConfig, {
        hasXAxisLabel: currentData.xAxisLabel.trim().length > 0,
        hasYAxisLabel: currentData.yAxisLabel.trim().length > 0,
      });
      const beforeCount = currentData.dataPoints.length;
      const minCenterDist = currentConfig.pointDiameterMm + currentConfig.minTactileGapMm;
      const merged = mergeScatterClusters(
        currentData.dataPoints,
        bounds.widthMm,
        bounds.heightMm,
        minCenterDist,
      );
      if (merged.points.length === beforeCount) break;

      currentData = { ...currentData, dataPoints: merged.points };
      compileResult = compileChart(currentData, currentConfig);
      report = validateChart(compileResult, currentConfig);
      totalCompiles++;
      productiveSteps++;

      steps.push({
        iteration: productiveSteps,
        action: "merge-scatter",
        pointsBefore: beforeCount,
        pointsAfter: merged.points.length,
        mergedClusters: merged.mergedClusters,
        issuesBefore,
        issuesAfter: report.clarityIssues.length,
      });
      continue;
    }

    break;
  }

  return finalize();
}
