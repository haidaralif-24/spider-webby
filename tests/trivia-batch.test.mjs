import { deepEqual, equal, match } from "node:assert/strict";
import { test } from "node:test";
import { parseTriviaBatch, triviaBatchTemplate } from "../lib/trivia-batch.ts";

test("template accepts filled text from a document with numbered options", () => {
  const text = triviaBatchTemplate()
    .replace("Pertanyaan:", "Pertanyaan: Apa yang mengalir?")
    .replace("1.", "1. Air")
    .replace("2.", "2) Kertas")
    .replace("Jawaban benar:", "Jawaban benar: 2")
    .replace("Penjelasan:", "Penjelasan: Baca lagi.\nPerhatikan bendanya.")
    .replace("Tingkat:", "Tingkat: 2");
  const result = parseTriviaBatch("\uFEFF" + text.replaceAll("\n", "\r\n"));

  deepEqual(result.issues, []);
  equal(result.items.length, 1);
  deepEqual(result.items[0].value, {
    prompt: "Apa yang mengalir?",
    options: [{ label: "Air", is_correct: false }, { label: "Kertas", is_correct: true }],
    explanation: "Baca lagi.\nPerhatikan bendanya.",
    level: 2,
  });
});

test("reports the physical answer line and still parses adjacent valid blocks", () => {
  const a = "[Soal]\nPertanyaan: Satu?\nPilihan:\n1. A\n2. B\nJawaban benar: 3\nTingkat: 1";
  const b = "[Soal]\nPertanyaan: Dua?\nPilihan:\n1. C\n2. D\nJawaban benar: 1\nTingkat: 3";
  const result = parseTriviaBatch(a + "\n\n" + b);
  deepEqual(result.items[0].issues, [{ line: 6, reason: "invalidAnswer" }]);
  deepEqual(result.items[1].issues, []);
  equal(result.items[1].value.prompt, "Dua?");
  equal(result.items[1].source, b);
});

test("retains incomplete drafts and reports missing prompt or malformed option numbering", () => {
  const a = "[Soal]\nPertanyaan: Masih dikerjakan\nPilihan:\n1.\n2.\nJawaban benar:\nTingkat:";
  const result = parseTriviaBatch(a);
  deepEqual(result.items[0].issues, []);
  deepEqual(result.items[0].value.options, []);
  equal(result.items[0].value.level, 1);

  const b = parseTriviaBatch("[Soal]\nPilihan:\n1. A\n3. C\nTingkat: 7");
  deepEqual(b.items[0].issues, [
    { line: 4, reason: "invalidOption" },
    { line: 1, reason: "missingPrompt" },
    { line: 5, reason: "invalidLevel" },
  ]);
});

test("bounds parsing and leaves blank template blocks out", () => {
  match(triviaBatchTemplate(), /^\[Soal\]\nPertanyaan:/);
  equal(parseTriviaBatch(triviaBatchTemplate()).issues[0].reason, "empty");
  equal(parseTriviaBatch("salah\n[Soal]").issues[0].line, 1);
  equal(parseTriviaBatch("x".repeat(100_001)).issues[0].reason, "tooLarge");
  equal(parseTriviaBatch(Array(21).fill("[Soal]\nPertanyaan: Contoh").join("\n")).issues[0].reason, "tooMany");
});
