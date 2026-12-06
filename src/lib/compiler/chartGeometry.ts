import * as THREE from "three";
import type { ChartSemanticData, PlateConfig } from "../../types/tactile";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { layoutBraille } from "../braille/brailleLayout.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { textToBraille } from "../braille/uebMap.ts";
// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { buildPlate, createRaisedBoxMesh } from "./plateBuilder.ts";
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

function addBrailleText(
  parent: THREE.Group,
  idPrefix: string,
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
    kind: idPrefix === "braille-title" ? "braille-title" : "braille-label",
    boundsMm: { minX, minY, maxX, maxY },
  };
}

/**
 * Deterministically compiles `ChartSemanticData` (Phase 1: `'bar'` charts)
 * into a 3D Three.js `Group` in millimetres and a 2D element bounding list.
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

  // Compute bar horizontal layout before building plate so X ticks align with bar centers.
  const preliminaryPlate = buildPlate(config);
  const plotBounds = preliminaryPlate.plotBounds;

  const startX = plotBounds.originXMm + config.axisWidthMm / 2 + config.minTactileGapMm;
  const availW = Math.max(10, plotBounds.maxXMm - startX);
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
  }

  const barCentersX: number[] = [];
  for (let i = 0; i < n; i++) {
    barCentersX.push(startX + i * (barWidthMm + gapMm) + barWidthMm / 2);
  }

  const { group } = buildPlate(config, { xMm: barCentersX });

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

  const maxY = Math.max(...points.map((p) => p.y), 1);

  points.forEach((point, index) => {
    const xMin = startX + index * (barWidthMm + gapMm);
    const yMin = plotBounds.originYMm + config.axisWidthMm / 2;
    const barHeightMm = Math.max(
      1,
      (Math.max(0, point.y) / maxY) * (plotBounds.heightMm - config.axisWidthMm / 2),
    );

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

    const labelText = point.label ?? String(point.x);
    const { cells } = textToBraille(labelText);
    const cellSpanMm =
      cells.length > 0
        ? (cells.length - 1) * config.brailleCellSpacingMm + config.brailleDotSpacingMm
        : 0;
    const labelX = Math.max(
      config.marginMm,
      Math.min(
        config.plateWidthMm - config.marginMm - cellSpanMm,
        barCentersX[index] - cellSpanMm / 2,
      ),
    );
    const labelY =
      plotBounds.originYMm - config.tickLengthMm / 2 - config.minBrailleClearanceMm;

    const labelBounds = addBrailleText(
      group,
      `braille-label-${index}`,
      labelText,
      { xMm: labelX, yMm: labelY },
      config,
      dotGeometry,
      brailleMaterial,
    );
    if (labelBounds) {
      elements.push(labelBounds);
    }
  });

  if (data.title.trim().length > 0) {
    const titleBounds = addBrailleText(
      group,
      "braille-title",
      data.title,
      plotBounds.titleOriginMm,
      config,
      dotGeometry,
      brailleMaterial,
    );
    if (titleBounds) {
      elements.push(titleBounds);
    }
  }

  return {
    group,
    elements,
    compileTimeMs: performance.now() - startMs,
  };
}
