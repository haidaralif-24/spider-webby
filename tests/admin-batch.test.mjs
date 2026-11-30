import { deepEqual, equal, match } from "node:assert/strict";
import { test } from "node:test";
import { batchTemplate, parseBatch } from "../lib/admin-batch.ts";

test("copies a plain-text template and parses all of its filled sections", () => {
  const draft = batchTemplate()
    .replace("[Bahan]", "[Bahan]\n- Botol\n- Air")
    .replace("Judul langkah:", "Judul langkah: Isi botol")
    .replace("Rincian:", "Rincian: Tuang air.\nLakukan perlahan.")
    .replace("Label alur:", "Label alur: Isi botol")
    .replace("Judul konsep:", "Judul konsep: Tekanan")
    .replace("Penjelasan:", "Penjelasan: Tekanan berubah.")
    .replace("Bahaya:", "Bahaya: Air tumpah.")
    .replace("Pencegahan:", "Pencegahan: Pakai baki.")
    .replace("Tindakan:", "Tindakan: Lap lantai.");
  const result = parseBatch(draft.replaceAll("\n", "\r\n"));
  deepEqual(result.issues, []);
  deepEqual(result.rows, {
    materials: [{ label: "Botol" }, { label: "Air" }],
    steps: [{ title: "Isi botol", body: "Tuang air.\nLakukan perlahan.", flow_label: "Isi botol" }],
    concepts: [{ title: "Tekanan", body: "Tekanan berubah." }],
    hazards: [{ hazard: "Air tumpah.", prevention: "Pakai baki.", response: "Lap lantai." }],
  });
});

test("recognizes TSV headers plus empty cells, quotes, and multiline cells", () => {
  const input = 'Judul langkah\tRincian\tLabel alur\nIsi\t"Tuang air.\nJangan disebut ""panas""."\t\nSelesai\t\t';
  const result = parseBatch(input, "steps");
  deepEqual(result.issues, []);
  deepEqual(result.rows.steps, [
    { title: "Isi", body: 'Tuang air.\nJangan disebut "panas".', flow_label: "" },
    { title: "Selesai", body: "", flow_label: "" },
  ]);
});

test("preserves heading-like text inside quoted spreadsheet cells", () => {
  const result = parseBatch('[Bahan]\n"Air\n[Langkah]"\n[Langkah]\nJudul langkah: Isi');
  deepEqual(result.issues, []);
  deepEqual(result.rows.materials, [{ label: "Air\n[Langkah]" }]);
  equal(result.rows.steps[0].title, "Isi");
});

test("accepts quoted prose in a labelled section before another section", () => {
  const result = parseBatch('[Langkah]\nJudul langkah: Isi\nRincian: Aduk\n"Kata\n[Konsep]\nJudul konsep: Air\nPenjelasan: Cairan');
  deepEqual(result.issues, []);
  equal(result.rows.steps[0].body, 'Aduk\n"Kata');
  equal(result.rows.concepts[0].title, "Air");
});

test("copies a step template with clear repeatable separators", () => {
  match(batchTemplate("steps"), /Rincian:\nLabel alur:\n---\nJudul langkah:/);
  const result = parseBatch("Judul langkah: Isi\n---\nJudul langkah: Aduk", "steps");
  deepEqual(result.issues, []);
  deepEqual(result.rows.steps.map(({ title }) => title), ["Isi", "Aduk"]);
});

test("flags invalid headings, duplicate sections, unsafe replacements, and malformed rows", () => {
  equal(parseBatch("[Material]\nAir").issues[0].code, "unknownSection");
  equal(parseBatch("[Bahan]\nAir\n[Bahan]\nBotol").issues[0].code, "duplicateSection");
  equal(parseBatch("[Langkah]\nJudul langkah: Aduk", "materials").issues[0].code, "unknownSection");
  equal(parseBatch('Satu\t"Dua\nTiga', "steps").issues[0].code, "format");
  equal(parseBatch("Rincian: Isi gelas", "steps").issues[0].code, "missing");
  equal(parseBatch("Judul: " + "a".repeat(200), "materials").issues[0].code, "length");
});

test("counts physical source lines and reports list limits", () => {
  const result = parseBatch("[Bahan]\n\n" + Array.from({ length: 21 }, (_, i) => `Barang ${i}`).join("\n"));
  deepEqual(result.issues, [{ code: "count", section: "materials", line: 23, limit: 20 }]);
  equal(parseBatch(batchTemplate()).issues[0].code, "empty");
});
