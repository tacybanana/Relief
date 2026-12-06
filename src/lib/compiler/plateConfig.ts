import type { PlateConfig } from "../../types/tactile";

/**
 * Default physical dimensions (all in mm) for 3D-printed tactile plates.
 *
 * Grounded in:
 * - BANA "Guidelines and Standards for Tactile Graphics, 2022" (GSTG 2022)
 * - BANA "Size and Spacing of Braille Characters" (NLS Spec 800, Feb 2008)
 * - U.S. Access Board ADA 2010 Standards §703.3.1 (Table 703.3.1)
 * - Relief PRD §2-3 & Phase 0 coordinator decisions (Q2-Q5)
 */
export const DEFAULT_PLATE_CONFIG: PlateConfig = {
  /** PRD §3 baseplate width (fits 180-220 mm FDM beds without warping). */
  plateWidthMm: 160,
  /** PRD §3 baseplate depth (~1.45:1 landscape chart proportion). */
  plateDepthMm: 110,
  /** PRD §3 rigid baseplate thickness to prevent PLA warping. */
  plateThicknessMm: 3.5,
  /** PRD §2 overlap embed of raised parts into baseplate for watertight slicer meshes (no CSG). */
  embedMm: 0.1,
  /** 3D-print adaptation (Q5): ADA §703.3.1 min (vs 1.44 mm paper); crisp on 0.4 mm nozzle. */
  brailleDotBaseDiameterMm: 1.5,
  /** 3D-print adaptation (Q5): ADA §703.3.1 min (vs 0.48 mm paper); clear at 0.2 mm layers. */
  brailleDotHeightMm: 0.6,
  /** Within-cell H/V center-to-center: ADA §703.3.1 max & Marburg (1.0 mm gap between 1.5 mm dots). */
  brailleDotSpacingMm: 2.5,
  /** Adjacent cell center-to-center: BANA/NLS Spec 800 §3.2.3.2 (in ADA 6.1-7.6 mm range). */
  brailleCellSpacingMm: 6.2,
  /** Line-to-line center-to-center: BANA/NLS §3.2.4, ADA §703.3.1 min, and Marburg Medium. */
  brailleLineSpacingMm: 10.0,
  /** BANA GSTG 2022 §3.4.3.11 & §6.6.2.2 minimum 1/8 in (3 mm) tactile separation (Q4: no scatter overlap exception in MVP). */
  minTactileGapMm: 3.0,
  /** BANA GSTG 2022 §3.4.3.12 & §6.6.4.5 minimum 1/8 in (3 mm) clearance from Braille labels. */
  minBrailleClearanceMm: 3.0,
  /** 3D-print adaptation: 3 perimeters on 0.4 mm FDM nozzle (BANA specifies relative hierarchy, not mm width). */
  tactileLineWidthMm: 1.2,
  /** 3D-print adaptation: >1.0 mm measurable line min (GSTG §6.10.6.2) & strongest tactile tier (§6.6.4.6). */
  tactileLineHeightMm: 1.2,
  /** 3D-print adaptation: thinner than plotted lines (1.2 mm) per GSTG §6.6.4.4 axis hierarchy. */
  axisWidthMm: 1.0,
  /** 3D-print adaptation: raised above 0.6 mm Braille dots and below 1.2 mm data relief (§2.22). */
  axisHeightMm: 0.8,
  /** Compact 3D-plate adaptation (Q3): 6.0 mm total (3 mm each side of axis vs 12.5 mm on 11.5x11 in paper, §3.4.3.4). */
  tickLengthMm: 6.0,
  /** 3D-print adaptation: >1.0 mm measurable min (§6.10.6.2) & higher than 0.6 mm Braille dots (§11.4). */
  dataReliefHeightMm: 1.2,
  /** 3D-print adaptation: exceeds BANA §6.6.2.2 3.0 mm Cartesian plotted point min. */
  pointDiameterMm: 3.5,
  /** BANA GSTG 2022 §6.6.6.7 minimum 3/8 in (10 mm) bar width (Q2: autoSpacer widens plate first). */
  minBarWidthMm: 10.0,
  /** 3D-print adaptation of BANA §2.23 top-right corner cut-off orientation cue (45-deg chamfer). */
  cornerNotchMm: 8.0,
  /** Outer plate margin in mm for Braille title, labels, and finger rest. */
  marginMm: 8.0,
};
