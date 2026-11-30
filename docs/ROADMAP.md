# ROADMAP — Rencana Perbaikan & Optimasi

> 2026-11-29. Urutan sengaja: **ketersediaan dulu, lalu kebenaran, lalu performa, lalu polesan.**
> Setiap fase punya "selesai bila" yang bisa diverifikasi. Item bertanda 🙋 butuh keputusan/aksi pemilik.

## Fase 0 — Pulihkan ketersediaan (blok semua yang lain)

1. 🙋 **Supabase:** restore proyek yang paused, atau buat proyek baru → jalankan `supabase/migrations/*` berurutan + `supabase/seed.sql` → promosikan admin (`app_metadata.role = "admin"`) → perbarui `.env`.
2. 🙋 **Putuskan package manager** (npm vs pnpm). Hapus lockfile satunya, `rm -rf node_modules`, install ulang bersih, perbarui `AGENTS.md` §2 + MEMORY. Push `main`.
3. **Verifikasi:** `pnpm build` prerender ≥ 9 halaman eksperimen; `/fisika` menampilkan 3 kartu; admin bisa masuk.
4. **C2 guard:** tambah sinyal saat pembacaan konten gagal (banner admin + pesan halaman bidang, atau gagalkan build produksi bila `getPublishedSlugs` error). Tambah `/api/health` + smoke test pasca-deploy.

**Selesai bila:** situs publik menampilkan konten lagi dan backend mati tidak bisa lolos sebagai "build hijau".

## Fase 1 — Kebenaran admin (bug High)

1. **H1:** batalkan timer autosave saat save/publish manual; jadikan save berurutan; tes regensi race.
2. **H2:** surfaces error autosave (jangan senyap).
3. **H3:** revalidasi `/`, `/{field}`, slug lama+baru saat hapus/unpublish/ganti slug.
4. **H4:** pindahkan tulis anak ke satu RPC transaksional (atau diff/upsert).
5. **M3:** hapus preset unsigned di Cloudinary + bersihkan `.env`.

**Selesai bila:** publish tidak bisa balik draft; hapus/ganti slug langsung tercermin di publik; save atomik.

## Fase 2 — Keputusan produk (jatuh tempo, 🙋)

1. 🙋 **Scope trivia:** per-post vs pool umum (skema sudah siap keduanya).
2. 🙋 **Gamifikasi:** full loop / trivia tanpa ekonomi / none.
3. Perbarui brief §9 + AGENTS §6 setelah diputus; baru mulai P2.

**Selesai bila:** P2 punya scope tertulis, bukan tanda tanya.

## Fase 3 — Optimasi runtime & struktur

1. **M2:** `cache()` untuk pembaca konten (dedup metadata+page).
2. **M1:** pilih strategi client-JS (perbarui aturan atau `MediaImage` server + `<img srcSet>`).
3. **L3/L4/L5:** tinjau transisi 720ms, animasi infinite, backdrop header — ukur di **Android mid-range nyata** (bukan hanya DevTools).
4. **Struktur:** pecah `experiment-form.tsx` (860 baris) jadi sub-editor + hook `useSignedUpload` bersama (duplikasi upload-form & media-picker); samakan konstanta validasi client/server (satu sumber Zod).
5. **M4/L6:** `error.tsx`/`loading.tsx`, CI (typecheck+lint+build), `robots.ts`/`sitemap.ts`, noindex admin.

**Selesai bila:** budget performa terukur & terdokumentasi; tidak ada duplikasi logika upload; CI hijau.

## Fase 4 — Visual & UX (usulan, lihat OPTIMIZATION.md)

1. **L1:** pilih & self-host display font (headings only, subset, swap).
2. **L2:** rapikan fan field-card (baseline/tilt).
3. Admin: hint reorder di sentuh (M5), warning step tanpa gambar (brief §5.9), preview real-component phone/desktop (sudah ada — pertahankan).
4. Verifikasi mobile + desktop di browser nyata (AGENTS §9).

## Fase 5 — P2+ (setelah Fase 2)

Auth anonim → trivia (grade server-side, jangan kirim `is_correct`) → `award_points()` RPC + ledger → profil → (P3) maskot/kosmetik → (P4) EN/teacher/PWA. **Jangan bangun ledger/kosmetik sebelum diputus.**

---

### Catatan eksekusi untuk agent
- Jangan memutuskan item 🙋 sepihak (AGENTS §6/§10).
- Setiap perubahan: `build` + `lint` + `typecheck` hijau, verifikasi browser dua lebar, string UI masuk `messages/id.json`.
- Gunakan Write/Edit untuk file config lalu baca balik (jangan heredoc dalam rantai `&&`).
- Untuk verifikasi klien: build `output:"export"` + `serve-export.mjs` (HMR dev tidak ter-hydrate di sandbox).
