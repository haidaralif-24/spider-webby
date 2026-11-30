# OPTIMIZATION — Analisis & Usulan

> 2026-11-29. "Optimasi masih buruk" dipecah jadi dua lapis: **(A) ketersediaan/kebenaran** dan **(B) performa runtime**. Lapis A jauh lebih berdampak saat ini.

## A. Optimasi terbesar bukan di CSS — di ketersediaan

Situs sekarang merender **kosong** karena Supabase tidak resolve (KNOWN_ISSUES C1), dan fail-soft membuat build tetap hijau (C2). Tidak ada amount pun optimasi front-end yang memperbaiki ini. Prioritas: pulihkan backend + buat kegagalan baca terlihat. Ini "optimasi" dengan ROI tertinggi.

## B. Performa runtime — apa yang sudah baik, apa yang tersisa

### Sudah baik (jangan dirombak)
- **Hero glow = radial-gradient, bukan `filter: blur()`.** Sudah diganti dari 3 lingkaran `blur-3xl` (filter pass besar + layer terpisah) jadi satu paint. Pertahankan.
- **`content-visibility: auto`** di "Cara pakai" & footer (`defer-render`) memangkas layout/paint offscreen dan reflow saat accordion membuka.
- **Tekstur bidang = CSS gradient**, nol request gambar.
- **Entrance pakai `backwards` fill, bukan `both`** — menjaga hover transform tetap hidup.
- **Accordion pakai `max-height`**, bukan `interpolate-size`/`0fr→1fr` yang snap di Safari.
- **`prefers-reduced-motion`** mematikan semua motion secara wholesale.
- **Body font system stack** → nol byte webfont untuk body.

### Tersisa (kandidat, ukur dulu di Android mid-range nyata)
| Item | Biaya | Usulan |
|---|---|---|
| Transisi halaman iris/slide | +~720ms per navigasi bidang (disengaja) | Persingkat cover/reveal, atau jadikan opsional; hormati reduced-motion (sudah) |
| Animasi infinite (float, glow-drift, motif) | CPU/baterai terus-menerus di ponsel | Pause saat offscreen; atau kurangi jumlah elemen yang bergerak serentak |
| Header `backdrop-blur-md` | Filter pass saat scroll | Ukur di device nyata; jika mahal, ganti ke latar solid/transparan tanpa blur |
| Accordion `max-height` | Reflow ~13.9ms frame pertama (terukur) | Sudah dimitigasi `defer-render`; terima sebagai biaya yang diketahui |
| 3 client component di halaman publik | Runtime React + JS pulau | Lihat M1: perbarui aturan atau `MediaImage` server + `<img srcSet>` |

### Pelajaran pengukuran (dari log proyek, jangan diulang)
- **Harness perf pernah berbohong:** isolation run mengembalikan 37fps untuk semua varian termasuk baseline → harness yang capped, bukan halaman. **Ukur idle baseline dulu; bila idle == scrolling, harness capped dan perbandingan tidak berarti.**
- Headless `--disable-gpu` di Mac M-series **bukan** Android mid-range. Brief mewajibkan tes device nyata — masih outstanding.
- `next start` tidak jalan di repo ini (Next 16 + Turbopack, tanpa BUILD_ID); verifikasi klien lewat `output:"export"` + `serve-export.mjs`.

## C. Optimasi data & kode

1. **Dedup query:** bungkus `getExperimentBySlug`/`getExperiments` dengan `cache()` (react) — `generateMetadata` + page memanggil pembaca yang sama (M2).
2. **Save atomik:** pindah delete+insert anak ke satu RPC transaksional (H4) — sekaligus menghilangkan jendela "setengah eksperimen".
3. **Satu sumber validasi:** konstanta MAX & schema Zod dipakai bersama client form dan server action (saat ini diduplikasi).
4. **Hook upload bersama:** `upload-form.tsx` & `media-picker.tsx` menduplikasi alur signed-upload → ekstrak `useSignedUpload`.
5. **Pecah form 860 baris:** `MaterialsEditor`, `StepsEditor`, `ConceptsEditor`, `PreviewPanel`; pertimbangkan state per-list agar keystroke tidak me-render seluruh form.
6. **Satu package manager + install bersih** (H5) — determinisme build adalah optimasi juga.

## D. Usulan visual (berbasis kode + catatan terukur, bukan klaim pixel baru)

1. **Display font (L1, dampak terbesar).** `--font-display` masih = system sans, jadi heading tidak punya karakter "chunky rounded" yang brief mau. Self-host via `next/font`, subset, `display: swap`, **headings only**; body tetap system stack (jaga nol byte body).
2. **Fan field-card (L2).** Tilt 1.5° membuat tinggi 82/66/82 dan top beda 8px → terbaca misalignment, bukan fan. Pertimbangkan align baseline atau tilt lebih kecil; verifikasi dua lebar.
3. **Webby di mobile.** Sudah dipindah ke `flex-row` agar tidak lewat fold (dulu 9px di bawah). Pertahankan; verifikasi ulang setelah perubahan font.
4. **Admin UX.** Hint "gunakan ↑/↓ di ponsel" untuk reorder (M5); warning (bukan block) saat step published tanpa gambar (brief §5.9); pertahankan live preview real-component phone/desktop.
5. **Konsistensi sticker.** Bahasa desain (hard charcoal offset, border 3px, rounded) sudah konsisten via token — pertahankan; jangan tambah shadow utility di atas component class (utilities layer menang).
6. **Aksesibilitas.** Sudah baik: focus-visible, target 44px, warna bukan satu-satunya sinyal (ikon per bidang), flowchart `role="img"`+title/desc, reduced-motion. Jaga saat menambah visual.

## E. Yang sengaja TIDAK dilakukan
- Tidak menambah library animasi/diagram/komponen/state (AGENTS §2 deny-list).
- Tidak mengubah keputusan tertunda (trivia/gamifikasi) sepihak.
- Tidak menghapus lockfile / mengubah aturan terkunci tanpa konfirmasi pemilik.
