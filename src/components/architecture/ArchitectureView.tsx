"use client";

import { ArrowRight } from "lucide-react";

interface StandardRow {
  param: string;
  defaultMm: string;
  officialStandard: string;
  source: string;
  adaptation: string;
}

const PLATE_STANDARDS: StandardRow[] = [
  {
    param: "plateWidthMm / plateDepthMm",
    defaultMm: "160 × 110",
    officialStandard: "180–220 mm FDM bed envelope (~1.45:1 landscape ratio)",
    source: "Relief plate design",
    adaptation: "Project baseplate default; Auto-Space widens up to 220 × 220 mm.",
  },
  {
    param: "plateThicknessMm",
    defaultMm: "3.5",
    officialStandard: "Rigid FDM substrate",
    source: "Relief plate design",
    adaptation: "3D-print adaptation to resist PLA thermal warping.",
  },
  {
    param: "embedMm",
    defaultMm: "0.1",
    officialStandard: "Slicer overlap embed",
    source: "Relief plate design",
    adaptation: "3D-print adaptation: embeds raised solids into baseplate without CSG.",
  },
  {
    param: "brailleDotBaseDiameterMm",
    defaultMm: "1.5",
    officialStandard: "Paper 1.44 mm; ADA 1.5–1.6 mm",
    source: "ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.2",
    adaptation: "3D-print adaptation: ADA min; prints cleanly on a 0.4 mm FDM nozzle.",
  },
  {
    param: "brailleDotHeightMm",
    defaultMm: "0.6",
    officialStandard: "Paper 0.48 mm; ADA 0.6–0.9 mm",
    source: "ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.1",
    adaptation: "3D-print adaptation: ADA min; avoids layer loss at 0.2 mm layer height.",
  },
  {
    param: "brailleDotSpacingMm",
    defaultMm: "2.5",
    officialStandard: "Paper 2.34 mm; ADA 2.3–2.5 mm; Marburg 2.5 mm",
    source: "ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.3.1",
    adaptation: "ADA max / Marburg: leaves 1.0 mm gap between 1.5 mm dot bases.",
  },
  {
    param: "brailleCellSpacingMm",
    defaultMm: "6.2",
    officialStandard: "Paper 6.2 mm; ADA 6.1–7.6 mm",
    source: "BANA/NLS Spec 800 §3.2.3.2; ADA 2010 Table 703.3.1",
    adaptation: "Exact BANA/NLS nominal (within ADA range).",
  },
  {
    param: "brailleLineSpacingMm",
    defaultMm: "10.0",
    officialStandard: "Paper 10.0 mm; ADA 10.0–10.2 mm; Marburg 10.0 mm",
    source: "BANA/NLS Spec 800 §3.2.4; ADA 2010 Table 703.3.1",
    adaptation: "Exact match across BANA/NLS, ADA min, and Marburg.",
  },
  {
    param: "minTactileGapMm",
    defaultMm: "3.0",
    officialStandard: "3.0 mm min (1/8 in) tactile separation",
    source: "BANA GSTG 2022 §3.4.3.11 & §6.6.2.2",
    adaptation: "Enforced across bars, line segments, and scatter points (no overlap exception).",
  },
  {
    param: "minBrailleClearanceMm",
    defaultMm: "3.0",
    officialStandard: "3.0–6.0 mm (1/8–1/4 in) label clearance",
    source: "BANA GSTG 2022 §3.4.3.12 & §6.6.4.5",
    adaptation: "Enforced between Braille cells and axes, ticks, bars, lines, or points.",
  },
  {
    param: "tactileLineWidthMm / HeightMm",
    defaultMm: "1.2 / 1.2",
    officialStandard: ">= 1.0 mm measurable height; relative width hierarchy",
    source: "BANA GSTG 2022 §6.10.6.2 & §6.6.4.6",
    adaptation: "3D-print adaptation: 3 perimeters on 0.4 mm nozzle; tallest tactile tier.",
  },
  {
    param: "axisWidthMm / axisHeightMm",
    defaultMm: "1.0 / 0.8",
    officialStandard: "Axes thinner/lower than plotted data, above Braille",
    source: "BANA GSTG 2022 §6.6.4.4 & §2.22",
    adaptation: "3D-print adaptation: 0.8 mm sits above 0.6 mm dots and below 1.2 mm data.",
  },
  {
    param: "tickLengthMm",
    defaultMm: "6.0",
    officialStandard: "12.5 mm (1/2 in) on 11.5 × 11 in paper",
    source: "BANA GSTG 2022 §3.4.3.4",
    adaptation: "Compact 3D-plate adaptation (3 mm each side of axis).",
  },
  {
    param: "dataReliefHeightMm",
    defaultMm: "1.2",
    officialStandard: ">= 1.0 mm measurable min; higher than Braille",
    source: "BANA GSTG 2022 §6.10.6.2 & §11.4",
    adaptation: "3D-print adaptation: crisp 6 layers at 0.2 mm layer height.",
  },
  {
    param: "pointDiameterMm",
    defaultMm: "3.5",
    officialStandard: ">= 3.0 mm (1/8 in) Cartesian plotted point min",
    source: "BANA GSTG 2022 §6.6.2.2",
    adaptation: "3D-print adaptation: exceeds 3.0 mm min for single-shape scatter points.",
  },
  {
    param: "minBarWidthMm",
    defaultMm: "10.0",
    officialStandard: "10–25 mm (3/8–1 in) bar width",
    source: "BANA GSTG 2022 §6.6.6.7",
    adaptation: "Exact BANA minimum; Auto-Space widens plate first before failing.",
  },
  {
    param: "cornerNotchMm / marginMm",
    defaultMm: "8.0 / 8.0",
    officialStandard: "Top-right orientation cut-off + outer finger margin",
    source: "BANA GSTG 2022 §2.23; Relief plate design",
    adaptation: "3D-print adaptation: 45-deg top-right chamfer for tactile orientation.",
  },
];

const LIMITATIONS = [
  "UEB Grade 1 Braille only: Grade 2 contractions are not implemented.",
  "Supported charts only: quantitative bar, line, and scatter charts are compiled; other diagrams return chartType: 'unsupported'.",
  "No in-app FDM slicer check: inspect the exported binary .STL in PrusaSlicer, Bambu Studio, or Cura before printing.",
  "Auto-Space data simplification is disclosed: when widening cannot clear collisions, RDP line simplification or scatter cluster merging reduces point density and records dataChanged=true.",
  "Default print bed envelope is 220 × 220 mm: plates exceeding this emit a bedWarning.",
  "Vision extraction accuracy is not yet measured in the automated benchmark while GEMINI_API_KEY is unset.",
  "No CSG Boolean union: solids are merged closed sub-meshes with a 0.1 mm baseplate embed and checked for zero NaN vertices and valid outward normals, not full manifold CSG proofs.",
];

export function ArchitectureView() {
  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-border pb-3">
        <h1 className="text-base font-semibold tracking-tight text-slate-950">
          Architecture &amp; BANA Standards
        </h1>
        <p className="text-xs text-slate-800">
          Strict separation between Vision LLM semantic extraction and the deterministic millimeter
          compiler, validator, and STL exporter.
        </p>
      </div>

      {/* Pipeline Boundary Diagram */}
      <section aria-labelledby="pipeline-heading" className="flex flex-col gap-3">
        <h2
          id="pipeline-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-900"
        >
          1. AI vs. Deterministic Engine Boundary
        </h2>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_2fr]">
          <div className="flex flex-col gap-2 border border-border bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase text-slate-950">
                AI Boundary (Optional)
              </span>
              <span className="border border-border bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-800">
                /api/extract-chart
              </span>
            </div>
            <p className="text-xs text-slate-800">
              Gemini Vision extracts semantic data only from an uploaded chart image, validated by
              Zod (<code className="font-mono">ChartSemanticData</code>). Returns{" "}
              <code className="font-mono">chartType: &apos;unsupported&apos;</code> if not bar,
              line, or scatter.
            </p>
            <div className="mt-auto border-t border-border pt-2 font-mono text-[11px] text-[#991B1B]">
              Never computes geometry, Braille dots, mm dimensions, or PASS/FAIL verdicts.
            </div>
          </div>

          <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
            <ArrowRight className="h-5 w-5 text-slate-700" />
          </div>

          <div className="flex flex-col gap-2 border border-slate-950 bg-card p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold uppercase text-slate-950">
                Deterministic TypeScript Engine (All units in mm)
              </span>
              <span className="border border-[#065F46] bg-[#10B981] px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                100% Pure TS
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <div className="border border-border bg-slate-50 p-2">
                <div className="font-mono text-[11px] font-semibold text-slate-950">
                  1. UEB Braille
                </div>
                <div className="mt-1 text-[11px] text-slate-800">
                  Grade 1 dot cells (<code className="font-mono">2.5 mm</code> pitch,{" "}
                  <code className="font-mono">6.2 mm</code> cell spacing).
                </div>
              </div>
              <div className="border border-border bg-slate-50 p-2">
                <div className="font-mono text-[11px] font-semibold text-slate-950">
                  2. 3D Compiler
                </div>
                <div className="mt-1 text-[11px] text-slate-800">
                  Closed sub-meshes: chamfered baseplate, axes, data, domed dots.
                </div>
              </div>
              <div className="border border-border bg-slate-50 p-2">
                <div className="font-mono text-[11px] font-semibold text-slate-950">
                  3. Validators
                </div>
                <div className="mt-1 text-[11px] text-slate-800">
                  BANA <code className="font-mono">3.0 mm</code> clarity clearance + NaN/normal
                  mesh check.
                </div>
              </div>
              <div className="border border-border bg-slate-50 p-2">
                <div className="font-mono text-[11px] font-semibold text-slate-950">
                  4. Auto-Space &amp; STL
                </div>
                <div className="mt-1 text-[11px] text-slate-800">
                  Widens plate / RDP / cluster merge, then exports binary{" "}
                  <code className="font-mono">.STL</code>.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Standards Table */}
      <section aria-labelledby="standards-heading" className="flex flex-col gap-3">
        <h2
          id="standards-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-900"
        >
          2. Physical Standards &amp; 3D-Printing Adaptations (
          <code className="font-mono">DEFAULT_PLATE_CONFIG</code>)
        </h2>

        <div className="overflow-x-auto border border-border bg-card">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-slate-50 font-mono text-[11px] uppercase tracking-wider text-slate-900">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Parameter
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Default (mm)
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Official Standard
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Source
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  3D-Printing Adaptation
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {PLATE_STANDARDS.map((row) => (
                <tr key={row.param} className="align-top hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-950">
                    {row.param}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-xs text-slate-950">
                    {row.defaultMm}
                  </td>
                  <td className="px-3 py-2 text-[11px] text-slate-900">{row.officialStandard}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-800">{row.source}</td>
                  <td className="px-3 py-2 text-[11px] text-slate-800">{row.adaptation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Honest Limitations */}
      <section aria-labelledby="limitations-heading" className="flex flex-col gap-2">
        <h2
          id="limitations-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-900"
        >
          3. Honest Scope &amp; Limitations
        </h2>
        <ul className="list-disc space-y-1.5 border border-border bg-card py-3 pr-4 pl-7 text-xs text-slate-900">
          {LIMITATIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
