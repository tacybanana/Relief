import type { ChartSemanticData } from "@/types/tactile";

export interface SampleFixture {
  id: "clean-bar" | "dense-line" | "quadratic-stem" | "unsupported-cell";
  shortcut: "1" | "2" | "3" | "4";
  label: string;
  data: ChartSemanticData;
}

export const WORKSPACE_SAMPLES: SampleFixture[] = [
  {
    id: "clean-bar",
    shortcut: "1",
    label: "Clean Bar",
    data: {
      chartType: "bar",
      title: "Metal Density",
      xAxisLabel: "Metal",
      yAxisLabel: "g/cm3",
      dataPoints: [
        { label: "Al", x: 1, y: 2.7 },
        { label: "Fe", x: 2, y: 7.9 },
        { label: "Cu", x: 3, y: 9.0 },
        { label: "Ag", x: 4, y: 10.5 },
      ],
      confidence: 1,
      audioScript:
        "Bar chart of metal densities in grams per cubic centimeter: Aluminum 2.7, Iron 7.9, Copper 9.0, and Silver 10.5.",
    },
  },
  {
    id: "dense-line",
    shortcut: "2",
    label: "Dense Collision Line",
    data: {
      chartType: "line",
      title: "Sensor Wave",
      xAxisLabel: "Time",
      yAxisLabel: "V",
      dataPoints: Array.from({ length: 80 }, (_, i) => ({
        x: i,
        y: Math.round((Math.sin(i / 10) * 8 + (i % 2 === 0 ? 0.15 : -0.15)) * 100) / 100,
      })),
      confidence: 0.96,
      audioScript:
        "High-frequency sensor waveform with 80 sampled points oscillating between minus 8 and plus 8 volts.",
    },
  },
  {
    id: "quadratic-stem",
    shortcut: "3",
    label: "Quadratic STEM",
    data: {
      chartType: "scatter",
      title: "Quadratic STEM",
      xAxisLabel: "x",
      yAxisLabel: "y",
      dataPoints: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 4 },
        { x: 3, y: 9 },
        { x: 4, y: 16 },
        { x: 5, y: 25 },
      ],
      confidence: 1,
      audioScript:
        "Scatter plot of the quadratic function y equals x squared for integer inputs from 0 to 5.",
    },
  },
  {
    id: "unsupported-cell",
    shortcut: "4",
    label: "Unsupported Cell Diagram",
    data: {
      chartType: "unsupported",
      title: "Eukaryotic Cell",
      xAxisLabel: "",
      yAxisLabel: "",
      dataPoints: [],
      confidence: 0.95,
      audioScript:
        "Biological cell anatomy diagram is not supported for automated quantitative chart compilation.",
      unsupportedReason:
        "Biological cell anatomy diagram is not a quantitative bar, line, or scatter chart.",
    },
  },
];
