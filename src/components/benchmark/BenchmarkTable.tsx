"use client";

import { ArrowUpRight } from "lucide-react";
import { BENCHMARK_CASES, type BenchmarkCase } from "@/data/benchmarkCases";

const BENCHMARK_GENERATED_AT = "2026-12-06T20:54:08.496Z";
const BENCHMARK_NODE_VERSION = "v22.20.0";

interface BenchmarkTableProps {
  onLoadInWorkspace: (file: string) => void;
}

function StatusBadge({ status }: { status: BenchmarkCase["status"] }) {
  if (status === "PASS") {
    return (
      <span className="inline-block border border-[#065F46] bg-[#10B981] px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-slate-950">
        PASS
      </span>
    );
  }
  return (
    <span className="inline-block border border-[#EF4444] bg-[#FEE2E2] px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#7F1D1D]">
      {status === "unsupported" ? "UNSUPPORTED" : "FAIL"}
    </span>
  );
}

export function BenchmarkTable({ onLoadInWorkspace }: BenchmarkTableProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-slate-950">
            Benchmark Suite ({BENCHMARK_CASES.length} Cases)
          </h1>
          <p className="text-xs text-slate-800">
            Deterministic compiler, BANA clarity validator, and Auto-Space outputs across 8 STEM
            fixtures.
          </p>
        </div>
        <div className="border border-border bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-900">
          Generated {BENCHMARK_GENERATED_AT} · Node {BENCHMARK_NODE_VERSION}
        </div>
      </div>

      <div className="overflow-x-auto border border-border bg-card">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-slate-50 font-mono text-[11px] uppercase tracking-wider text-slate-900">
              <th scope="col" className="px-2.5 py-2 font-semibold">
                Case
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Type
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Default
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Issues
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Auto-Space Result
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Compile / Validate
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Triangles
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                STL Bytes
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Vision Extraction
              </th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {BENCHMARK_CASES.map((item) => {
              const isUnsupported = item.status === "unsupported";
              const vision = item.visionExtraction;
              const mae =
                vision.accuracy?.meanAbsoluteYErrorNormalized !== null &&
                vision.accuracy?.meanAbsoluteYErrorNormalized !== undefined
                  ? vision.accuracy.meanAbsoluteYErrorNormalized.toFixed(4)
                  : "—";

              return (
                <tr key={item.file} className="align-top hover:bg-slate-50">
                  <td className="px-2.5 py-2">
                    <div className="flex items-start gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/samples/${item.file}`}
                        alt={item.description}
                        width={56}
                        height={42}
                        className="h-10 w-14 shrink-0 border border-border bg-white object-cover"
                      />
                      <div className="min-w-[130px]">
                        <div className="font-mono text-[11px] font-semibold text-slate-950">
                          {item.file}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-slate-800">
                          {item.description}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-2 py-2 font-mono text-[11px] uppercase text-slate-900">
                    {item.chartType}
                  </td>

                  <td className="px-2 py-2">
                    <StatusBadge status={item.status} />
                  </td>

                  <td className="px-2 py-2 text-right font-mono text-xs text-slate-900">
                    {isUnsupported ? "—" : item.issueCount.toLocaleString("en-US")}
                  </td>

                  <td className="max-w-[210px] px-2 py-2">
                    {isUnsupported ? (
                      <span className="text-[11px] text-[#991B1B]">{item.reason}</span>
                    ) : item.autoSpace === null ? (
                      <span className="font-mono text-[11px] text-slate-800">
                        Not needed (PASS)
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={item.autoSpace.finalStatus} />
                          <span className="font-mono text-[11px] text-slate-900">
                            {item.autoSpace.steps} step{item.autoSpace.steps === 1 ? "" : "s"} ·{" "}
                            {item.autoSpace.finalPlateMm.widthMm}×
                            {item.autoSpace.finalPlateMm.depthMm} mm
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-800">
                          {item.autoSpace.summary}
                        </div>
                        <div className="font-mono text-[10px] text-slate-800">
                          dataChanged: {item.autoSpace.dataChanged ? "true" : "false"} ·
                          issuesAfter: {item.autoSpace.issuesAfter.toLocaleString("en-US")}
                        </div>
                      </div>
                    )}
                  </td>

                  <td className="px-2 py-2 text-right font-mono text-[11px] text-slate-900">
                    {isUnsupported
                      ? "—"
                      : `${item.compileTimeMs.toLocaleString("en-US")} / ${item.validateTimeMs.toLocaleString("en-US")} ms`}
                  </td>

                  <td className="px-2 py-2 text-right font-mono text-[11px] text-slate-900">
                    {isUnsupported ? "—" : item.triangles.toLocaleString("en-US")}
                  </td>

                  <td className="px-2 py-2 text-right font-mono text-[11px] text-slate-900">
                    {isUnsupported ? "—" : `${item.stlBytes.toLocaleString("en-US")} B`}
                  </td>

                  <td className="max-w-[175px] px-2 py-2 font-mono text-[11px] text-slate-800">
                    {vision.status === "not-run" ? (
                      <span>
                        not run: {vision.reason ?? "GEMINI_API_KEY not configured"}
                      </span>
                    ) : vision.status === "ok" ? (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-slate-950">
                          ok ({vision.provider ?? "primary"} ·{" "}
                          {(vision.extractionTimeMs ?? 0).toLocaleString("en-US")} ms)
                        </span>
                        {vision.accuracy && (
                          <span className="text-[10px] text-slate-700">
                            type:{vision.accuracy.chartTypeMatch ? "✓" : "✗"} · pts:
                            {vision.accuracy.pointCountMatch ? "✓" : "✗"} · MAE:{mae}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#991B1B]">
                        error: {vision.reason ?? "unknown"}
                      </span>
                    )}
                  </td>

                  <td className="px-2.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onLoadInWorkspace(item.file)}
                      className="inline-flex items-center gap-1 whitespace-nowrap border border-slate-950 bg-white px-2 py-1 text-[11px] font-medium text-slate-950 hover:bg-slate-950 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
                    >
                      <span>Load in Workspace</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
