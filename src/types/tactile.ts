import { z } from "zod";

const chartTypeSchema = z.enum(["bar", "line", "scatter", "unsupported"]);

export type ChartType = z.infer<typeof chartTypeSchema>;

export const chartSemanticDataSchema = z
  .strictObject({
    /** Chart classification. */
    chartType: chartTypeSchema,
    /** Chart title. */
    title: z.string(),
    /** Horizontal axis label. */
    xAxisLabel: z.string(),
    /** Vertical axis label. */
    yAxisLabel: z.string(),
    /** Points in the source chart's axis units. */
    dataPoints: z.array(
      z.strictObject({
        /** Optional point label, used for the category in a bar chart. */
        label: z.string().optional(),
        /** Horizontal value in source x-axis units. */
        x: z.number(),
        /** Vertical value in source y-axis units. */
        y: z.number(),
      }),
    ),
    /** Unitless extraction confidence from 0 to 1. */
    confidence: z.number().min(0).max(1),
    /** Text for spoken narration. */
    audioScript: z.string(),
    /** Explanation required for an unsupported chart. */
    unsupportedReason: z.string().optional(),
  })
  .refine(
    (chart) =>
      chart.chartType !== "unsupported" || Boolean(chart.unsupportedReason?.trim()),
    {
      path: ["unsupportedReason"],
      message: "Unsupported charts require a reason.",
    },
  );

export type ChartSemanticData = z.infer<typeof chartSemanticDataSchema>;

export interface PlateConfig {
  /** Plate width in mm. */
  plateWidthMm: number;
  /** Plate depth in mm. */
  plateDepthMm: number;
  /** Plate thickness in mm. */
  plateThicknessMm: number;
  /** Depth raised elements extend into the plate in mm. */
  embedMm: number;
  /** Braille dot base diameter in mm. */
  brailleDotBaseDiameterMm: number;
  /** Braille dot height in mm. */
  brailleDotHeightMm: number;
  /** Center spacing between adjacent dots within a cell in mm. */
  brailleDotSpacingMm: number;
  /** Spacing between Braille cells in mm. */
  brailleCellSpacingMm: number;
  /** Spacing between Braille lines in mm. */
  brailleLineSpacingMm: number;
  /** Minimum gap between tactile data elements in mm. */
  minTactileGapMm: number;
  /** Minimum clearance between tactile data and Braille in mm. */
  minBrailleClearanceMm: number;
  /** Tactile line width in mm. */
  tactileLineWidthMm: number;
  /** Tactile line height in mm. */
  tactileLineHeightMm: number;
  /** Axis width in mm. */
  axisWidthMm: number;
  /** Axis height in mm. */
  axisHeightMm: number;
  /** Total tick mark length across axis in mm. */
  tickLengthMm: number;
  /** Raised data relief height (bars/curves) above plate top in mm. */
  dataReliefHeightMm: number;
  /** Scatter point symbol diameter in mm. */
  pointDiameterMm: number;
  /** Minimum bar width in mm for bar charts. */
  minBarWidthMm: number;
  /** Top-right corner 45-degree orientation chamfer size in mm. */
  cornerNotchMm: number;
  /** Plate edge margin in mm. */
  marginMm: number;
}

export interface Vec2Mm {
  /** X coordinate in mm. */
  xMm: number;
  /** Y coordinate in mm. */
  yMm: number;
}

export interface CollisionIssue {
  /** Issue identifier. */
  id: string;
  /** Collision or bounds violation category. */
  kind: "data-data" | "data-braille" | "out-of-bounds";
  /** Human-readable issue description. */
  message: string;
  /** Issue location in mm. */
  positionMm: Vec2Mm & {
    /** Z coordinate in mm. */
    zMm: number;
  };
  /** Measured gap in mm. */
  measuredGapMm: number;
  /** Required gap in mm. */
  requiredGapMm: number;
  /** Identifiers of the elements involved. */
  elementIds: [string] | [string, string];
}

export interface ValidationReport {
  /** Overall validation verdict. */
  status: "PASS" | "FAIL";
  /** Tactile clearance and bounds issues. */
  clarityIssues: CollisionIssue[];
  /** Mesh integrity results. */
  mesh: {
    /** Number of triangles. */
    triangleCount: number;
    /** Number of vertices with a NaN coordinate. */
    nanVertexCount: number;
    /** Number of invalid normals. */
    invalidNormalCount: number;
    /** Whether mesh integrity checks passed. */
    ok: boolean;
  };
  /** Compilation time in milliseconds. */
  compileTimeMs: number;
}
