# AGENTS.md — Panduan Kerja Agen Koding untuk Relief

**Repositori:** `https://github.com/tacybanana/Relief.git`

Dokumen ini adalah kontrak kerja wajib bagi semua AI coding agent (Claude Code, Cursor, Windsurf, Codex, dll.) yang membantu membangun repositori **Relief**.

---

## 1. Wajib Aktifkan Skill (`ponytail` & `karpathy`)

Sebelum merencanakan, menulis, atau merefaktor kode apa pun di repositori ini, agen **WAJIB** memuat dan mematuhi dua skill berikut:

1. **Skill `ponytail`**
   * Aktifkan dan terapkan seluruh konvensi, alur kerja, serta standar kualitas yang didefinisikan pada skill lokal `ponytail` milik pengguna di lingkungan kerja ini.
2. **Skill `karpathy` (Karpathy Coding Guidelines)**
   * **Think Before Coding:** Nyatakan asumsi secara eksplisit sebelum menulis kode. Jika ada ambiguitas pada skema data atau konstanta fisik BANA, berhenti dan tanyakan atau tandai dengan jelas—jangan menebak diam-diam.
   * **Simplicity First:** Tulis kode seminimal mungkin untuk menyelesaikan tugas di `TASKS.md`. Dilarang keras membuat abstraksi spekulatif, *over-engineering*, atau fitur di luar `PRD.md`.
   * **Surgical Changes:** Sentuh hanya file dan baris yang relevan dengan tugas aktif. Jangan merombak kode stabil yang tidak diminta.
   * **Goal-Driven Execution:** Ubah setiap tugas menjadi kriteria verifikasi yang bisa diuji (`npm run build`, unit check validator, atau verifikasi output `.STL`). Jangan klaim selesai sebelum verifikasi berjalan dan lulus.

---

## 2. Aturan Arsitektur Keras (Non-Negotiable)

1. **Dilarang Memakai LLM untuk Geometri, Braille, atau Verdict:**
   * LLM hanya boleh dipanggil di `src/app/api/extract-chart/route.ts` untuk mengekstrak `ChartSemanticData` (divalidasi ketat dengan Zod).
   * Encoding Braille (`src/lib/braille/`), pembuatan mesh 3D (`src/lib/compiler/`), validasi jarak raba (`src/lib/validator/`), dan `autoSpacer.ts` **wajib 100% deterministik** (pure TypeScript).
2. **App-First, Zero-Login:**
   * Jangan pernah menambahkan halaman login, autentikasi, atau database user. Halaman utama (`/`) wajib langsung merender `WorkspaceView`.
3. **Satuan Fisik Konsisten (Milimeter):**
   * Semua kalkulasi di `braille/`, `compiler/`, dan `validator/` wajib menggunakan satuan **milimeter (`mm`)**. Jangan mencampur piksel dan milimeter di dalam engine 3D.
4. **Anti-Crash Mesh 3D:**
   * Jangan gunakan library CSG Boolean berat di browser. Gunakan *merged closed solid sub-meshes* (baseplate + elemen timbul + titik Braille) dengan arah normal menghadap keluar agar instan dan aman di slicer 3D.
5. **Kejujuran Kegagalan:**
   * Jika gambar yang diunggah bukan grafik STEM (`bar`, `line`, `scatter`), API wajib mengembalikan `chartType: 'unsupported'` beserta `unsupportedReason` yang jelas. Jangan memaksa mengarang data grafik.

---

## 3. Standar UI & Aksesibilitas

* Ikuti panduan desain di `PRD.md` Bagian 3 (**Swiss Industrial Precision / Modern CAD**: crisp `1px` borders, monospace untuk angka telemetry/mm, nol gradien AI generik).
* Setiap aksi kritikal wajib dapat diakses lewat keyboard, memiliki rasio kontras tinggi, dan memperbarui status validator di dalam elemen `aria-live="polite"`.

---

## 4. Alur Git & Verifikasi Agen

* **Branch Kerja:** Selalu kerjakan tugas di branch `dev` atau `exp/<nama-eksperimen>`. **Dilarang push langsung ke `main`.**
* **Sebelum Commit / Menyatakan Tugas Selesai:**
  1. Jalankan `npx tsc --noEmit` (nol error TypeScript).
  2. Jalankan `npm run build` (pastikan build Next.js produksi sukses).
  3. Untuk perubahan di `braille/`, `compiler/`, atau `validator/`, verifikasi bahwa status `PASS`/`FAIL` berubah sesuai ekspektasi saat diuji pada sampel data rapat vs normal.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
