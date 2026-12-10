# Relief

**Turn STEM charts into 3D-printable tactile graphics.**

Relief helps educators and disability services staff prepare tactile charts for blind and low-vision learners. Import a digital chart screenshot, review its data, and export a 3D plate with raised marks and Braille labels. A spoken guide describes the chart alongside the tactile output.

[**Try the live demo**](https://relief-opal-beta.vercel.app) · [**Watch the demo on YouTube**](https://youtu.be/eNVUHtAa0Ls) · [How it works](#how-it-works) · [Benchmark results](#benchmark-results) · [Run locally](#run-locally)

![Relief workspace showing the Clean Bar sample as a 3D plate with raised bars and Braille. The validator reports PASS and enables STL download.](docs/images/relief-workspace.png)

*3D preview of the Clean Bar sample in the live workspace.*

## Use Relief

Open the [live demo](https://relief-opal-beta.vercel.app). The four buttons under **1-Click Samples** are built-in examples you can try without uploading a file or entering an API key.

### Upload your own chart

1. Under **Chart Screenshot**, click **Select Image** or drop a digital screenshot of a single bar, line, or scatter chart. Use PNG, JPEG, or WebP up to 4 MB.
2. Once extraction finishes, compare the labels and numbers in **Data Table** with the original chart. Edit any values that need correction.
3. Inspect the 3D preview. If the validator shows `FAIL`, review the listed issues, then edit the data or try **Auto-Space & Re-Validate**. Review any changes to the chart points.
4. When the validator shows `PASS`, click **Download .STL** and open the file in your slicer. Use **Play Audio** to hear the chart guide if your browser supports speech synthesis.

### Explore the built-in examples

| Sample | What to try |
| --- | --- |
| **Clean Bar** | Preview the raised bars and Braille, play the audio guide, and download the STL. |
| **Dense Collision Line** | See an initial `FAIL`, then try Auto-Space and review the changes. |
| **Quadratic STEM** | Explore how a scatter plot becomes raised points on the plate. |
| **Unsupported Cell Diagram** | See why Relief rejects a diagram outside the supported chart types. |

The **Benchmark** tab contains eight separate test cases and their recorded results.

### Keyboard shortcuts

- `1`–`4` load Clean Bar, Dense Collision Line, Quadratic STEM, and Unsupported Cell Diagram, respectively.
- `R` resets the 3D camera.
- `Space` starts or stops the audio guide. It keeps its usual behavior when a button or link has focus.
- `Left Arrow` and `Right Arrow` switch tabs when a top tab has focus.

The sample, camera, and audio shortcuts are ignored in form fields and editable text.

## How it works

Gemini interprets the screenshot on the server. Zod validates the shape of the extracted data, which you can review and edit. In the browser, the TypeScript engine generates Braille and compiles geometry in millimeters, then the validator checks tactile spacing and mesh integrity. The same engine handles screenshots and built-in samples.

```mermaid
flowchart TD
    Screenshot["Digital chart screenshot"] --> Extract["Server: Gemini Vision + Zod"]
    Extract -->|Supported chart| Review["Review chart data"]
    Extract -->|Unsupported input| Explain["Explain why the chart is unsupported"]
    Sample["Built-in sample"] --> Review
    Review --> Build["Browser: Braille layout + 3D geometry"]
    Build --> Check{"Tactile spacing and mesh checks"}
    Check -->|PASS| Export["Download binary STL"]
    Check -->|FAIL| Space["Auto-Space or edit data"]
    Space --> Build
    Review --> Audio["Play audio guide when available"]
```

Auto-Space tries to clear collisions by widening the plate. It can also reduce line points or merge nearby scatter points. The workspace flags changes to the data, and export remains blocked while checks fail. The audio guide uses browser speech synthesis.

## Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Workspace | Next.js 16 App Router, React 19, TypeScript | Interactive data table, validator, and benchmark views |
| UI | Tailwind CSS 4, shadcn/ui, Base UI, Lucide | Interface components, icons, and High Contrast mode |
| Extraction | Google Gen AI SDK, Gemini Vision, Zod | Server-side image interpretation and schema validation, with an optional OpenAI-compatible fallback |
| Tactile engine | TypeScript, Three.js | UEB Grade 1 Braille layout, millimeter-based geometry, 3D preview, and binary STL |
| Audio | Web Speech API | Browser speech synthesis for the chart guide |
| Hosting | Vercel | Live Next.js deployment |
| Development workflow | Orca | Coordination of AI coding agents during development |

## Benchmark results

In the [recorded Dec 6, 2026 run (UTC)](src/data/benchmarkCases.ts), Gemini 3.1 Flash-Lite matched the expected chart type for **8 of 8 synthetic inputs**, including one unsupported diagram. The tactile engine ran separately on [known input data](src/data/benchmarkGroundTruth.ts). **Five of seven supported cases passed** after Auto-Space where needed.

| Case | Initial validation | After Auto-Space |
| --- | --- | --- |
| [Clean bar chart](public/samples/clean-bar-5.png) | PASS | Not needed |
| [Bar chart with long labels](public/samples/bar-8-long-labels.png) | FAIL | FAIL · 61 issues remain |
| [Line time series](public/samples/line-time-series.png) | PASS | Not needed |
| [Dense line chart](public/samples/dense-collision-line.png) | FAIL | PASS · 80 points reduced to 15 |
| [Quadratic scatter plot](public/samples/quadratic.png) | PASS | Not needed |
| [Clustered scatter plot](public/samples/scatter-cluster.png) | FAIL | PASS · 8 points reduced to 5 |
| [30-bar stress case](public/samples/stress-30-bar.png) | FAIL | FAIL · 150 issues remain |
| [Cell diagram](public/samples/cell-diagram.png) | Unsupported | N/A |

This run measures extraction and software validation on a small, synthetic dataset. Classroom usability, print quality, and tactile readability with learners remain to be evaluated.

## Tactile design and scope

- The [default plate](src/lib/compiler/plateConfig.ts) is **160 × 110 × 3.5 mm**. Auto-Space can grow the footprint up to **220 × 220 mm**. The top-right chamfer helps orient the plate by touch.
- The validator uses configurable **3 mm** thresholds for tactile gaps and Braille clearance. Relief draws on selected tactile graphics and Braille dimensions. [BANA tactile graphics guidelines](https://www.brailleauthority.org/guidelines-and-standards-tactile-graphics) · [U.S. Access Board Braille dimensions](https://www.access-board.gov/ada/chapter/ch07/#7033-braille)
- The app supports digital screenshots of bar, line, and scatter charts and uses uncontracted UEB Grade 1 Braille. Input accuracy depends on image legibility, so check the editable values against the source.
- To use a chart from a PDF, take a screenshot of it. Convert HEIC photos to JPEG before uploading. Camera photos remain untested, and the benchmark uses synthetic images.
- Refreshing resets the workspace to the default sample and discards the current chart and edits. Uploading the image again runs extraction again.
- A `PASS` means the model meets the app's configured checks. Inspect the exported geometry of overlapping solids in your slicer and check the printed plate before classroom use.

## Run locally

Use Node.js 22 and npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) to try the built-in samples. For screenshot extraction, copy [`.env.example`](.env.example) to `.env.local` and set the server-side variables below.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | API key for the primary Gemini provider |
| `GEMINI_MODEL` | Set to `gemini-3.1-flash-lite` to match the recorded benchmark |
| `AI_TEXT_FALLBACK_BASE_URL`, `AI_TEXT_FALLBACK_API_KEY`, `AI_TEXT_FALLBACK_MODEL` | Optional configuration for a compatible vision endpoint if the primary provider is unavailable |

On Vercel, set the same server-side variables in the project settings. Store API keys as secrets and keep `.env.local` out of Git.

### Verify and reproduce

```bash
node --experimental-strip-types --test scripts/*.test.ts scripts/samples/*.test.ts
npm run lint
npm run build
npx tsc --noEmit
```

The [benchmark runner](scripts/run-benchmark.ts) regenerates the benchmark table. It can call the configured vision provider when a key is available. The [sample generator](scripts/samples/generate_samples.py) recreates the input PNGs using Python and Matplotlib.

```bash
node --env-file=.env.local --experimental-strip-types scripts/run-benchmark.ts
python scripts/samples/generate_samples.py
```

## Authorship

Relief was built by Ilyas Nur Rohman. The GitHub accounts `tacybanana` (repository owner) and `Ilyasrhmn` (author of the earlier commits) belong to the same person. The repository was created on December 6, 2026, and the development history runs from December 6 to 7, 2026.

## Repository guide

| Path | What to look for |
| --- | --- |
| [`src/components/workspace`](src/components/workspace) | Chart import, data editing, 3D viewport, and validator panel |
| [`src/app/api/extract-chart`](src/app/api/extract-chart) | Server route for image extraction |
| [`src/lib/braille`](src/lib/braille) | UEB encoding and dot layout |
| [`src/lib/compiler`](src/lib/compiler) · [`src/lib/validator`](src/lib/validator) | Plate geometry, Auto-Space, STL export, and validation |
| [`src/data`](src/data) · [`scripts`](scripts) | Samples, benchmark fixtures and results, and tests |
| [`PRD.md`](PRD.md) · [`TASKS.md`](TASKS.md) | Product scope and implementation notes |
