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
}

export interface PlateBuildResult {
  group: THREE.Group;
  plotBounds: PlotBoundsMm;
}

/**
 * Computes the usable 2D chart plotting region inside the tactile plate,
 * reserving bottom/left space for tick marks + Braille labels and top space
 * for the Braille title + top-right orientation chamfer.
 */
export function getPlotBounds(
  config: PlateConfig = DEFAULT_PLATE_CONFIG,
  titleLineCount = 1,
): PlotBoundsMm {
  const halfTick = config.tickLengthMm / 2;
  const dotRadius = config.brailleDotBaseDiameterMm / 2;
  const brailleCellHeight = config.brailleDotSpacingMm * 2;
  const labelBand = halfTick + config.minBrailleClearanceMm + brailleCellHeight + 2 * dotRadius;
  const effectiveTitleLines = Math.max(1, titleLineCount);

  const originXMm = config.marginMm + halfTick + config.minBrailleClearanceMm + 8;
  const originYMm = config.marginMm + labelBand + 2;
  const maxXMm = config.plateWidthMm - config.marginMm - config.cornerNotchMm;
  const titleOriginYMm = config.plateDepthMm - config.marginMm - dotRadius;
  const titleBottomEdgeMm =
    titleOriginYMm -
    (effectiveTitleLines - 1) * config.brailleLineSpacingMm -
    brailleCellHeight -
    dotRadius;
  const maxYMm = titleBottomEdgeMm - config.minBrailleClearanceMm - config.axisWidthMm / 2;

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
  tickPositions?: { xMm?: number[]; yMm?: number[]; titleLineCount?: number },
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

  const plotBounds = getPlotBounds(config, tickPositions?.titleLineCount ?? 1);
  const halfAxis = config.axisWidthMm / 2;

  // X-axis (horizontal) and Y-axis (vertical) joined cleanly at origin.
  group.add(
    createRaisedBoxMesh(
      "axis-x",
      plotBounds.originXMm - halfAxis,
      plotBounds.originYMm - halfAxis,
      plotBounds.widthMm + halfAxis,
      config.axisWidthMm,
      config.axisHeightMm,
      config,
      axisMaterial,
    ),
  );

  group.add(
    createRaisedBoxMesh(
      "axis-y",
      plotBounds.originXMm - halfAxis,
      plotBounds.originYMm - halfAxis,
      config.axisWidthMm,
      plotBounds.heightMm + halfAxis,
      config.axisHeightMm,
      config,
      axisMaterial,
    ),
  );

  const halfTick = config.tickLengthMm / 2;
  const xTicks = tickPositions?.xMm ?? [];
  xTicks.forEach((xMm, index) => {
    group.add(
      createRaisedBoxMesh(
        `tick-x-${index}`,
        xMm - halfAxis,
        plotBounds.originYMm - halfTick,
        config.axisWidthMm,
        config.tickLengthMm,
        config.axisHeightMm,
        config,
        axisMaterial,
      ),
    );
  });

  const defaultYTicks = [0.25, 0.5, 0.75, 1.0].map(
    (frac) => plotBounds.originYMm + frac * plotBounds.heightMm,
  );
  const yTicks = tickPositions?.yMm ?? defaultYTicks;
  yTicks.forEach((yMm, index) => {
    group.add(
      createRaisedBoxMesh(
        `tick-y-${index}`,
        plotBounds.originXMm - halfTick,
        yMm - halfAxis,
        config.tickLengthMm,
        config.axisWidthMm,
        config.axisHeightMm,
        config,
        axisMaterial,
      ),
    );
  });

  return { group, plotBounds };
}
