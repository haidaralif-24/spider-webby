# Changelog

Rekonstruksi dari riwayat git + `.workbuddy-ai/memory/`. Format: tanggal — perubahan.

## 2026-11-29
- **Audit pemeliharaan** (agent): typecheck/lint/build hijau; ditemukan backend Supabase tidak resolve (DNS ENOTFOUND via 3 resolver) → situs publik kosong, 0 halaman eksperimen ter-prerender. Cloudinary akun masih hidup.
- Ditemukan drift: dua lockfile (npm + pnpm), label fase usang (P0 vs P1), aturan "zero client JS" tidak literal, `.env` masih memuat preset unsigned + `CLOUDINARY_URL` menganggur.
- Ditemukan bug: race autosave vs Publish (H1), autosave gagal senyap (H2), revalidasi hapus/ganti slug tidak lengkap (H3), save anak non-transaksional (H4).
- **Dokumen baru:** `README.md`, `docs/STATUS.md`, `docs/KNOWN_ISSUES.md`, `docs/ROADMAP.md`, `docs/OPTIMIZATION.md`, `CHANGELOG.md`. MEMORY diperbarui + log harian `2026-11-29.md`.
- Commit `f29d91c "migrate to pnpm"` (menambah `pnpm-lock.yaml`) masih **belum di-push** (`main` ahead 1).

## 2026-09-15
- Admin auth (email+password, role `app_metadata`, gerbang 3 tempat), media library + signed upload, editor eksperimen, halaman detail `/eksperimen/[slug]`.
- Konten pindah ke Supabase (`lib/content.ts`); fields tetap JSON; `seed.sql` impor 9 eksperimen placeholder (published, tanpa steps).
- `<ExperimentFlow>` (SVG inline, vertikal mobile / horizontal desktop ≤4 langkah) + `<ExperimentSteps>` (`<ol>` aksesibel).
- Fix Cloudinary 401: sign hanya `folder`+`timestamp`; incoming transform unsigned. Crop per slot di delivery.
- `MediaImage` jadi client component (loader function tak bisa menyeberang batas server/client).
- Route group `(site)`; 404 render chrome sendiri; Next 16 `middleware.ts`→`proxy.ts`.
- Commit `fe3eaaf` (46 files, +4552/−100), pushed.

## 2026-09-14
- Brief teknis ditulis + keputusan dikunci (Indonesian root, custom admin, mobile+desktop, family-friendly, interactive→flowchart derived, Supabase+Cloudinary split, admin-only upload, audience 6–14, no analytics).
- `AGENTS.md` ditulis (imperatif + deny-list).
- P0 shell: hero + Webby, field chooser, "Cara pakai", pill nav + scroll-spy, 3 halaman bidang bertekstur berbeda, 404 kustom, page transition.
- Bahasa desain "sticker" (token shadow, `.btn-playful`/`.heading-box`/`.field-card`).
- Perf pass: glow blur→radial-gradient, `content-visibility`, accordion `max-height` (Safari-safe).
- Commit `d362e8e` (23 files, +2140/−214), pushed. Scaffold awal `1c4c549`.
