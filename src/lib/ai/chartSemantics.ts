import type { ChartSemanticData } from "@/types/tactile";

export function chartSemanticError(chart: ChartSemanticData): string | null {
  if (chart.chartType === "unsupported") {
    return chart.dataPoints.length === 0 ? null : "Unsupported charts must not include data points.";
  }

  return chart.dataPoints.length > 0 ? null : "Supported charts must include at least one data point.";
}
