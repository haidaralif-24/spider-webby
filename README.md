# SpiderWeb

Situs sains untuk anak Indonesia (usia ~6–14). Tiga bidang — **Fisika, Kimia, Biologi** — masing-masing dengan tab **Eksperimen** dan **Trivia**. Maskot: laba-laba ungu **Webby** (kacamata pelindung + tabung reaksi). Tagline: *Jelajah • Coba • Temukan*.

> **Status singkat (2026-11-29):** kode sehat (typecheck/lint/build hijau), tetapi **backend Supabase tidak dapat dijangkau** sehingga situs publik tampil kosong. Lihat [`docs/STATUS.md`](docs/STATUS.md) dan [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md) sebelum mengerjakan apa pun.

## Stack (terkunci)

| Layer | Pilihan |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), TypeScript `strict` |
| Styling | Tailwind CSS v4 (token di `app/globals.css`) |
| Backend | Supabase — Postgres, Auth, RLS (system of record) |
| Gambar | Cloudinary — **hanya bytes gambar**; `public_id` disimpan di Supabase |
| Hosting | Vercel |
| Package manager | **Sedang dalam drift** — lihat catatan di bawah |

Aturan main lengkap ada di [`AGENTS.md`](AGENTS.md); alasannya di [`docs/SpiderWeb-Technical-Brief.md`](docs/SpiderWeb-Technical-Brief.md). Jika keduanya bertentangan, brief menang dan `AGENTS.md` diperbarui.

## Menjalankan

```bash
pnpm install        # lihat catatan package manager di bawah
pnpm dev            # http://localhost:3000
pnpm build          # harus lulus sebelum tugas dianggap selesai
pnpm lint
pnpm typecheck
```

Salin `.env.example` → `.env` dan isi. **P0 tidak butuh env apa pun**; P1 (admin + konten) butuh Supabase & Cloudinary.

### Catatan package manager (perlu keputusan)

Repositori saat ini punya **dua lockfile**: `package-lock.json` (npm, era Sep 15) dan `pnpm-lock.yaml` (ditambahkan commit `f29d91c "migrate to pnpm"`, Nov 29). `node_modules` ter-install lewat pnpm. `AGENTS.md` §2 dan MEMORY masih mengunci **npm**. Ini melanggar aturan "satu lockfile". **Tentukan satu** (npm atau pnpm), hapus lockfile satunya, dan perbarui `AGENTS.md` §2 + MEMORY. Jangan menambah lockfile ketiga.

## Peta dokumen

| File | Isi |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Aturan operasi untuk AI agent ( imperative ) |
| [`docs/SpiderWeb-Technical-Brief.md`](docs/SpiderWeb-Technical-Brief.md) | Rasional, model data, keputusan terkunci & tertunda |
| [`docs/STATUS.md`](docs/STATUS.md) | Keadaan proyek terverifikasi per 2026-11-29 |
| [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md) | Daftar bug berprioritas |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Rencana perbaikan & optimasi bertahap |
| [`docs/OPTIMIZATION.md`](docs/OPTIMIZATION.md) | Analisis performa + usulan visual & struktur kode |
| [`CHANGELOG.md`](CHANGELOG.md) | Riwayat perubahan |
| `.workbuddy-ai/memory/` | Memori proyek jangka panjang + log harian |

## Struktur ringkas

```
app/
  (site)/            chrome publik (header, main, footer)
    page.tsx         beranda
    [field]/         /fisika /kimia /biologi (ISR)
    eksperimen/[slug]/  detail eksperimen (ISR)
  admin/             satu-satunya permukaan tulis (auth + RLS)
  layout.tsx         document shell + TransitionProvider
  not-found.tsx      404 kustom (render chrome sendiri)
components/          UI; components/admin/ di balik gerbang auth
lib/                 content, cloudinary (satu-satunya pembuat URL), supabase/*, auth
content/             fields.json (3 baris tetap); experiments.json = arsip impor
messages/id.json     semua string UI (Indonesia)
supabase/            migrations + seed.sql
proxy.ts             Next 16 middleware: refresh sesi + gerbang /admin (UX saja)
```

## Prinsip yang tidak boleh dilanggar (ringkasan)

- **Nol PII** untuk audiens anak; auth anonim dulu (P2). Admin pakai email+password, role di `app_metadata`.
- Admin ditegakkan di **3 tempat**: proxy (UX), setiap Server Action (batas sebenarnya), RLS (backstop).
- **Flowchart diturunkan dari langkah**, bukan diunggah. SVG inline, server component, tanpa library diagram.
- Halaman konten publik **statis/ISR**; publish memanggil `revalidatePath()`.
- **Cloudinary hanya delivery**; `lib/cloudinary.ts` satu-satunya tempat URL dibangun; simpan `public_id`, bukan `secure_url`.
- Warna bidang = fill/border/chip, **bukan teks** di latar terang; setiap bidang punya siluet ikon berbeda.
- Hormati `prefers-reduced-motion`; target sentuh ≥ 44px; tanpa affordance hover-only.
