# SpiderWeb change and decision log

## 2026-12-04 — Experiment navigation

- Experiment detail pages show **Beranda** and **Trivia** in the navbar.
- Opening an experiment card and using its back link slide in opposite directions in the subject’s colour. Both links respect reduced motion.

## 2026-12-03 — Username sign-in and rewards

- Generated usernames and passwords support cloud progress on multiple devices. Signup uses no real email. Account creation is limited to 30 requests per network per hour. Supabase Auth rate-limits password sign-in.
- Guest completions transfer as finished questions. They award neither XP nor points. The first correct answer verified while signed in earns the admin-configured XP and points once across all modes.
- Level 1 starts at zero XP. Every 100 XP adds one level. Points accumulate for future Webby decorations. Spending and recovery remain future work.

## 2026-12-03 — Optional accounts

- Players opt in through **Simpan progres**. Supabase anonymous sign-in uses its per-IP rate limit and requires no username or email.
- Guest completions copy into the account automatically. They count as done across modes. Account verification is recorded separately and browser history earns no rewards.
- The profile shows a ledger-derived points balance for future Webby decorations. Point awards, spending, recovery, and XP remain future decisions.

## 2026-12-03 — Browser-only trivia progress

- The first correctly graded answer marks a question **Selesai**. **Campuran** and subject modes share completed question IDs and each mode displays its own completion count.
- Progress stays in the browser. **Hapus progres** clears it for all modes on that device. Browser progress is practice state and carries no XP or points.
- Published one complete experiment per subject: **Jembatan Kertas**, **Gula dan Beras dalam Air**, and **Kacang Hijau Mulai Tumbuh**. Returned the ten previously published experiments to draft. Supabase retains all 11 earlier experiment records and the 12 published trivia questions.

## 2026-12-02 — Trivia modes

- **COBA Trivia** opens four choices. **Campuran** uses the shared pool. **Fisika**, **Kimia**, and **Biologi** use the matching subject tag. All four use the same quiz player and server-side grading.
- Beranda and the subject pages show **Beranda**, **Fisika**, **Kimia**, and **Biologi** in the navbar. Trivia keeps its **Beranda** and **Bidang** links.
- Admins can change the subject on general questions. Questions marked **Hanya di Campuran** appear in the mixed quiz. Drafts and experiment-linked questions stay out of public play.
- Applied the difficulty migration to the configured Supabase project. Each subject has two easy, one medium, and one hard starter question.
- Accounts and rewards remain future work. The completion rule, where to display completion, and which actions qualify for rewards are open.

## 2026-12-02

### Implemented

- Public trivia opens from **COBA Trivia** on Beranda. Trivia has a **Kembali ke Beranda** button. **Bidang** opens the field chooser, and the **Cara pakai** section was removed.
- Trivia questions use the existing `level` field for difficulty. Levels 1, 2, and 3 display as **Mudah**, **Sedang**, and **Sulit** in the quiz and admin. A fresh seed includes two easy, one medium, and one hard question per subject. The migration classifies the matching starter questions in an existing database and preserves levels set by admins.
- Ponytail was installed in the local Codex skills directory.

### Planned trivia modes

1. Put **Campuran**, **Fisika**, **Kimia**, and **Biologi** behind the home menu’s trivia entry. Campuran uses the shared pool. Each subject mode filters that pool by its existing subject tag.
2. Add subject editing to the admin and keep the same player and server-side answer checks for all modes. Keep difficulty visible in every mode. Public play for questions tied to a specific experiment stays deferred.
3. Keep practice available without signing in. Once anonymous accounts are in place, let players see which questions or sets they have finished and revisit completed material. Decide whether a question counts as done after any checked answer or after a correct answer, and whether completion is shown per question, per set, or both.

### Planned account progression

1. **Optional account.** Offer anonymous sign-in for saved progress. Collect no names, email addresses, or birthdays. Keep the existing browser progress for anyone playing as a guest. Explain that an anonymous account may be lost if its browser session is cleared, and decide on account recovery separately.
2. **Saved completion.** Mark a question complete on the first correct answer verified while signed in. Use one record per account and question so Campuran and subject modes share the same completion. Derive each set’s count from its published questions. Keep browser-only progress as practice history.
3. **XP and levels.** Use an authenticated database write to record a first completion and its XP together. A uniqueness constraint makes retries and repeats safe. Derive account levels from total XP. Decide the XP amount and level thresholds before implementing rewards.
4. **Points.** Decide what players can use points for and which activities earn them. Award points through `award_points()` and derive balances from the points ledger.

Before launching account progress, verify guest play, repeat answers, progress across modes, and isolation between two accounts.
