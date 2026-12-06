# PRD: Relief — STEM Charts to Validated 3D Braille `.STL`

**Repositori:** `https://github.com/tacybanana/Relief.git`  
**Target Lomba:** FRONTIER//26 SHIP (Deadline: 11 Des 2026) & BUILD 4 ALL / CS4ALL (Deadline: 12 Des 2026 PST)  
**Mode Pengerjaan:** Solo Builder (Sprint 5 Hari: 6–11 Desember 2026)  
**Model Arsitektur:** Model C — Dokumen/Gambar ke Artefak Manufaktur `.STL` + Validator Deterministik

---

## 1. Ringkasan Produk & Scope Lock

* **One-Liner:** Upload screenshot grafik STEM dari PDF, dapatkan model 3D Braille siap cetak (`.STL`) yang sudah lolos validasi jarak raba dan dilengkapi panduan audio dalam hitungan detik.
* **Target User Spesifik:** Staf unit layanan disabilitas kampus, guru pendamping SLB, atau pengelola perpustakaan sekolah yang memiliki akses printer 3D dan harus menyiapkan media belajar raba sebelum jam kelas dimulai.
* **Prinsip Pembagian Peran (Hard Boundary):**
  * **Vision LLM (AI):** Hanya mengekstrak struktur semantik bersih dari gambar ke JSON (tipe grafik, judul, label sumbu, pasangan nilai data) sambil membuang dekorasi visual, lalu menyusun naskah panduan rabaan singkat.
  * **Mesin Deterministik (TypeScript + Three.js):** 100% bertanggung jawab atas encoding titik Braille (UEB Grade 1), kalkulasi koordinat 3D dalam milimeter, validasi jarak raba (*Tactile Clarity*), validasi integritas mesh, algoritma *Auto-Space Fix*, dan ekspor biner `.STL`. **AI dilarang menghitung geometri atau memutuskan PASS/FAIL.**

### Batasan MVP (In-Scope vs Out-of-Scope)
| In-Scope (Wajib Jadi) | Out-of-Scope (Buang untuk Sprint 5 Hari) |
| :--- | :--- |
| Input PNG/JPG/WEBP untuk **3 tipe grafik STEM**: `bar`, `line`, `scatter`. | Diagram organik/kompleks (anatomi, peta geografi, sirkuit rumit). |
| **App-First, Zero-Login:** URL utama (`/`) langsung masuk Workspace. | Halaman marketing panjang, sistem login/auth, database user. |
| Konversi teks ke Braille Grade 1 (Uncontracted UEB) deterministik. | Braille Grade 2 (kontraksi tingkat lanjut). |
| 3D Compiler (Three.js), Tactile Clarity Validator, Auto-Space Fix, Export `.STL`. | Operasi Boolean CSG berat di browser atau slicing G-code di web. |
| Panduan audio rabaan via Browser Web Speech API + transkrip teks. | API TTS berbayar yang rawan rate-limit saat demo. |
| Tab **Benchmark (8 Test Cases)** interaktif + 1 kasus gagal jujur. | Kolaborasi real-time / aplikasi mobile terpisah. |

---

## 2. Arsitektur Teknis & Alur Data

```text
[1. Input Screenshot / 1-Click Sample]
                 |
                 v
[2. Next.js API Route (/api/extract-chart) -> Vision LLM + Zod Schema]
    Output: ChartSemanticData (tipe, label, data points, confidence, audioScript)
                 |
                 v
[3. Deterministic Braille Encoder (src/lib/braille/)]
    Pemetaan 6-dot UEB Grade 1 -> koordinat fisik (x, y) dalam mm
                 |
                 v
[4. Deterministic 3D Tactile Compiler (src/lib/compiler/)]
    Three.js BufferGeometry (satuan mm): Baseplate + Sumbu + Data Relief + Titik Braille
                 |
                 v
[5. Tactile Clarity & Mesh Validator (src/lib/validator/)]
    - Cek jarak Euclidean antar elemen data & batas aman sel Braille
    - Cek integritas mesh (zero NaN, valid normals, closed sub-meshes)
                 |
       +---------+---------+
       | FAIL (Merah)      | PASS (Hijau)
       v                   v
[6a. Auto-Space & Re-Validate]   [6b. Export .STL Biner + Audio Walkthrough]
```

### Catatan Verifikasi Wajib (Hari 1)
1. **Standar Fisik BANA:** Verifikasi konstanta ukuran fisik (diameter titik Braille, tinggi relief, jarak antar titik dalam sel, dan jarak minimal antar garis raba) dari dokumen resmi *BANA Guidelines and Standards for Tactile Graphics* sebelum mengunci nilai di `PlateConfig`.
2. **Kompatibilitas Slicer 3D:** Hindari CSG Boolean berat di browser. Bangun setiap elemen sebagai *closed solid sub-mesh* yang menempel rata (*flush* / masuk 0.1 mm) ke baseplate dengan arah normal keluar, lalu uji buka minimal 3 file `.STL` hasil ekspor di PrusaSlicer atau UltiMaker Cura.

---

## 3. Desain Sistem & Referensi Desain Modern

Karena **Relief** adalah alat rekayasa CAD/aksesibilitas, **hindari desain "AI SaaS generik"** (gradien ungu neon, glassmorphism berlebihan, kartu melayang tanpa fungsi). Gunakan pendekatan **Swiss Industrial Precision / Modern CAD**.

### Referensi Desain Modern yang Sesuai
1. **Linear & Raycast (UI Chrome & Density):** Struktur panel 3 kolom yang tajam, garis pemisah `1px solid`, tipografi bersih, dan *keyboard-first navigation* (shortcut `R` reset kamera, `Space` putar audio, `1-4` muat sample).
2. **Teenage Engineering & Dieter Rams / Braun (Tactile Hardware Aesthetic):** Penggunaan warna netral bersih (*off-white* / *warm slate* untuk light mode, atau *matte charcoal* untuk dark mode) dengan **warna aksen fungsional tinggi**—bukan dekoratif:
   * **Signal Orange / Red (`#EF4444` / `#F97316`):** Khusus menandai *Tactile Collision* / status `FAIL` di 3D viewport dan inspector.
   * **Precision Emerald (`#10B981`):** Khusus menandai status `PASS (Ready to Print)`.
   * **Blueprint Grid:** Latar belakang 3D viewport memakai *subtle dot-grid* atau *engineering grid* dengan skala milimeter terlihat jelas.
3. **Shapr3D & Bambu Studio / PrusaSlicer (3D Viewport UX):** Tombol kontrol kamera mengambang minimalis di sudut kanvas (`Top`, `Iso`, `Wireframe`, `Heatmap`), serta tampilan dimensi fisik pelat (`160mm × 110mm × 3.5mm`) secara langsung di HUD kanvas.
4. **WCAG AAA Accessibility-First:** Aplikasi aksesibilitas wajib aksesibel. Gunakan rasio kontras teks minimal `7:1` pada elemen kunci, *focus ring* keyboard yang sangat jelas, atribut `aria-live="polite"` untuk status validator, dan tipografi monospace (`JetBrains Mono` / `Geist Mono`) untuk seluruh angka milimeter, latensi, dan koordinat.

### Tata Letak Antarmuka (App-First, Zero-Login)
* **Top Bar (48px):** Logo **Relief** | 3 Tab (`Workspace`, `Benchmark (8)`, `Architecture`) | Toggle High-Contrast + Link GitHub (`tacybanana/Relief`).
* **Workspace (3 Panel):**
  * **Kiri (~26%):** Dropzone upload, 4 tombol **1-Click Sample** (Clean Bar, Dense Collision Line, Quadratic STEM, Unsupported Cell Diagram), dan Quick Data Table Editor (edit angka manual -> re-compile instan).
  * **Tengah (~48%):** 3D Viewport interaktif (`OrbitControls`) + Marker merah lokasi tabrakan jarak raba + HUD dimensi & latensi.
  * **Kanan (~26%):** Badge `PASS`/`FAIL`, daftar konflik dalam milimeter, tombol **`Auto-Space & Re-Validate`**, tombol **`Download .STL`**, dan Audio Tactile Guide + transkrip teks.

---

## 4. Tech Stack & Struktur Folder

* **Core:** Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Lucide Icons
* **3D Engine:** Three.js (`three`, `@types/three`, `OrbitControls`, `STLExporter`)
* **AI & Schema:** Gemini Vision API (Structured JSON Output) + `zod`
* **Audio:** Web Speech API (`window.speechSynthesis`)
* **Hosting:** Vercel (Production terhubung ke `main`, Preview ke `dev`)

```text
Relief/
├── public/samples/              # 8 gambar grafik benchmark (PNG)
├── src/
│   ├── app/
│   │   ├── api/extract-chart/route.ts
│   │   ├── layout.tsx
│   │   └── page.tsx             # App-First Workspace
│   ├── components/
│   │   ├── layout/TopNav.tsx
│   │   ├── workspace/           # InputPanel, TactileViewport, InspectorPanel
│   │   ├── benchmark/           # BenchmarkTable (8 cases + Load in Workspace)
│   │   └── architecture/        # Diagram AI vs Deterministic + BANA notes
│   ├── lib/
│   │   ├── braille/             # uebMap.ts, brailleLayout.ts
│   │   ├── compiler/            # plateBuilder.ts, chartGeometry.ts, autoSpacer.ts, stlExporter.ts
│   │   ├── validator/           # clarityValidator.ts, meshValidator.ts
│   │   └── ai/                  # chartPrompt.ts
│   ├── data/benchmarkCases.ts
│   └── types/tactile.ts
├── scripts/run-benchmark.ts
├── AGENTS.md
├── PRD.md
└── TASKS.md
```

---

## 5. Strategi Git, Branching, & Eksperimen (Solo 5 Hari)

Repositori: `https://github.com/tacybanana/Relief.git`

Gunakan **3-Layer Lean Solo Git** agar eksperimen aman tanpa birokrasi PR yang memperlambat sprint:

1. **`main` (Production / Link Juri):** Terhubung langsung ke Vercel Production. **Dilarang push kode mentah langsung ke `main`.** Hanya terima merge dari `dev` setelah lolos `npm run build` dan jalur demo utama jalan.
2. **`dev` (Integration / Staging):** Branch kerja harian. Semua integrasi fitur masuk ke sini dulu dan otomatis mendapat Vercel Preview URL untuk pengecekan deploy.
3. **`exp/<nama-fitur>` (Branch Eksperimen):** Wajib buat branch ini dari `dev` untuk fitur berisiko:
   * `exp/stl-braille-mesh` (eksperimen bentuk titik Braille & kompatibilitas slicer)
   * `exp/auto-spacer-algo` (eksperimen algoritma pelebaran/binning)
   * `exp/vision-prompt-tuning` (eksperimen akurasi ekstraksi JSON pada 8 gambar)
   * Jika buntu > 2 jam, `git checkout dev` dan tinggalkan branch eksperimen. Jika sukses, *squash merge* ke `dev`.

### Perintah Setup Awal & Alur Kerja
```bash
git clone https://github.com/tacybanana/Relief.git
cd Relief
git checkout -b dev
git push -u origin dev
```

### Aturan Commit & Milestone Tag
Gunakan **Conventional Commits** setiap 1 unit fungsi selesai (45–90 menit):
* `chore:`, `feat(braille):`, `feat(compiler):`, `exp(validator):`, `fix(stl):`, `bench:`, `docs:`
* Di akhir Hari 4, bekukan build demo di `main`:
  ```bash
  git checkout main
  git merge dev --no-ff -m "release: v1.0-mvp verified tactile compiler and benchmark"
  git tag -a v1.0-demo -m "Frozen build for demo video recording"
  git push origin main --tags
  ```

---

## 6. Roadmap Eksekusi Solo (6–11 Des 2026)

* **Hari 1 (6 Des):** Verifikasi angka BANA & aturan cross-submission (30 menit). Init repo + Vercel (`main` & `dev`). Bangun mesin Braille + 3D compiler + export `.STL` pakai data JSON hardcoded.
* **Hari 2 (7 Des):** Lengkapi 3 tipe grafik (`bar`, `line`, `scatter`), bangun `clarityValidator.ts`, `meshValidator.ts`, dan `autoSpacer.ts`. Uji buka 2–3 file `.STL` di PrusaSlicer/Cura. Merge stabil pertama ke `main`.
* **Hari 3 (8 Des):** Bangun `/api/extract-chart` (Gemini Vision + Zod), rakit Workspace 3 panel (gaya Swiss CAD), pasang 4 tombol 1-Click Sample + marker konflik merah di 3D viewport + Audio Web Speech API.
* **Hari 4 (9 Des):** Kumpulkan 8 grafik benchmark (termasuk 1 kasus gagal jujur), ukur latensi & akurasi, isi Tab Benchmark & Architecture. Deploy ke `main`, tes Incognito tanpa login, tag `v1.0-demo`.
* **Hari 5 (10–11 Des):** Rekam video demo maks 2 menit 45 detik (aplikasi di layar sebelum detik ke-10, wajib subtitle/caption penuh), lengkapi README & Devpost, submit minimal 6 jam sebelum deadline.