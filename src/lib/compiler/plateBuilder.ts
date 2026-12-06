import * as THREE from "three";
import type { PlateConfig } from "../../types/tactile";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { DEFAULT_PLATE_CONFIG } from "./plateConfig.ts";

export interface PlotBoundsMm {
  originXMm: number;
  originYMm: number;
  maxXMm: number;
  maxYMm: number;
  widthMm: number;
  heightMm: number;
  titleOriginMm: { xMm: number; yMm: number };
  xAxisLabelOriginMm: { xMm: number; yMm: number };
  yAxisLabelOriginMm: { xMm: number; yMm: number };
}

export interface StructuralElementBounds {
  id: string;
  kind: "axis" | "tick";
  boundsMm: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  shape: {
    type: "rect";
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

export interface PlateBuildResult {
  group: THREE.Group;
  plotBounds: PlotBoundsMm;
  structuralElements: StructuralElementBounds[];
}

export interface PlateLayoutOptions {
  xMm?: number[];
  yMm?: number[];
  titleLineCount?: number;
  hasXAxisLabel?: boolean;
  hasYAxisLabel?: boolean;
  yTickLabelMaxWidthMm?: number;
  categoryLabelLineCount?: number;
}

/**
 * Computes the usable 2D chart plotting region inside the tactile plate,
 * reserving bottom/left space for tick marks + category/tick + xAxis Braille labels
 * and top space for Braille title + yAxis label + top-right orientation chamfer.
 */
export function getPlotBounds(
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
  options?: {
    titleLineCount?: number;
    hasXAxisLabel?: boolean;
    hasYAxisLabel?: boolean;
    yTickLabelMaxWidthMm?: number;
    categoryLabelLineCount?: number;
  },
): PlotBoundsMm {
  const halfTick = config.tickLengthMm / 2;
  const dotRadius = config.brailleDotBaseDiameterMm / 2;
  const brailleCellHeight = config.brailleDotSpacingMm * 2;
  const fullBrailleHeight = brailleCellHeight + 2 * dotRadius;
  const effectiveTitleLines = Math.max(1, options?.titleLineCount ?? 1);
  const hasXAxisLabel = options?.hasXAxisLabel ?? false;
  const hasYAxisLabel = options?.hasYAxisLabel ?? false;
  const yTickLabelMaxWidthMm = options?.yTickLabelMaxWidthMm ?? 0;
  const categoryLabelLineCount = Math.max(
    1,
    Math.floor(options?.categoryLabelLineCount ?? 1),
  );
  const extraCategoryLines = (categoryLabelLineCount - 1) * config.brailleLineSpacingMm;

  const categoryBand =
    halfTick + config.minBrailleClearanceMm + fullBrailleHeight + extraCategoryLines;
  const xLabelBand = hasXAxisLabel ? config.minBrailleClearanceMm + fullBrailleHeight : 0;

  const originXMm = Math.max(
    config.marginMm + halfTick + config.minBrailleClearanceMm + 8,
    config.marginMm + yTickLabelMaxWidthMm + config.minBrailleClearanceMm + halfTick,
  );
  const originYMm = config.marginMm + categoryBand + xLabelBand + 2;
  const maxXMm = config.plateWidthMm - config.marginMm - config.cornerNotchMm;

  const titleOriginYMm = config.plateDepthMm - config.marginMm - dotRadius;
  const titleBottomEdgeMm =
    titleOriginYMm -
    (effectiveTitleLines - 1) * config.brailleLineSpacingMm -
    brailleCellHeight -
    dotRadius;

  const yAxisLabelOriginYMm =
    titleBottomEdgeMm - config.minBrailleClearanceMm - dotRadius;
  const topBrailleBottomEdgeMm = hasYAxisLabel
    ? yAxisLabelOriginYMm - brailleCellHeight - dotRadius
    : titleBottomEdgeMm;

  const maxYMm =
    topBrailleBottomEdgeMm -
    config.minBrailleClearanceMm -
    Math.max(config.axisWidthMm / 2, config.brailleDotSpacingMm + dotRadius);

  const xAxisLabelOriginYMm =
    originYMm -
    halfTick -
    config.minBrailleClearanceMm -
    fullBrailleHeight -
    config.minBrailleClearanceMm -
    dotRadius -
    extraCategoryLines;

  return {
    originXMm,
    originYMm,
    maxXMm,
    maxYMm,
    widthMm: Math.max(10, maxXMm - originXMm),
    heightMm: Math.max(10, maxYMm - originYMm),
    titleOriginMm: {
      xMm: config.marginMm + dotRadius,
      yMm: titleOriginYMm,
    },
    xAxisLabelOriginMm: {
      xMm: originXMm,
      yMm: xAxisLabelOriginYMm,
    },
    yAxisLabelOriginMm: {
      xMm: config.marginMm + dotRadius,
      yMm: yAxisLabelOriginYMm,
    },
  };
}

/**
 * Creates a closed BoxGeometry mesh whose bottom embeds `embedMm` into the
 * plate top surface (`z = plateThicknessMm - embedMm`) and rises `heightMm`
 * above it.
 */
export function createRaisedBoxMesh(
  name: string,
  xMinMm: number,
  yMinMm: number,
  widthMm: number,
  depthMm: number,
  heightMm: number,
  config: PlateConfig,
  material: THREE.Material,
): THREE.Mesh {
  const totalHeight = config.embedMm + heightMm;
  const geometry = new THREE.BoxGeometry(widthMm, depthMm, totalHeight);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(
    xMinMm + widthMm / 2,
    yMinMm + depthMm / 2,
    config.plateThicknessMm - config.embedMm + totalHeight / 2,
  );
  return mesh;
}

/**
 * Builds the solid tactile baseplate (with a 45-degree top-right corner
 * orientation notch per BANA §2.23), raised X/Y axes, and axis tick marks.
 * Origin is at the plate's bottom-left-bottom corner (0, 0, 0).
 */
export function buildPlate(
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
  options?: PlateLayoutOptions,
): PlateBuildResult {
  const group = new THREE.Group();
  group.name = "tactile-plate";

  const plateMaterial = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.7,
    metalness: 0.05,
  });
  const axisMaterial = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.1,
  });

  // Baseplate outline with 45-degree top-right orientation chamfer (no CSG).
  const w = config.plateWidthMm;
  const d = config.plateDepthMm;
  const notch = Math.min(config.cornerNotchMm, w * 0.25, d * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, d - notch);
  shape.lineTo(w - notch, d);
  shape.lineTo(0, d);
  shape.closePath();

  const baseGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: config.plateThicknessMm,
    bevelEnabled: false,
    curveSegments: 1,
  });
  const baseMesh = new THREE.Mesh(baseGeometry, plateMaterial);
  baseMesh.name = "baseplate";
  group.add(baseMesh);

  const plotBounds = getPlotBounds(config, {
    titleLineCount: options?.titleLineCount ?? 1,
    hasXAxisLabel: options?.hasXAxisLabel,
    hasYAxisLabel: options?.hasYAxisLabel,
    yTickLabelMaxWidthMm: options?.yTickLabelMaxWidthMm,
    categoryLabelLineCount: options?.categoryLabelLineCount,
  });
  const halfAxis = config.axisWidthMm / 2;
  const structuralElements: StructuralElementBounds[] = [];

  const addStructuralBox = (
    id: string,
    kind: "axis" | "tick",
    xMin: number,
    yMin: number,
    width: number,
    depth: number,
  ) => {
    group.add(
      createRaisedBoxMesh(id, xMin, yMin, width, depth, config.axisHeightMm, config, axisMaterial),
    );
    const bounds = { minX: xMin, minY: yMin, maxX: xMin + width, maxY: yMin + depth };
    structuralElements.push({
      id,
      kind,
      boundsMm: bounds,
      shape: { type: "rect", ...bounds },
    });
  };

  // X-axis (horizontal) and Y-axis (vertical) joined cleanly at origin.
  addStructuralBox(
    "axis-x",
    "axis",
    plotBounds.originXMm - halfAxis,
    plotBounds.originYMm - halfAxis,
    plotBounds.widthMm + halfAxis,
    config.axisWidthMm,
  );
  addStructuralBox(
    "axis-y",
    "axis",
    plotBounds.originXMm - halfAxis,
    plotBounds.originYMm - halfAxis,
    config.axisWidthMm,
    plotBounds.heightMm + halfAxis,
  );

  const halfTick = config.tickLengthMm / 2;
  const xTicks = options?.xMm ?? [];
  xTicks.forEach((xMm, index) => {
    addStructuralBox(
      `tick-x-${index}`,
      "tick",
      xMm - halfAxis,
      plotBounds.originYMm - halfTick,
      config.axisWidthMm,
      config.tickLengthMm,
    );
  });

  const defaultYTicks = [0.25, 0.5, 0.75, 1.0].map(
    (frac) => plotBounds.originYMm + frac * plotBounds.heightMm,
  );
  const yTicks = options?.yMm ?? defaultYTicks;
  yTicks.forEach((yMm, index) => {
    addStructuralBox(
      `tick-y-${index}`,
      "tick",
      plotBounds.originXMm - halfTick,
      yMm - halfAxis,
      config.tickLengthMm,
      config.axisWidthMm,
    );
  });

  return { group, plotBounds, structuralElements };
}
