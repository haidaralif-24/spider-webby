# STATUS — SpiderWeb

> Diperbarui: **2026-11-29** oleh agent pemeliharaan. Semua angka di bawah diverifikasi hari ini, bukan diingat.
> Fase sebenarnya: **P1 (Admin) sedang berjalan**, bukan P0. Label "P0 current" di `AGENTS.md` sudah usang.

## 1. Hasil pemeriksaan hari ini

| Pemeriksaan | Hasil |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ exit 0 |
| `pnpm build` | ✅ exit 0, 12 halaman ter-prerender |
| Halaman detail eksperimen ter-prerender | ⚠️ **0** (15 Sep: 11) |
| Supabase REST (`experiments`, `media`, dll.) | ❌ `getaddrinfo ENOTFOUND` |
| DNS ref Supabase via resolver lokal / 1.1.1.1 / 8.8.8.8 | ❌ tidak resolve |
| DNS `supabase.co` (kontrol) | ✅ resolve |
| Cloudinary cloud `ekllzffe` (probe 404) | ✅ akun resolve OK |
| Git | `main` **ahead 1** dari `origin/main` (`f29d91c migrate to pnpm`, belum di-push) |
| Lockfile | ⚠️ `package-lock.json` **dan** `pnpm-lock.yaml` keduanya ada |

## 2. Masalah paling kritis: backend hilang dari DNS

Ref `yfssxttxtmodugkkodka.supabase.co` (di `.env`) **tidak resolve di DNS publik** — dicek lewat resolver lokal, Cloudflare (1.1.1.1), dan Google (8.8.8.8). `supabase.co` sendiri resolve normal, jadi ini bukan masalah jaringan umum.

Interpretasi: proyek Supabase **dihapus atau ref-nya berubah**. Proyek yang sekadar *paused* biasanya masih resolve dan bisa di-restore dari dashboard; subdomain yang hilang dari DNS umumnya berarti proyek sudah tidak ada. Proyek ini terakhir aktif ~15 Sep; free plan mem-pause setelah 7 hari sepi, dan pause yang terlalu lama bisa berujung penghapusan data.

**Dampak berantai (karena `lib/content.ts` fail-soft ke list kosong):**
- `/fisika`, `/kimia`, `/biologi` → grid eksperimen **kosong**.
- `/eksperimen/[slug]` → **404** untuk semua slug.
- `/admin/masuk` → sign-in **gagal** (endpoint auth tidak terjangkau).
- `pnpm build` tetap **hijau** — fail-soft menyembunyikan backend mati. Ini sendiri sebuah risiko (lihat KNOWN_ISSUES #2).

**Tindakan pemilik (tidak bisa dilakukan agent):** buka dashboard Supabase → jika proyek ada dan paused, **Restore**; jika hilang, **buat proyek baru**, jalankan ulang `supabase/migrations/*` + `supabase/seed.sql`, promosikan admin via `app_metadata.role`, lalu perbarui `.env` (URL + anon + service role). Cloudinary masih hidup, jadi gambar tidak perlu diunggah ulang bila `public_id` lama masih ada di akun.

## 3. Yang sudah dibangun (terverifikasi dari kode)

**Publik**
- Beranda: hero + Webby, field chooser (3 `<details>`), "Cara pakai".
- Halaman bidang: hero bertekstur berbeda per bidang (graph paper / dot lattice / organic), motif SVG bergerak, grid eksperimen dari Supabase, tab Eksperimen/Trivia (Trivia = non-link "segera").
- Detail eksperimen: Title → Hook → Materials → Steps → Concepts; flowchart SVG diturunkan + `<ol>` bernomor; concepts sticky di desktop.
- 404 kustom (`tangle-web`), page transition (iris/slide) antar bidang, nav pill kontekstual + scroll-spy.

**Admin (P1, sebagian besar jadi)**
- Auth email+password, role `app_metadata`, gerbang 3 tempat (proxy / `requireAdmin()` / RLS).
- Editor eksperimen: repeatable materials/steps/concepts, reorder (drag + tombol naik/turun), live flowchart preview (phone/desktop), autosave draft on-blur, counter karakter.
- Media library + upload signed direct-to-Cloudinary (signature hanya `folder`+`timestamp`; incoming transform unsigned — sudah diperbaiki dari bug 401).
- `saveMedia` memverifikasi prefix folder; crop per slot di **delivery**, bukan upload.

**Data**
- Migrasi: `media`, `experiments` + 3 tabel anak, `author_name`. RLS lengkap (admin full; public read published; media public read hanya aset yang direferensikan eksperimen published).
- `seed.sql`: 9 eksperimen placeholder **published tanpa steps**.
- Fields tetap di `content/fields.json` (3 baris tetap, CHECK constraint menjaga konsistensi).

## 4. Yang belum dibangun

- **P2:** auth anonim anak, trivia, `award_points()` RPC, ledger, profil. **Dua keputusan tertunda (scope trivia & gamifikasi) belum diputus** — AGENTS §6 melarang lewat P1 tanpa memutuskan. P1 sudah berjalan → ini **jatuh tempo sekarang**.
- **P3:** maskot berlapis, kosmetik, lencana.
- **P4:** locale Inggris, teacher view, PWA.
- Rute IA yang belum ada: `/webby`, `/tantangan/[slug]`, `/lencana`, `/profil`, `/trivia`.
- Belum ada: README sebelumnya, `error.tsx`/`loading.tsx`, sitemap/robots, CI, tes apa pun, sweep orphan media.

## 5. Drift dokumen & repo

1. **Package manager:** commit `f29d91c` menambah `pnpm-lock.yaml` tapi tidak menghapus `package-lock.json` dan tidak memperbarui `AGENTS.md`/MEMORY (masih "npm only"). `node_modules` juga menyimpan salinan `.ignored_*` era npm (14 Sep) di samping store pnpm.
2. **Fase:** `AGENTS.md` §1/§5 masih "P0 current" padahal authoring (P1) sudah dibangun.
3. **Aturan "zero client JS" (§4.5) tidak literal terpenuhi:** 3 client component kirim JS ke halaman publik (`site-nav`, `page-transition`, `media-image`). MEMORY sudah mengakui `media-image` dipaksa client oleh `next/image`.
4. **`.env` masih memuat `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`** (preset unsigned; tidak dipakai kode) dan `CLOUDINARY_URL` (mengandung secret; tidak dipakai kode). Keduanya sebaiknya dihapus; preset unsigned sebaiknya dihapus di dashboard Cloudinary.

## 6. Langkah berikutnya yang disarankan

Lihat [`ROADMAP.md`](ROADMAP.md). Urutan singkat: **(1) pulihkan backend → (2) putuskan npm/pnpm → (3) fix bug autosave/publish & revalidasi → (4) putuskan trivia/gamifikasi → (5) optimasi & visual**.
