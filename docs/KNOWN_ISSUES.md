# KNOWN ISSUES — SpiderWeb

> 2026-11-29. Severity: 🔴 Critical · 🟠 High · 🟡 Medium · ⚪ Low.
> "Lokasi" menunjuk file/baris relevan. Setiap item punya dampak + arah perbaikan.

## 🔴 Critical

### C1. Backend Supabase tidak resolve → situs publik kosong
- **Lokasi:** `.env` (`NEXT_PUBLIC_SUPABASE_URL`), `lib/content.ts`, `lib/supabase/*`.
- **Bukti:** `getaddrinfo ENOTFOUND yfssxttxtmodugkkodka.supabase.co` via 3 resolver; `supabase.co` kontrol resolve; build prerender **0** halaman eksperimen.
- **Dampak:** grid bidang kosong, semua `/eksperimen/*` 404, admin tidak bisa masuk.
- **Fix:** pemilik restore/buat ulang proyek Supabase, jalankan migrasi + seed, set role admin, perbarui `.env`. Agent tidak bisa melakukan ini tanpa akses dashboard.

### C2. Fail-soft menyembunyikan backend mati (build tetap hijau)
- **Lokasi:** `lib/content.ts` (`getExperiments`, `getExperimentBySlug`, `getPublishedSlugs` return `[]`/`null` saat error).
- **Dampak:** deploy "sukses" menghasilkan situs kosong tanpa sinyal. Ini pola yang membuat C1 tidak ketahuan.
- **Fix:** bedakan "kosong yang sah" vs "gagal baca". Saat build/ISR, log level error + (opsi) gagalkan build bila `getPublishedSlugs` error dan `NODE_ENV=production`; atau sediakan endpoint `/api/health` + smoke test pasca-deploy. Minimal: banner admin "konten tidak terbaca" dan halaman bidang yang menampilkan pesan, bukan grid kosong diam-diam.

## 🟠 High

### H1. Race autosave vs Publish → eksperimen bisa balik jadi draft
- **Lokasi:** `components/admin/experiment-form.tsx` (`scheduleAutosave`, `persist`).
- **Mekanisme:** blur field menjadwalkan autosave draft 900ms. Tombol Publish memanggil `persist("published")` **tanpa membatalkan timer autosave yang pending**. ~900ms kemudian autosave jalan dengan `status:"draft"` → menimpa published, mengosongkan `published_at`, dan **tidak** memanggil `revalidatePath` (karena draft). Hasil: DB draft, halaman publik masih cache published.
- **Fix:** batalkan `timer.current` di awal setiap `persist` manual; atau gate autosave bila `busy`/status terakhir published; atau jadikan satu antrian save berurutan. Tambahkan tes regresi.

### H2. Autosave gagal = senyap (author mengira sudah tersimpan)
- **Lokasi:** `experiment-form.tsx` `persist(..., {silent:true})` — `if (!options.silent) setResult(response)`.
- **Dampak:** autosave yang gagal (RLS/network/validasi) tidak menampilkan apa pun; konfirmasi "Tersimpan" hanya muncul saat sukses, tapi kegagalan tanpa jejak → kehilangan kerja.
- **Fix:** tampilkan status error ringan (mis. "Gagal menyimpan otomatis — coba lagi") walau silent, dan jangan tampilkan "Tersimpan" palsu.

### H3. Revalidasi tidak lengkap saat hapus / ganti slug
- **Lokasi:** `app/admin/eksperimen/actions.ts` (`deleteExperiment`, `saveExperiment`).
- **Dampak:** hapus eksperimen published hanya `revalidatePath("/admin/eksperimen")`; halaman publik `/`, `/{field}`, `/eksperimen/{slug}` tetap cache sampai TTL 300s. Ganti slug tidak merevalidasi slug **lama**.
- **Fix:** saat hapus/unpublish/ganti slug, revalidasi `/`, `/{field_slug}`, dan slug lama + baru.

### H4. Penggantian anak (materials/steps/concepts) non-transaksional
- **Lokasi:** `saveExperiment` — delete lalu insert per tabel, tanpa transaksi.
- **Dampak:** gagal di tengah (mis. insert steps error) meninggalkan eksperimen tanpa steps; komentar mengklaim cascade membuat "interrupted save cannot leave half an experiment" — itu hanya benar untuk delete parent, bukan untuk urutan delete+insert ini.
- **Fix:** bungkus dalam satu RPC Postgres (`security invoker`, transaksional) atau fungsi yang menerima JSON dan menulis atomik. Alternatif: diff/upsert, bukan delete-all.

### H5. Dua lockfile + node_modules campuran
- **Lokasi:** `package-lock.json` + `pnpm-lock.yaml`; `node_modules/.ignored_*` (era npm) berdampingan dengan store pnpm.
- **Dampak:** melanggar AGENTS §2; install tidak deterministik antar mesin; `.ignored_*` = bola mati ~ratusan MB.
- **Fix:** putuskan satu manager, hapus lockfile lain, `rm -rf node_modules && <pm> install`, perbarui AGENTS §2 + MEMORY. (Menunggu keputusan pemilik — lihat ROADMAP.)

## 🟡 Medium

### M1. Aturan "zero client JS" (§4.5) tidak literal terpenuhi
- **Lokasi:** `components/site-nav.tsx`, `page-transition.tsx`, `media-image.tsx` (`"use client"`).
- **Dampak:** halaman publik mengirim runtime React + 3 komponen. Bukan bug fungsional, tapi drift aturan vs kenyataan; memengaruhi budget performa.
- **Fix (pilih satu):** (a) perbarui wording §4.5 jadi "konten di-render server; JS klien minimal & hanya pulau interaktif", atau (b) jadikan `MediaImage` server component dengan `<img srcSet>` dari `buildDeliveryUrl` (opsi sudah didokumentasikan di file itu) untuk benar-benar nol JS konten.

### M2. `getExperimentBySlug` dipanggil dua kali per request
- **Lokasi:** `app/(site)/eksperimen/[slug]/page.tsx` — `generateMetadata` + `ExperimentPage`.
- **Dampak:** berpotensi 2× set query (5 query each) bila dedup fetch tidak menangkapnya.
- **Fix:** bungkus pembaca konten dengan `cache()` dari `react` agar ter-dedup per request.

### M3. Preset unsigned & env secret menganggur
- **Lokasi:** `.env` `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`, `CLOUDINARY_URL` (tidak direferensikan kode).
- **Dampak:** preset unsigned = endpoint tulis publik ke akun Cloudinary bila masih aktif; `CLOUDINARY_URL` menyimpan secret redundan.
- **Fix:** hapus preset di dashboard Cloudinary; hapus kedua variabel dari `.env`/`.env.example`.

### M4. Tidak ada error/loading boundary
- **Lokasi:** tidak ada `app/error.tsx`, `app/(site)/error.tsx`, `loading.tsx`.
- **Dampak:** error (mis. env hilang) → 500 generik; navigasi admin tanpa umpan balik loading.
- **Fix:** tambah `error.tsx` (publik + admin) dan `loading.tsx` untuk rute admin/detail.

### M5. Drag reorder tidak berfungsi di sentuh
- **Lokasi:** `experiment-form.tsx` `RowFrame` (HTML5 `draggable`).
- **Dampak:** di ponsel drag tidak jalan; tombol naik/turun ada (mitigasi), tapi handle drag misleading.
- **Fix:** andalkan tombol di sentuh, atau ganti ke pointer-events reorder; beri hint "gunakan ↑/↓ di ponsel".

### M6. `media.status` tidak pernah turun dari `in_use`
- **Lokasi:** `saveExperiment` set `in_use`; tidak ada yang mengembalikan ke `draft`/`orphaned` saat gambar dilepas.
- **Dampak:** sweep orphan (belum dibangun) akan salah menandai; akuntansi aset melenceng.
- **Fix:** hitung referensi saat save, atau bangun sweep berbasis query referensi (bukan kolom status) saat P1 matang.

## ⚪ Low

- **L1. Display font belum dipilih.** `--font-display: var(--font-sans)` → heading terlihat seperti body. Brief §5.8 menginginkan wajah display chunky rounded self-hosted (headings only). Upgrade visual terbesar yang tersedia.
- **L2. Fan field-card terbaca sebagai misalignment.** Tilt membuat tinggi 82/66/82px dan top beda 8px (terukur 14 Sep). Pertimbangkan align baseline atau tilt lebih kecil.
- **L3. Transisi halaman menambah ~720ms per navigasi bidang** (disengaja). Pertimbangkan mempersingkat cover/reveal atau membuatnya opsional.
- **L4. Animasi infinite selalu jalan** (float, glow-drift, motif) — biaya CPU/baterai di ponsel; hormati reduced-motion (sudah) dan pertimbangkan pause saat offscreen.
- **L5. Header `backdrop-blur-md`** = filter pass saat scroll. Sudah diukur ringan di desktop; tetap kandidat optimasi di Android mid-range.
- **L6. Belum ada CI / tes / sitemap / robots / noindex admin.** Tambahkan pipeline typecheck+lint+build; `robots.ts` + `sitemap.ts`; `robots: noindex` di layout admin.
- **L7. Commit `f29d91c` belum di-push** (`main` ahead 1). Push setelah keputusan package manager.

## Keputusan tertunda yang jatuh tempo (AGENTS §6)

- **Scope trivia** (per-post vs pool umum) dan **gamifikasi** (full loop / tanpa ekonomi / none) **harus diputus sebelum P2** dan tidak boleh lewat P1. P1 sudah berjalan → putuskan sekarang. Skema sudah menampung keduanya (`trivia_questions.experiment_id` nullable). Agent dilarang memutuskan sepihak.
