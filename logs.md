# SpiderWeb change and decision log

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

- Keep XP and points separate. XP determines the account level. Decide what points are for and where they can be earned before adding a points balance.
- Define the first eligible completion and the replay policy before assigning rewards. A question seen in both Campuran and a subject mode has the same ID, so the same completion can be recognized in both. Use an authenticated, atomic database write with a uniqueness constraint to prevent duplicate awards on retry.
- Award points through `award_points()` and derive the balance from the ledger. Keep XP and level calculation on the server. Accounts, completion tracking, rewards, XP thresholds, and level-ups are future work.
