# Relief

Upload a STEM chart screenshot from a PDF or textbook and get a print-ready 3D Braille `.STL` tactile plate that passes BANA physical clearance checks, paired with a spoken audio guide.

Built for university disability service offices, special-education teachers, and school libraries with FDM 3D printer access who need tactile STEM graphics ready before class.

**Repository:** <https://github.com/tacybanana/Relief>

---

## How It Works

Relief enforces a strict boundary between AI semantic extraction and deterministic 3D CAD compilation:

- **AI Boundary (`src/app/api/extract-chart/route.ts`):** Gemini Vision extracts only semantic chart data (`chartType`, `title`, `xAxisLabel`, `yAxisLabel`, `dataPoints`, `confidence`, `audioScript`, or `unsupportedReason`), validated with Zod (`ChartSemanticData`). AI never computes Braille dots, millimeter coordinates, 3D meshes, or `PASS`/`FAIL` verdicts.
- **Deterministic Engine (100% pure TypeScript in `mm`):**
  1. **UEB Grade 1 Braille (`src/lib/braille/`):** Encodes text into 6-dot UEB cells with physical coordinates.
  2. **3D Tactile Compiler (`src/lib/compiler/`):** Builds closed solid sub-meshes (top-right chamfered baseplate, axes, ticks, bars/lines/scatter points, and domed Braille dots) embedded `0.1 mm` into the baseplate.
  3. **Clarity & Mesh Validators (`src/lib/validator/`):** Checks Euclidean separation (`>= 3.0 mm`) across data elements and Braille labels, plus zero NaN vertices and outward triangle normals.
  4. **Auto-Space (`src/lib/compiler/autoSpacer.ts`):** Deterministically widens the plate up to `220 x 220 mm` and, when needed, simplifies dense lines (RDP) or merges tight scatter clusters while preserving min/max anchors and recording `dataChanged`.
  5. **Binary `.STL` Export & Audio (`src/lib/compiler/stlExporter.ts`):** Exports binary `.STL` only when `status === "PASS"` and plays the audio walkthrough via the browser Web Speech API.

```text
[Screenshot PNG/JPG/WEBP or 1-Click Sample]
                  |
                  v
[/api/extract-chart] -> Gemini Vision (+ optional OpenAI-compatible fallback) -> Zod Schema
                  |
                  v
[UEB Grade 1 Braille (mm)] -> [3D Tactile Compiler (Three.js BufferGeometry)]
                  |
                  v
[Tactile Clarity & Mesh Validator]
       |                       |
   FAIL (red)              PASS (green)
       |                       |
       v                       v
[Auto-Space & Re-Validate]  [Binary .STL Export + Web Speech Audio]
```

---

## Run Locally

**Prerequisites:** Node.js 22+

```bash
npm ci
cp .env.example .env.local
```

Configure `.env.local`:

- `GEMINI_API_KEY`: Primary Google Gemini API key.
- `GEMINI_MODEL`: Recommended `gemini-3.1-flash-lite` (the code defaults to `gemini-3.8-flash` if unset; in live testing `gemini-3.8-flash` exceeded 25 s on `clean-bar-5.png` while `gemini-3.1-flash-lite` completed in ~2.1 s).
- `AI_TEXT_FALLBACK_BASE_URL`, `AI_TEXT_FALLBACK_API_KEY`, `AI_TEXT_FALLBACK_MODEL`: Optional OpenAI-compatible fallback settings from `.env.example` (used only after a recoverable primary failure such as timeout, network error, HTTP 429, or HTTP 5xx, or when `GEMINI_API_KEY` is unset).

Start the workspace (zero-login, opens directly at `/`):

```bash
npm run dev
```

### Verification & Generators

- **Unit tests (125 tests):**
  ```bash
  node --experimental-strip-types --test scripts/*.test.ts
  ```
- **Typecheck, lint, and production build:**
  ```bash
  npx tsc --noEmit
  npm run lint
  npm run build
  ```
- **Regenerate 8-case benchmark (`src/data/benchmarkCases.ts`):**
  ```bash
  node --env-file=.env.local --experimental-strip-types scripts/run-benchmark.ts
  ```
- **Regenerate sample PNGs (`public/samples/*.png`):**
  ```bash
  python scripts/samples/generate_samples.py
  ```
  *(If `matplotlib` is not installed globally, see the header of `scripts/samples/generate_samples.py` for throwaway venv instructions outside the repo.)*

---

## Physical Standards (`DEFAULT_PLATE_CONFIG`)

All dimensions in `src/lib/compiler/plateConfig.ts` are in millimeters (`mm`):

| Parameter | Default (mm) | Official Standard | Source | 3D-Printing Adaptation |
| :--- | :---: | :--- | :--- | :--- |
| `plateWidthMm` / `plateDepthMm` | `160 x 110` | `180-220 mm` FDM bed envelope (~1.45:1 landscape) | Relief PRD §3 | Default plate size; Auto-Space widens up to `220 x 220 mm`. |
| `plateThicknessMm` | `3.5` | Rigid FDM substrate | Relief PRD §3 | 3D-print adaptation to prevent PLA warping. |
| `embedMm` | `0.1` | Slicer overlap embed | Relief PRD §2 | Embeds raised solids into baseplate without CSG Booleans. |
| `brailleDotBaseDiameterMm` | `1.5` | Paper `1.44 mm`; ADA `1.5-1.6 mm` | ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.2 | 3D-print adaptation (ADA min); prints cleanly on a `0.4 mm` nozzle. |
| `brailleDotHeightMm` | `0.6` | Paper `0.48 mm`; ADA `0.6-0.9 mm` | ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.1 | 3D-print adaptation (ADA min); avoids layer loss at `0.2 mm` layers. |
| `brailleDotSpacingMm` | `2.5` | Paper `2.34 mm`; ADA `2.3-2.5 mm`; Marburg `2.5 mm` | ADA 2010 Table 703.3.1; BANA/NLS Spec 800 §3.2.3.1 | ADA max / Marburg (`1.0 mm` gap between `1.5 mm` dot bases). |
| `brailleCellSpacingMm` | `6.2` | Paper `6.2 mm`; ADA `6.1-7.6 mm` | BANA/NLS Spec 800 §3.2.3.2; ADA 2010 Table 703.3.1 | Exact BANA/NLS nominal (within ADA range). |
| `brailleLineSpacingMm` | `10.0` | Paper `10.0 mm`; ADA `10.0-10.2 mm`; Marburg `10.0 mm` | BANA/NLS Spec 800 §3.2.4; ADA 2010 Table 703.3.1 | Exact match across BANA/NLS, ADA min, and Marburg. |
| `minTactileGapMm` | `3.0` | `3.0 mm` min (`1/8 in`) separation | BANA GSTG 2022 §3.4.3.11 & §6.6.2.2 | Enforced across bars, line segments, and scatter points. |
| `minBrailleClearanceMm` | `3.0` | `3.0-6.0 mm` (`1/8-1/4 in`) label clearance | BANA GSTG 2022 §3.4.3.12 & §6.6.4.5 | Enforced between Braille cells and axes, ticks, or data marks. |
| `tactileLineWidthMm` / `HeightMm` | `1.2 / 1.2` | `>= 1.0 mm` measurable height; relative hierarchy | BANA GSTG 2022 §6.10.6.2 & §6.6.4.6 | 3D-print adaptation: 3 perimeters on `0.4 mm` nozzle; tallest tier. |
| `axisWidthMm` / `axisHeightMm` | `1.0 / 0.8` | Axes thinner/lower than data, above Braille | BANA GSTG 2022 §6.6.4.4 & §2.22 | 3D-print adaptation: `0.8 mm` sits between `0.6 mm` dots and `1.2 mm` data. |
| `tickLengthMm` | `6.0` | `12.5 mm` (`1/2 in`) on `11.5 x 11 in` paper | BANA GSTG 2022 §3.4.3.4 | Compact 3D-plate adaptation (`3 mm` each side of axis). |
| `dataReliefHeightMm` | `1.2` | `>= 1.0 mm` measurable min; higher than Braille | BANA GSTG 2022 §6.10.6.2 & §11.4 | 3D-print adaptation: 6 layers at `0.2 mm` layer height. |
| `pointDiameterMm` | `3.5` | `>= 3.0 mm` (`1/8 in`) Cartesian point min | BANA GSTG 2022 §6.6.2.2 | 3D-print adaptation: exceeds `3.0 mm` min for scatter points. |
| `minBarWidthMm` | `10.0` | `10-25 mm` (`3/8-1 in`) bar width | BANA GSTG 2022 §6.6.6.7 | Exact BANA minimum; Auto-Space widens plate first before failing. |
| `cornerNotchMm` / `marginMm` | `8.0 / 8.0` | Top-right orientation cut-off + finger margin | BANA GSTG 2022 §2.23; Relief PRD §3 | 3D-print adaptation: 45-degree top-right chamfer. |

---

## Benchmark (8 Cases)

Generated by `scripts/run-benchmark.ts` on `2026-12-06T20:50:10.196Z` with Node `v22.20.0` (from `src/data/benchmarkCases.ts`):

| Case | Type | Default | Issues | Auto-Space Result | Final Plate (mm) | STL Size (bytes) | Live Vision (`gemini-3.1-flash-lite`) |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: | :--- |
| `clean-bar-5.png` | `bar` | `PASS` | 0 | Not needed | `160 x 110` | `621,684` | `ok` (`fallback`, `2,166 ms`, type ✓, pts ✓, MAE `0`) |
| `bar-8-long-labels.png` | `bar` | `FAIL` | 68 | `FAIL` (`3` steps, `61` issues left) | `220 x 110` | `1,614,684` | `ok` (`fallback`, `2,013 ms`, type ✓, pts ✓, MAE `0`) |
| `line-time-series.png` | `line` | `PASS` | 0 | Not needed | `160 x 110` | `691,884` | `ok` (`fallback`, `4,420 ms`, type ✓, pts ✓, MAE `0`) |
| `dense-collision-line.png` | `line` | `FAIL` | 176 | `PASS` (`4` steps, `80 -> 15` pts, `dataChanged: true`) | `200 x 110` | `666,884` | `ok` (`fallback`, `4,479 ms`, type ✓, pts ✓, MAE `0.0014`) |
| `quadratic.png` | `scatter` | `PASS` | 0 | Not needed | `160 x 110` | `462,684` | `ok` (`fallback`, `2,697 ms`, type ✓, pts ✓, MAE `0`) |
| `scatter-cluster.png` | `scatter` | `FAIL` | 4 | `PASS` (`1` step, `8 -> 5` pts, `dataChanged: true`) | `160 x 110` | `363,284` | `ok` (`fallback`, `1,974 ms`, type ✓, pts ✓, MAE `0`) |
| `stress-30-bar.png` | `bar` | `FAIL` | 325 | `FAIL` (`3` steps, `150` issues left) | `220 x 110` | `1,208,484` | `ok` (`fallback`, `3,464 ms`, type ✓, pts ✓, MAE `0`) |
| `cell-diagram.png` | `unsupported` | `unsupported` | — | Honest `unsupported-chart-type` rejection | — | — | `ok` (`fallback`, `4,102 ms`, type ✓, pts ✓) |

---

## Honest Scope & Limitations

- UEB Grade 1 Braille only: Grade 2 contractions are not implemented.
- Supported charts only: quantitative `bar`, `line`, and `scatter` charts are compiled; other diagrams return `chartType: 'unsupported'`.
- No in-app FDM slicer check: inspect the exported binary `.STL` in PrusaSlicer, Bambu Studio, or Cura before printing.
- Auto-Space data simplification is disclosed: when widening cannot clear collisions, RDP line simplification or scatter cluster merging reduces point density and records `dataChanged=true`.
- Default print bed envelope is `220 x 220 mm`: plates exceeding this emit a `bedWarning`.
- Vision extraction accuracy in `src/data/benchmarkCases.ts` above was measured live via the OpenAI-compatible `gemini-3.1-flash-lite` endpoint; without an API key configured, live extraction is unavailable.
- No CSG Boolean union: solids are merged closed sub-meshes with a `0.1 mm` baseplate embed and checked for zero NaN vertices and valid outward normals, not full manifold CSG proofs.

---

## Project Structure

- `src/app/page.tsx` — Zero-login entry rendering `WorkspaceView`.
- `src/app/api/extract-chart/route.ts` — Vision extraction endpoint with Zod validation and optional OpenAI-compatible fallback.
- `src/lib/braille/` — Deterministic UEB Grade 1 mapper and millimeter layout engine.
- `src/lib/compiler/` — `PlateConfig` constants, 3D geometry builder, `Auto-Space`, and binary `.STL` exporter.
- `src/lib/validator/` — BANA tactile clarity and mesh integrity validators.
- `src/components/` — `WorkspaceView`, `InputPanel`, `TactileViewport`, `InspectorPanel`, `BenchmarkTable`, `ArchitectureView`.
- `src/data/` — `samples.ts`, `benchmarkGroundTruth.ts`, and generated `benchmarkCases.ts`.
- `scripts/` — Unit tests, `run-benchmark.ts`, and `samples/generate_samples.py`.

---

## Credits

Built with AI coding agents coordinated through Orca.

## Delta

TODO (Ilyas)

Demo video: TODO
