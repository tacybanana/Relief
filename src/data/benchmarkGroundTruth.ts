// @ts-expect-error TS5097: Node --experimental-strip-types requires .ts extension
import { chartSemanticDataSchema } from "../types/tactile.ts";

/** A `ChartSemanticData` value as defined by `chartSemanticDataSchema`. */
export type BenchmarkChartData = ReturnType<typeof chartSemanticDataSchema.parse>;

export interface BenchmarkGroundTruth {
  /** PNG filename inside `public/samples/`. */
  file: string;
  /** One-line description of the benchmark case. */
  description: string;
  /** Exact expected Vision extraction result for the image. */
  groundTruth: BenchmarkChartData;
}

const MONTH_VALUES = [4, 6, 9, 14, 18, 22, 25, 24, 20, 15, 9, 5];

const DENSE_LINE_POINTS = Array.from({ length: 80 }, (_, i) => ({
  x: i,
  y: Math.sin(i / 10) * 8 + (i % 2 === 0 ? 0.15 : -0.15),
}));

const CLEAN_BAR_CATEGORIES = ["A", "B", "C", "D", "E"];
const CLEAN_BAR_VALUES = [120, 180, 150, 210, 170];

const LONG_BAR_CATEGORIES = [
  "Northern Region",
  "Southern Region",
  "Eastern Region",
  "Western Region",
  "Central Region",
  "Coastal Region",
  "Mountain Region",
  "Desert Region",
];
const LONG_BAR_VALUES = [42, 58, 51, 47, 66, 39, 44, 61];

const SCATTER_CLUSTER_POINTS = [
  { x: 1.0, y: 2.0 },
  { x: 1.1, y: 2.1 },
  { x: 1.2, y: 2.0 },
  { x: 4.0, y: 5.0 },
  { x: 4.2, y: 5.1 },
  { x: 7.0, y: 3.2 },
  { x: 8.0, y: 8.0 },
  { x: 9.0, y: 2.5 },
];

const STRESS_BAR_POINTS = Array.from({ length: 30 }, (_, i) => ({
  label: String(i + 1),
  x: i + 1,
  y: 5 + ((i * 7) % 20),
}));

/**
 * Ground truth for the 8 generated benchmarks in `public/samples/`.
 * Regenerate the images with `scripts/samples/generate_samples.py`; the data
 * here is the reference for later Vision extraction accuracy measurement.
 */
export const BENCHMARK_GROUND_TRUTH: BenchmarkGroundTruth[] = [
  {
    file: "clean-bar-5.png",
    description: "Clean 5-category bar chart.",
    groundTruth: {
      chartType: "bar",
      title: "Annual Rainfall by Category",
      xAxisLabel: "Category",
      yAxisLabel: "Rainfall (mm)",
      dataPoints: CLEAN_BAR_CATEGORIES.map((label, i) => ({
        label,
        x: i + 1,
        y: CLEAN_BAR_VALUES[i],
      })),
      confidence: 1,
      audioScript:
        "Bar chart of annual rainfall by category: A 120, B 180, C 150, D 210, and E 170 millimeters.",
    },
  },
  {
    file: "bar-8-long-labels.png",
    description: "8-category bar chart with long category labels.",
    groundTruth: {
      chartType: "bar",
      title: "Regional Sales by Area",
      xAxisLabel: "Region",
      yAxisLabel: "Sales (units)",
      dataPoints: LONG_BAR_CATEGORIES.map((label, i) => ({
        label,
        x: i + 1,
        y: LONG_BAR_VALUES[i],
      })),
      confidence: 0.97,
      audioScript:
        "Bar chart of regional sales across eight regions, ranging from 39 to 66 units.",
    },
  },
  {
    file: "line-time-series.png",
    description: "Clean 12-month line time series.",
    groundTruth: {
      chartType: "line",
      title: "Monthly Average Temperature",
      xAxisLabel: "Month",
      yAxisLabel: "Temperature (C)",
      dataPoints: MONTH_VALUES.map((y, i) => ({ x: i + 1, y })),
      confidence: 1,
      audioScript:
        "Line chart of monthly average temperature from January to December, peaking at 25 degrees in July.",
    },
  },
  {
    file: "dense-collision-line.png",
    description:
      "Dense 80-point oscillating line that fails tactile clarity and needs Auto-Space.",
    groundTruth: {
      chartType: "line",
      title: "Dense Sensor Signal",
      xAxisLabel: "Sample",
      yAxisLabel: "Voltage (V)",
      dataPoints: DENSE_LINE_POINTS,
      confidence: 0.96,
      audioScript:
        "Dense line chart of an 80-sample oscillating sensor voltage between minus 8 and plus 8 volts.",
    },
  },
  {
    file: "quadratic.png",
    description: "Scatter plot of the quadratic STEM function y = x^2.",
    groundTruth: {
      chartType: "scatter",
      title: "Quadratic y = x squared",
      xAxisLabel: "x",
      yAxisLabel: "y",
      dataPoints: Array.from({ length: 11 }, (_, x) => ({ x, y: x * x })),
      confidence: 1,
      audioScript:
        "Scatter plot of the quadratic function y equals x squared for integer inputs from 0 to 10.",
    },
  },
  {
    file: "scatter-cluster.png",
    description: "Scatter plot containing a tight cluster plus scattered outliers.",
    groundTruth: {
      chartType: "scatter",
      title: "Scatter With Cluster",
      xAxisLabel: "x",
      yAxisLabel: "y",
      dataPoints: SCATTER_CLUSTER_POINTS,
      confidence: 0.98,
      audioScript:
        "Scatter plot with a tight three-point cluster near one comma two and several separated outliers.",
    },
  },
  {
    file: "stress-30-bar.png",
    description: "Stress case: 30 narrow bars that require plate widening.",
    groundTruth: {
      chartType: "bar",
      title: "Thirty Series Stress Test",
      xAxisLabel: "Series",
      yAxisLabel: "Value",
      dataPoints: STRESS_BAR_POINTS,
      confidence: 0.95,
      audioScript:
        "Stress-test bar chart with thirty narrow bars whose values cycle between 5 and 24.",
    },
  },
  {
    file: "cell-diagram.png",
    description:
      "Non-chart biology cell diagram, used for the honest unsupported verdict.",
    groundTruth: {
      chartType: "unsupported",
      title: "Eukaryotic Cell",
      xAxisLabel: "",
      yAxisLabel: "",
      dataPoints: [],
      confidence: 0.95,
      audioScript:
        "Biological cell anatomy diagram is not a quantitative chart and cannot be compiled to a tactile plate.",
      unsupportedReason:
        "Biological cell anatomy diagram is not a quantitative bar, line, or scatter chart.",
    },
  },
];
