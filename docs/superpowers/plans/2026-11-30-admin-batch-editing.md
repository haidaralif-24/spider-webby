# Admin batch-editing plan

**Goal.** An author can enter or edit a complete experiment without clicking an add button for every material, step, concept, or warning. Keep the Indonesian editor visually quiet and make batch operations available from the experiment list as well.

## 1. Batch editing inside one experiment

- [ ] Add a shared batch editor for ordered lists in `components/admin/experiment-form.tsx`. Each section offers **Tempel daftar**, **Tambah beberapa baris**, and a compact editable table with row selection. On a phone, show editable rows stacked and keep the same batch controls.
- [ ] Materials accept one item per line. Steps accept spreadsheet columns for title, optional detail, and optional flow label. Concepts accept title and explanation. Warnings accept hazard, prevention, and response. Provide copyable templates with visible headers. An explicit paste panel parses spreadsheet data into structured fields and handles quoted multiline cells.
- [ ] Show the number of rows and flag problems by row and field before applying. Default to **Tambahkan ke daftar**. Show the affected row count before a full replacement. Preserve the pasted order, allow existing keyboard and drag reorder, and support selected-row removal with undo. Treat pasted content as text and reuse Server Action validation and existing list limits.
- [ ] Apply a batch as one editor change. Update the real preview immediately and queue one draft save through the existing transactional save and revision checks. Edits to a published experiment remain pending until the author chooses to publish again.
- [ ] Acceptance. Paste 12 materials, eight steps, three concepts, and two warnings from a spreadsheet. Fix a flagged row, reorder two steps, and save once. Reload and compare the values, media references, and order. Repeat on mobile with stacked editing and keyboard controls.

## 2. Batch upload and assignment

- [ ] In the existing admin media flow, allow multi-file selection. Show a compact queue with an alt-text field and progress for each file. Use signed Cloudinary uploads and a bounded queue. Retry failed files individually and keep successfully uploaded files available.
- [ ] From the experiment editor, show the hero, step, and concept slots together for assignment. An author can map several existing or newly uploaded images to their destinations and apply all assignments together. Validate alt text and keep the existing slot-specific crops.
- [ ] Acceptance. Upload three files, leave one alt field blank, and simulate a failed upload. Complete the missing field and retry the failed file. Assign images to two steps and one concept, save once, and verify the public images and their alt text.

## 3. Batch work across experiments

- [ ] Add **Impor draf** to the experiment list. Use copyable spreadsheet tables for experiment metadata, materials, steps, concepts, and warnings. A shared experiment slug links the rows, and child row order defines display order. Preview the assembled experiments and flag unknown slugs, duplicate slugs, and invalid rows before import.
- [ ] Create drafts through the existing admin authorization and transactional save path. Report success or failure per experiment. Keep successful rows and let the author retry failures. Flag existing slugs during import and preserve the existing experiments.
- [ ] Add checkboxes to the experiment list and an explicit **Terbitkan pilihan** action. Show eligible drafts and inline reasons why others cannot publish. Retain per-experiment conflict checks, hazard validation, and public cache revalidation. Keep imported records in draft until the author requests publication.
- [ ] Acceptance. Import three experiments, fix one validation error, retry a failed save, and publish only selected valid drafts. Verify visibility on the field pages and confirm that an existing experiment with a matching slug retains its data.

## Verification

- [ ] Test paste parsing and row mapping, including blank lines, spreadsheet quotes, duplicate slugs, multiline cells, and list limits.
- [ ] Run `pnpm build`, `pnpm lint`, and `pnpm typecheck`. Verify the batch flows at 390px and 1440px, including keyboard use, visible errors, recovery after a failed upload, and the existing preview and publication flow.
