# Experiment page implementation plan

**Goal.** Help a child prepare safely, follow each action once, and understand what happened. Ship this within P1 using the existing experiment editor, Supabase content tables, and Cloudinary media library.

**Baseline, 30 November.** An anonymous read returned 10 published experiments. Two have steps. One has an identical step title and body. The screenshot also shows repeated instructions inside individual cards. The desktop page puts concepts in a sticky sidebar. Concept records currently contain text only. Use a local fixture based on the five-step balloon example for visual review, since the published samples cover little of this layout.

### 1. Make the existing page easier to read

- [ ] In `app/(site)/eksperimen/[slug]/page.tsx`, place concepts below the numbered steps at every width. Give each section room on desktop and cap paragraph width for comfortable reading. Update the desktop layout decision in §5.2 of the technical brief.
- [ ] Keep the numbered list visible. Give the derived flowchart a compact, native disclosure above it, initially closed. Retain its accessible SVG description and mobile/desktop orientation rules. Put its Indonesian summary in `messages/id.json`.
- [ ] In `components/experiment-steps.tsx`, render the instruction once when title and body match after trimming whitespace and ignoring case. Keep distinct details and step photos. Allow an empty detail in the editor, save validation, and database representation as needed. Add an author hint and retain the optional 2–4 word flow label.
- [ ] Add one small, static field motif near the concepts heading using existing repository SVG art. Hide decorative art from assistive technology. Verify the five-step example at 390px and 1440px, including keyboard operation of the summary.

### 2. Make safety guidance dependable from draft to publication

- [ ] First cover the known save failures in `components/admin/experiment-form.tsx` and `app/admin/eksperimen/actions.ts`. Serialize autosave and manual publication, surface save failures, and persist the parent and ordered children in one transaction under the existing admin role checks and RLS. Test blur followed immediately by publish and a failed child write that rolls back the entire edit.
- [ ] Add a committed migration for ordered hazard entries linked to an experiment. Store the hazard, prevention, and response together so an author can distinguish two different risks. Follow the parent publication policy and Indonesian translation convention. Existing experiments start with no entries and retain their publication status.
- [ ] Wire the entries through the admin query, repeatable form, Server Action validation, and `lib/content.ts`. Allow incomplete drafts. When publishing an entered hazard, require all three parts. Use the same safety section in admin preview and on the public page.
- [ ] Put the visible “Sebelum mulai” section after the hook and before materials. Pair an icon with text. Use short prompts such as “Apa bahayanya?”, “Bagaimana supaya aman?”, and “Kalau sudah terjadi?”. Have the content owner check that each response is appropriate for the specific activity and age group. Omit the block on legacy pages without entries. An empty record must never produce a claim that the activity is safe.
- [ ] Inventory all 10 existing published activities with the editor and prioritize those children can already follow. Verify zero, one, and multiple hazards and that updates appear after publication.

### 3. Support pictures that explain a concept

- [ ] Add a nullable media reference on `experiment_concepts` in a committed migration. Extend published-reference media RLS, the public query, and admin media usage tracking to cover concept images. Test an image referenced only by a draft, only by a published concept, and by both.
- [ ] Reuse the admin media picker and signed upload. Support one optional picture or diagram per concept with meaningful alt text. Add an uncropped, aspect-ratio-preserving delivery slot through `lib/cloudinary.ts` and `MediaImage` so edge labels remain legible. Preserve the text explanation for readers who cannot see the image.
- [ ] Round-trip add, reorder, replace, and remove in the editor. Render the real components in phone and desktop previews. Check a text-only concept and a wide labeled diagram on a phone.

### Release check

- [ ] Run `pnpm build`, `pnpm lint`, and `pnpm typecheck`. Resolve the known repository lint failure in local skill scripts by checking the intended ESLint scope. Verify old content still renders after additive migrations.
- [ ] On a disposable experiment, verify draft → preview → publish → public field page → detail page. Check at mobile and desktop widths with keyboard navigation. Confirm warning visibility before materials, readable diagram labels, one visible copy of each procedural instruction by default, and concepts after the last step.
- [ ] Resume the P1 trivia editor after acceptance. Decide trivia scope and gamification separately before P2.
