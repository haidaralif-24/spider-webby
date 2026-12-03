# SpiderWeb optional accounts

## Account experience

- Trivia works as a guest. Choose **Simpan progres** to create an account or sign in.
- Signup assigns a username and asks for a password. It collects no real name, email address, or birthday. Supabase Auth stores a synthetic identifier internally. Keep the assigned username and password to sign in on another device.
- Account creation is limited to 30 requests per network per hour. The app stores a keyed hash for the rate limit. Supabase Auth applies its own per-IP limit to password sign-in.
- Browser completions copy into the account on sign-in and stay marked **Selesai**. They count in both **Campuran** and the matching subject. New account completions sync through Supabase. Browser data is editable, so it carries no XP or points awards.
- **Profil** shows saved questions, total XP, current level, and points. It also offers sign-out and account deletion. Password recovery is a later decision.

## Rewards

Admins set **XP** and **Poin** on each trivia question. Existing questions start at zero until an admin sets rewards. A first correct answer verified while signed in records that question's XP and points in one transaction. Repeats and switching modes do not award them again. Later edits to a question's amounts apply to new awards.

Level 1 starts at 0 XP. Each additional 100 XP adds one level. For example, 100 XP gives Level 2, and 200 XP gives Level 3. All questions stay available at all levels.

Points accumulate for future Webby decorations. The balance is derived from the ledger. Spending and the decoration shop are future work.

## Release checks

1. Apply both SQL migrations before deploying the interface. Keep public email signup disabled. Enable password authentication and verify the project rate limits.
2. Check guest play, account creation, sign-in on another device, and automatic progress transfer.
3. Confirm that one verified correct answer awards the configured values once, that an incorrect or mismatched answer earns nothing, and that editing or batch-publishing retains the configured rewards.
4. Check profile totals, linear level thresholds, account isolation, sign-out, and deletion.
