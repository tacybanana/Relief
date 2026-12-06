"use client";

import { useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  MapPin,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from "lucide-react";
import type { AutoSpaceResult } from "@/lib/compiler/autoSpacer";
import type { ChartSemanticData, ValidationReport } from "@/types/tactile";

export type AutoSpaceSummary = Pick<
  AutoSpaceResult,
  "summary" | "dataChanged" | "bedWarning" | "finalPlateMm" | "steps"
>;

interface InspectorPanelProps {
  chartData: ChartSemanticData;
  report: ValidationReport | null;
  unsupportedChars: string[];
  autoSpaceResult: AutoSpaceSummary | null;
  plateResetNotice: string | null;
  audioPlaying: boolean;
  onToggleAudio: () => void;
  onAutoSpace: () => void;
  onDownloadStl: () => void;
  onFocusIssue: (positionMm: { xMm: number; yMm: number; zMm: number }) => void;
}

export function InspectorPanel({
  chartData,
  report,
  unsupportedChars,
  autoSpaceResult,
  plateResetNotice,
  audioPlaying,
  onToggleAudio,
  onAutoSpace,
  onDownloadStl,
  onFocusIssue,
}: InspectorPanelProps) {
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => true,
  );

  const [showAllConflicts, setShowAllConflicts] = useState(false);
  const isUnsupported = chartData.chartType === "unsupported";
  const isPass = !isUnsupported && report?.status === "PASS";
  const issues = report?.clarityIssues ?? [];
  const visibleIssues = showAllConflicts ? issues : issues.slice(0, 10);

  return (
    <aside
      aria-label="Validation inspector and export"
      className="flex h-full flex-col gap-4 overflow-y-auto border-t border-border bg-card p-3 lg:border-t-0 lg:border-l"
    >
      {/* Validator Verdict Badge */}
      <section aria-labelledby="verdict-heading" className="flex flex-col gap-2">
        <h2
          id="verdict-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-900"
        >
          Tactile Clarity Validator
        </h2>

        <div aria-live="polite" className="flex flex-col gap-2">
          {isUnsupported ? (
            <div className="flex items-center justify-between border border-[#EF4444] bg-[#FEE2E2] px-3 py-2 text-[#7F1D1D]">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>UNSUPPORTED</span>
              </span>
              <span className="font-mono text-xs">No STL</span>
            </div>
          ) : isPass ? (
            <div className="flex items-center justify-between border border-[#065F46] bg-[#10B981] px-3 py-2 text-slate-950">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>PASS — Ready to Print</span>
              </span>
              <span className="font-mono text-xs font-semibold">0 issues</span>
            </div>
          ) : (
            <div className="flex items-center justify-between border border-[#EF4444] bg-[#FEE2E2] px-3 py-2 text-[#7F1D1D]">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>FAIL — Tactile Conflict</span>
              </span>
              <span className="font-mono text-xs font-semibold">
                {issues.length.toLocaleString("en-US")} issue{issues.length === 1 ? "" : "s"}
              </span>
            </div>
          )}
        </div>

        {isUnsupported && (
          <div className="border border-[#EF4444] bg-[#FEE2E2] p-2.5 text-xs text-[#7F1D1D]">
            {chartData.unsupportedReason ??
              "This image is not a quantitative bar, line, or scatter chart."}
          </div>
        )}
      </section>

      {/* Auto-Space & Download Actions */}
      <section className="flex flex-col gap-2 border-t border-border pt-3">
        <button
          type="button"
          disabled={isUnsupported || isPass}
          onClick={onAutoSpace}
          className="inline-flex items-center justify-center gap-1.5 border border-slate-950 bg-slate-950 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Auto-Space &amp; Re-Validate</span>
        </button>

        <button
          type="button"
          disabled={!isPass}
          onClick={onDownloadStl}
          className={`inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
            isPass
              ? "border-[#065F46] bg-[#10B981] text-slate-950 hover:bg-[#059669]"
              : "cursor-not-allowed border-border bg-slate-100 text-slate-700 opacity-70"
          }`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Download .STL</span>
        </button>

        {!isPass && (
          <p className="text-[11px] text-slate-800">
            {isUnsupported
              ? "Download disabled: unsupported diagram cannot be compiled to STL."
              : "Download disabled: resolve tactile conflicts or run Auto-Space until PASS."}
          </p>
        )}

        {plateResetNotice && (
          <div
            role="status"
            aria-live="polite"
            className="border border-border bg-slate-50 p-2 font-mono text-[11px] text-slate-900"
          >
            {plateResetNotice}
          </div>
        )}

        {autoSpaceResult && (
          <div
            aria-live="polite"
            className="flex flex-col gap-1 border border-border bg-slate-50 p-2 text-xs text-slate-900"
          >
            <div className="font-semibold">{autoSpaceResult.summary}</div>
            {autoSpaceResult.dataChanged && (
              <div className="text-[11px] text-slate-800">
                Data density adjusted deterministically to satisfy tactile clearance.
              </div>
            )}
            {autoSpaceResult.bedWarning && (
              <div className="flex items-start gap-1.5 text-[11px] font-medium text-[#991B1B]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{autoSpaceResult.bedWarning}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Conflict List */}
      {!isUnsupported && issues.length > 0 && (
        <section aria-labelledby="conflicts-heading" className="flex flex-col gap-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <h2
              id="conflicts-heading"
              className="text-xs font-semibold uppercase tracking-wider text-slate-900"
            >
              Conflicts (mm)
            </h2>
            {issues.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllConflicts((prev) => !prev)}
                className="border border-border bg-white px-2 py-0.5 font-mono text-[11px] text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-slate-950"
              >
                {showAllConflicts ? "Show first 10" : `Show all (${issues.length.toLocaleString("en-US")})`}
              </button>
            )}
          </div>
          <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
            {visibleIssues.map((issue) => (
              <li key={issue.id}>
                <button
                  type="button"
                  onClick={() => onFocusIssue(issue.positionMm)}
                  className="flex w-full flex-col gap-1 border border-border bg-white p-2 text-left hover:border-slate-950 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-950"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold uppercase text-[#991B1B]">
                      {issue.kind}
                    </span>
                    <span className="text-slate-900">
                      {issue.measuredGapMm.toFixed(2)} / {issue.requiredGapMm.toFixed(2)} mm
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-900">{issue.message}</div>
                  <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-800">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    <span>
                      ({issue.positionMm.xMm.toFixed(1)}, {issue.positionMm.yMm.toFixed(1)},{" "}
                      {issue.positionMm.zMm.toFixed(1)}) mm
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Telemetry Metrics */}
      {report && (
        <section aria-labelledby="telemetry-heading" className="flex flex-col gap-1.5 border-t border-border pt-3">
          <h2
            id="telemetry-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-900"
          >
            Telemetry
          </h2>
          <dl className="grid grid-cols-2 gap-x-2 gap-y-1 border border-border bg-slate-50 p-2 font-mono text-[11px] text-slate-900">
            <dt className="text-slate-700">Compile</dt>
            <dd className="text-right font-semibold">{report.compileTimeMs.toFixed(1)} ms</dd>
            <dt className="text-slate-700">Triangles</dt>
            <dd className="text-right font-semibold">
              {report.mesh.triangleCount.toLocaleString("en-US")}
            </dd>
            <dt className="text-slate-700">NaN / Normals</dt>
            <dd className="text-right font-semibold">
              {report.mesh.nanVertexCount} / {report.mesh.invalidNormalCount}
            </dd>
          </dl>
          {unsupportedChars.length > 0 && (
            <div className="border border-border bg-slate-50 p-2 font-mono text-[11px] text-slate-900">
              Unsupported Braille chars: {unsupportedChars.join(" ")}
            </div>
          )}
        </section>
      )}

      {/* Audio Tactile Guide */}
      <section aria-labelledby="audio-heading" className="flex flex-col gap-2 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <h2
            id="audio-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-900"
          >
            Audio Tactile Guide
          </h2>
          <kbd className="border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-800">
            Space
          </kbd>
        </div>

        <button
          type="button"
          disabled={!speechSupported || !chartData.audioScript.trim()}
          onClick={onToggleAudio}
          className="inline-flex items-center justify-center gap-1.5 border border-slate-900 bg-white px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-slate-950"
        >
          {audioPlaying ? (
            <>
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop Audio</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Play Audio</span>
            </>
          )}
        </button>

        {!speechSupported && (
          <p className="text-[11px] text-slate-800">
            Web Speech API is unavailable in this browser; transcript shown below.
          </p>
        )}

        <p className="border border-border bg-slate-50 p-2 text-xs leading-relaxed text-slate-900">
          {chartData.audioScript || "No audio narration script provided."}
        </p>
      </section>
    </aside>
  );
}
