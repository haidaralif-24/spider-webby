# P1 trivia authoring implementation plan

**Goal.** An admin can enter, review, and publish a bank of trivia questions one at a time or in batches. The repository has an experiment editor, batch text imports, media tools, and admin access. There is no trivia editor or trivia migration yet.

## 1. Add trivia storage and validation

- [ ] Add a Supabase migration for `trivia_questions` and ordered `trivia_options`. Questions carry the prompt, explanation, level 1–3, nullable `experiment_id`, status, publication timestamp, editor ID, and Indonesian translations. Options have a label, order, and correctness flag.
- [ ] Represent unlinked questions with a null experiment ID. Prevent deletion of a linked experiment until its questions are explicitly moved or removed. Return a readable explanation in the existing experiment admin if trivia blocks deletion.
- [ ] Add a Zod schema and transactional save operation. Drafts can be incomplete. Publishing requires a prompt, explanation, at least two nonempty distinct options, and exactly one correct option. Save the question and its ordered options together. Reject stale edits using the revision pattern from the experiment editor.
- [ ] Verify the admin guard at the route and Server Action, plus database grants and RLS. Keep the question bank and answer keys restricted during P1. Before adding public play routes in P2, expose only player-safe fields and grade answers server-side. Add a regression check that a non-admin cannot read correctness flags or write trivia.

## 2. Build the question bank and editor

- [ ] Add a **Bank soal** entry in the admin and a separate **Kelola trivia** link for saved experiments. Reuse one form at `/admin/trivia` for the general bank and at `/admin/trivia?experiment=<id>` for questions linked to that experiment.
- [ ] Offer status and level filters, a multiple-choice editor with an accessible single correct-choice control, keyboard and drag option ordering, inline validation, and draft autosave on blur. Use a simple preview of the question and explanation, with Indonesian labels in `messages/id.json`.
- [ ] Verify a partial draft survives reload, that reordering preserves the correct answer, and that a linked question appears in the intended editor.

## 3. Add batch trivia authoring

- [ ] Reuse the experiment editor's copy, paste, and review interaction. Supply a plain-text template with one block per question containing **Pertanyaan**, **Pilihan**, **Jawaban benar**, **Penjelasan**, and **Tingkat**. Accept a numbered correct option. Default the target to the current bank or experiment so authors can paste once without entering record IDs.
- [ ] Identify problems by question and line before applying. Create valid rows as drafts, report each result, and let the admin retry failed rows. Allow selected valid drafts to be published after review. Preserve the successful entries if one save fails.
- [ ] Acceptance. Copy the template into a text editor, fill five questions, and paste it back. Include a question with an invalid answer index, correct it, and publish a selection. Verify the bank and the experiment filters at 390px and 1440px.

## P1 completion

- [ ] Verify real draft-to-publish round trips for one general and one linked question. Run `pnpm build`, `pnpm lint`, `pnpm typecheck`, and targeted validation and permission tests.
- [ ] Decide where children will encounter trivia and whether answering earns points or unlocks cosmetics before beginning P2. Both storage modes are available to authors in P1. Public trivia, grading, anonymous accounts, and progression belong to the next phase.
