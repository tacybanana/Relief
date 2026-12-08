# TASKS.md — Checklist Eksekusi Solo Relief (5 Hari)

**Repositori:** `https://github.com/tacybanana/Relief.git`  
Gunakan file ini bersama `AGENTS.md` untuk mengeksekusi satu tugas kecil per sesi (45–90 menit). Centang hanya setelah lolos verifikasi (`tsc --noEmit` + tes fungsional).

---

## Fase 0: Persiapan & Verifikasi Fakta (Hari 1 — 30 Menit)
* [ ] Cek aturan *cross-submission* resmi di halaman Devpost FRONTIER//26 dan BUILD 4 ALL.
* [x] Verifikasi konstanta fisik Braille & jarak minimal garis taktil dari dokumen resmi *BANA Guidelines and Standards for Tactile Graphics*, lalu catat sumbernya.
* [x] Clone `https://github.com/tacybanana/Relief.git`, init Next.js (App Router, TypeScript, Tailwind, shadcn/ui) + install `three`, `@types/three`, `zod`, `lucide-react`, `@google/genai`.
* [x] Hubungkan `main` ke Vercel Production, buat branch `dev` (`git checkout -b dev && git push -u origin dev`) sebagai branch kerja utama.
* [x] Commit awal di `dev`: `chore: init relief nextjs typescript threejs project structure`.

---

## Fase 1: Mesin Braille & 3D Compiler Deterministik (Hari 1)
*Branch: `exp/stl-braille-mesh` (dari `dev`) -> squash merge ke `dev`*
* [x] Buat kontrak tipe data lengkap di `src/types/tactile.ts` (`ChartSemanticData`, `PlateConfig`, `CollisionIssue`, `ValidationReport`).
* [x] Buat `src/lib/braille/uebMap.ts` (pemetaan deterministik huruf a–z, angka 0–9 + number indicator, dan simbol dasar ke pola 6 titik).
* [x] Buat `src/lib/braille/brailleLayout.ts` (menghitung koordinat fisik `x, y` setiap titik dalam `mm` sesuai konstanta BANA).
* [x] Buat `src/lib/compiler/plateBuilder.ts` (baseplate solid, sumbu X/Y timbul, tick marks, dan orientasi notch di sudut kanan atas agar tunanetra tahu arah atas pelat).
* [x] Buat `src/lib/compiler/chartGeometry.ts` (versi awal: `bar` chart + kubah titik Braille solid).
* [x] Buat `src/lib/compiler/stlExporter.ts` (ekspor Three.js `Group` menjadi file biner `.STL` siap unduh).
* [ ] **Verifikasi Fase 1:** Render 1 data bar chart hardcoded di halaman uji, unduh `.STL`, dan pastikan file bisa dibuka normal di PrusaSlicer / UltiMaker Cura / STL Viewer.

---

## Fase 2: Multi-Chart, Validator & Auto-Spacer (Hari 2)
*Branch: `exp/auto-spacer-algo` (dari `dev`) -> squash merge ke `dev`*
* [x] Lengkapi `src/lib/compiler/chartGeometry.ts` untuk mendukung tipe `line` (jalur tabung/prism timbul) dan `scatter` (titik timbul).
* [x] Buat `src/lib/validator/clarityValidator.ts`:
  * [x] Cek jarak Euclidean minimal antar batang/garis/titik data terhadap `minTactileGapMm`.
  * [x] Cek overlap antara elemen data dan area sel Braille.
  * [x] Kembalikan koordinat `positionMm` untuk setiap error agar bisa digambar sebagai marker merah di 3D viewport.
* [x] Buat `src/lib/validator/meshValidator.ts` (cek `triangleCount`, zero `NaN` vertices, valid normals).
* [x] Buat `src/lib/compiler/autoSpacer.ts` (memperlebar dimensi pelat bertahap atau menyederhanakan kerapatan titik secara deterministik, lalu compile & validate ulang sampai `PASS`).
* [ ] **Verifikasi Fase 2:** Uji 1 data rapat (wajib `FAIL` dengan koordinat error jelas) -> jalankan `autoSpacer` -> wajib berubah `PASS` -> unduh `.STL` dan cek di slicer.
* [x] Merge stabil pertama dari `dev` ke `main` untuk memverifikasi deploy Vercel Production.

---

## Fase 3: Vision AI & Workspace 3 Panel (Hari 3)
*Branch: `exp/vision-prompt-tuning` (dari `dev`) -> squash merge ke `dev`*
* [x] Buat `src/lib/ai/chartPrompt.ts` (system prompt ketat + Zod schema + instruksi jujur untuk `chartType: 'unsupported'`).
* [x] Buat `src/app/api/extract-chart/route.ts` (terima gambar, panggil Gemini Vision, validasi Zod, hitung dan kembalikan `extractionTimeMs`).
* [x] Bangun UI **Swiss Industrial Precision / Modern CAD** (App-First, Zero-Login):
  * [x] `TopNav.tsx` (Logo **Relief**, 3 tab, toggle High-Contrast, link `tacybanana/Relief`).
  * [x] `InputPanel.tsx` (Dropzone upload, 4 tombol **1-Click Sample**, Quick Data Table Editor).
  * [x] `TactileViewport.tsx` (Kanvas Three.js + `OrbitControls`, engineering grid, kontrol kamera `Top`/`Iso`/`Wireframe`, marker konflik merah real-time).
  * [x] `InspectorPanel.tsx` (Badge `PASS`/`FAIL`, daftar konflik dalam mm, tombol **`Auto-Space & Re-Validate`**, metrik latensi, tombol **`Download .STL`**, dan Audio Tactile Guide via Web Speech API + transkrip).
* [ ] **Verifikasi Fase 3:** Jalankan end-to-end dari upload gambar asing -> 3D muncul -> konflik merah muncul -> Auto-Space -> hijau -> download `.STL` -> audio berbunyi.

---

## Fase 4: Benchmark Nyata, Architecture Tab & Freeze (Hari 4)
*Branch: `dev` -> `main` (Tag `v1.0-demo`)*
* [x] Kumpulkan 8 gambar grafik STEM di `public/samples/` (campuran bar, line, scatter, 1 grafik sangat rapat, dan 1 diagram biologi/non-grafik untuk kasus gagal jujur).
* [x] Jalankan pengujian pada 8 sampel, catat latensi Vision AI, latensi compiler 3D, konflik sebelum/sesudah Auto-Space, dan status lulus/gagal ke `src/data/benchmarkCases.ts`.
* [x] Bangun `BenchmarkTable.tsx` (tabel 8 kasus uji + tombol `Load in Workspace` di setiap baris).
* [x] Bangun `ArchitectureView.tsx` (diagram pemisahan AI vs Deterministik, rujukan standar BANA, dan batasan jujur).
* [ ] Tes seluruh aplikasi di jendela *Incognito* (tanpa login, tes file rusak, tes navigasi keyboard).
* [x] Merge `dev` ke `main` dan buat tag rilis `v1.0-demo`.

---

## Fase 5: Video Demo & Submission (Hari 5 — 10–11 Des)
* [ ] Rekam video demo maks **2 menit 45 detik** (aplikasi di layar sebelum detik ke-10, upload grafik asing live tanpa potongan, tunjukkan Auto-Space, buka `.STL` sekilas di slicer, putar audio panduan, **wajib pasang subtitle/caption penuh**).
* [ ] Cek link video dan link live Vercel dalam keadaan *logged out*.
* [ ] Lengkapi `README.md` (arsitektur, cara jalankan lokal, tabel benchmark 8 kasus, dan kalimat delta).
* [ ] Isi penuh halaman Devpost (Inspiration, What it does, How we built it, Challenges, Accomplishments, What's next) + 4 screenshot tajam.
* [ ] Submit ke FRONTIER//26 SHIP minimal 6 jam sebelum deadline (11 Des) dan BUILD 4 ALL (12 Des PST, jika cross-submission diizinkan).