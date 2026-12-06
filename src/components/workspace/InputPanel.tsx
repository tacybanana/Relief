"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, FileSpreadsheet, ImageUp, Loader2, Plus, Trash2 } from "lucide-react";
import { WORKSPACE_SAMPLES, type SampleFixture } from "@/data/samples";
import { downscaleImageIfNeeded } from "@/lib/utils/downscaleImage";
import {
  commitNumericInput,
  isInvalidNumericDraft,
  parseLiveNumericInput,
} from "@/lib/utils/parseNumericInput";
import type { ChartSemanticData } from "@/types/tactile";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

interface InputPanelProps {
  chartData: ChartSemanticData;
  dataRevision: number;
  activeSampleId: string | null;
  extractionTimeMs: number | null;
  extractionProvider: "primary" | "fallback" | null;
  onSelectSample: (sample: SampleFixture) => void;
  onChartExtracted: (
    data: ChartSemanticData,
    extractionTimeMs: number,
    provider?: "primary" | "fallback",
  ) => void;
  onChangeChartData: (next: ChartSemanticData) => void;
}

function formatEditableNumber(value: number): string {
  return value.toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: 4,
  });
}

export function InputPanel({
  chartData,
  dataRevision,
  activeSampleId,
  extractionTimeMs,
  extractionProvider,
  onSelectSample,
  onChartExtracted,
  onChangeChartData,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const cellKey = (rowIdx: number, field: "x" | "y") => `${dataRevision}:${rowIdx}:${field}`;

  const handleImageFile = async (file: File) => {
    setUploadError(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setUploadError("Unsupported format. Use PNG, JPG, or WEBP.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError(
        `File is ${file.size.toLocaleString("en-US")} bytes; max allowed is ${MAX_IMAGE_BYTES.toLocaleString("en-US")} bytes (4 MB).`,
      );
      return;
    }

    setUploadedFileName(file.name);
    setIsUploading(true);
    try {
      const uploadFile = await downscaleImageIfNeeded(file, 1600);
      const formData = new FormData();
      formData.append("image", uploadFile);
      const response = await fetch("/api/extract-chart", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as {
        data?: ChartSemanticData;
        extractionTimeMs?: number;
        provider?: "primary" | "fallback";
        error?: string;
      };

      if (!response.ok || !payload.data) {
        setUploadError(payload.error || `Extraction failed (HTTP ${response.status}).`);
        return;
      }

      onChartExtracted(payload.data, payload.extractionTimeMs ?? 0, payload.provider);
    } catch {
      setUploadError("Network error while contacting /api/extract-chart.");
    } finally {
      setIsUploading(false);
    }
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
    event.target.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleImageFile(file);
    }
  };

  const updateLabel = (index: number, rawValue: string) => {
    const nextPoints = chartData.dataPoints.map((pt, idx) =>
      idx === index ? { ...pt, label: rawValue } : pt,
    );
    onChangeChartData({ ...chartData, dataPoints: nextPoints });
  };

  const handleNumericChange = (index: number, field: "x" | "y", rawValue: string) => {
    const key = cellKey(index, field);
    setDrafts((prev) => ({ ...prev, [key]: rawValue }));
    const parsed = parseLiveNumericInput(rawValue);
    if (parsed !== null) {
      const nextPoints = chartData.dataPoints.map((pt, idx) =>
        idx === index ? { ...pt, [field]: parsed } : pt,
      );
      onChangeChartData({ ...chartData, dataPoints: nextPoints });
    }
  };

  const handleNumericBlur = (index: number, field: "x" | "y") => {
    const key = cellKey(index, field);
    const raw = drafts[key];
    if (raw === undefined) return;

    const committed = commitNumericInput(raw);
    if (committed !== null) {
      const nextPoints = chartData.dataPoints.map((pt, idx) =>
        idx === index ? { ...pt, [field]: committed } : pt,
      );
      onChangeChartData({ ...chartData, dataPoints: nextPoints });
    }

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const addRow = () => {
    const lastX =
      chartData.dataPoints.length > 0
        ? chartData.dataPoints[chartData.dataPoints.length - 1].x + 1
        : 1;
    onChangeChartData({
      ...chartData,
      dataPoints: [
        ...chartData.dataPoints,
        {
          ...(chartData.chartType === "bar" ? { label: `P${chartData.dataPoints.length + 1}` } : {}),
          x: lastX,
          y: 5,
        },
      ],
    });
  };

  const removeRow = (index: number) => {
    setDrafts({});
    onChangeChartData({
      ...chartData,
      dataPoints: chartData.dataPoints.filter((_, idx) => idx !== index),
    });
  };

  return (
    <aside
      aria-label="Chart input and data editor"
      className="flex flex-col gap-4 border-b border-border bg-card p-3 lg:h-full lg:overflow-y-auto lg:border-r lg:border-b-0"
    >
      {/* Image Dropzone */}
      <section aria-labelledby="upload-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 id="upload-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-900">
            Chart Screenshot
          </h2>
          {extractionTimeMs !== null && (
            <span className="font-mono text-[11px] text-slate-800">
              {extractionProvider
                ? `Extracted via ${extractionProvider} model in ${extractionTimeMs.toLocaleString("en-US")} ms`
                : `${extractionTimeMs.toLocaleString("en-US")} ms`}
            </span>
          )}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-2 border border-dashed p-3 text-center transition-colors ${
            isDragging
              ? "border-slate-950 bg-slate-100"
              : "border-slate-400 bg-slate-50"
          }`}
        >
          {isUploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-slate-900" aria-hidden="true" />
          ) : (
            <ImageUp className="h-5 w-5 text-slate-800" aria-hidden="true" />
          )}
          <div className="text-xs text-slate-900">
            {isUploading
              ? `Extracting ${uploadedFileName ?? "image"}...`
              : "Drop PNG, JPG, or WEBP (max 4 MB)"}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            tabIndex={-1}
            accept="image/png,image/jpeg,image/webp"
            onChange={onFileChange}
            className="sr-only"
            aria-label="Upload STEM chart screenshot"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="border border-slate-900 bg-white px-3 py-1 text-xs font-medium text-slate-950 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
          >
            Select Image
          </button>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="flex items-start gap-2 border border-[#EF4444] bg-[#FEE2E2] p-2 text-xs text-[#7F1D1D]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{uploadError}</span>
          </div>
        )}
      </section>

      {/* 1-Click Samples */}
      <section aria-labelledby="samples-heading" className="flex flex-col gap-2 border-t border-border pt-3">
        <h2 id="samples-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-900">
          1-Click Samples
        </h2>
        <div className="grid grid-cols-1 gap-1.5">
          {WORKSPACE_SAMPLES.map((sample) => {
            const active = activeSampleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setUploadError(null);
                  setDrafts({});
                  onSelectSample(sample);
                }}
                className={`flex items-center justify-between border px-2.5 py-1.5 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950 ${
                  active
                    ? "border-slate-950 bg-slate-950 text-white"
                    : "border-border bg-white text-slate-900 hover:bg-slate-100"
                }`}
              >
                <span>{sample.label}</span>
                <kbd
                  className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                    active
                      ? "border-slate-500 text-slate-200"
                      : "border-slate-300 bg-slate-50 text-slate-800"
                  }`}
                >
                  {sample.shortcut}
                </kbd>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Data Table Editor */}
      <section aria-labelledby="table-heading" className="flex flex-1 flex-col gap-2 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <h2
            id="table-heading"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Data Table</span>
          </h2>
          <button
            type="button"
            disabled={chartData.chartType === "unsupported"}
            onClick={addRow}
            className="inline-flex items-center gap-1 border border-border bg-white px-2 py-1 text-[11px] font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-950"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add Row</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          <label className="flex flex-col gap-0.5 text-[11px] font-medium text-slate-800">
            <span>Title</span>
            <input
              type="text"
              value={chartData.title}
              onChange={(e) => onChangeChartData({ ...chartData, title: e.target.value })}
              className="border border-border bg-white px-2 py-1 font-mono text-xs text-slate-950 focus-visible:outline-2 focus-visible:outline-slate-950"
            />
          </label>
        </div>

        {chartData.chartType === "unsupported" ? (
          <div className="border border-border bg-slate-50 p-2 text-xs text-slate-800">
            Unsupported chart type ({chartData.unsupportedReason ?? "non-STEM diagram"}).
          </div>
        ) : (
          <div className="max-h-60 overflow-auto border border-border lg:max-h-none">
            <table className="w-full border-collapse font-mono text-xs">
              <thead>
                <tr className="border-b border-border bg-slate-100 text-left text-[11px] text-slate-900">
                  {chartData.chartType === "bar" && <th className="px-1.5 py-1">Label</th>}
                  <th className="px-1.5 py-1">X</th>
                  <th className="px-1.5 py-1">Y</th>
                  <th className="w-7 px-1 py-1">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {chartData.dataPoints.map((pt, idx) => {
                  const xDraft = drafts[cellKey(idx, "x")];
                  const yDraft = drafts[cellKey(idx, "y")];
                  const xVal = xDraft ?? formatEditableNumber(pt.x);
                  const yVal = yDraft ?? formatEditableNumber(pt.y);
                  const xInvalid = xDraft !== undefined && isInvalidNumericDraft(xDraft);
                  const yInvalid = yDraft !== undefined && isInvalidNumericDraft(yDraft);
                  return (
                    <tr key={idx} className="border-b border-border last:border-b-0">
                      {chartData.chartType === "bar" && (
                        <td className="p-1">
                          <input
                            type="text"
                            aria-label={`Row ${idx + 1} label`}
                            value={pt.label ?? ""}
                            onChange={(e) => updateLabel(idx, e.target.value)}
                            className="w-full border border-slate-300 bg-white px-1.5 py-0.5 text-slate-950"
                          />
                        </td>
                      )}
                      <td className="p-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Row ${idx + 1} x`}
                          aria-invalid={xInvalid || undefined}
                          value={xVal}
                          onChange={(e) => handleNumericChange(idx, "x", e.target.value)}
                          onBlur={() => handleNumericBlur(idx, "x")}
                          className={`w-full border bg-white px-1.5 py-0.5 text-slate-950 ${
                            xInvalid ? "border-[#991B1B]" : "border-slate-300"
                          }`}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Row ${idx + 1} y`}
                          aria-invalid={yInvalid || undefined}
                          value={yVal}
                          onChange={(e) => handleNumericChange(idx, "y", e.target.value)}
                          onBlur={() => handleNumericBlur(idx, "y")}
                          className={`w-full border bg-white px-1.5 py-0.5 text-slate-950 ${
                            yInvalid ? "border-[#991B1B]" : "border-slate-300"
                          }`}
                        />
                      </td>
                      <td className="p-1 text-center">
                        <button
                          type="button"
                          aria-label={`Remove row ${idx + 1}`}
                          onClick={() => removeRow(idx)}
                          className="inline-flex h-6 w-6 items-center justify-center text-slate-800 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-slate-950"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {Object.values(drafts).some((d) => isInvalidNumericDraft(d)) && (
          <div role="status" aria-live="polite" className="text-[11px] font-medium text-[#991B1B]">
            Invalid number — use digits with optional &apos;.&apos; or a single &apos;,&apos;
            decimal separator.
          </div>
        )}
      </section>
    </aside>
  );
}
