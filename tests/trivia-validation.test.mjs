import assert from "node:assert/strict";
import test from "node:test";
import { triviaSchema } from "../lib/trivia-validation.ts";

const base = {
  id: null,
  expected_updated_at: null,
  experiment_id: null,
  prompt: "Apa yang terjadi saat es dipanaskan?",
  explanation: "Es mencair saat dipanaskan.",
  level: 1,
  status: "published",
  options: [{ label: "Mencair", is_correct: true }, { label: "Membeku", is_correct: false }],
};

test("a blank draft can be saved and completed later", () => {
  const result = triviaSchema.safeParse({ ...base, status: "draft", prompt: "", explanation: "", options: [] });
  assert.equal(result.success, true);
});

test("allows complete questions in both banks", () => {
  assert.equal(triviaSchema.safeParse(base).success, true);
  assert.equal(triviaSchema.safeParse({ ...base, experiment_id: "b035433f-5a5c-4b57-8be1-821838ac1fbd" }).success, true);
});

test("accepts known subject tags and supports older authoring payloads", () => {
  for (const field_slug of ["fisika", "kimia", "biologi", null]) {
    assert.equal(triviaSchema.parse({ ...base, field_slug }).field_slug, field_slug);
  }
  assert.equal(triviaSchema.parse(base).field_slug, undefined);
  assert.equal(triviaSchema.safeParse({ ...base, field_slug: "Fisika" }).success, false);
});

test("accepts whole non-negative rewards and keeps legacy payloads valid", () => {
  assert.equal(triviaSchema.parse({ ...base, xp_reward: 100, points_reward: 3 }).xp_reward, 100);
  assert.equal(triviaSchema.parse(base).points_reward, undefined);
  assert.equal(triviaSchema.safeParse({ ...base, xp_reward: -1 }).success, false);
  assert.equal(triviaSchema.safeParse({ ...base, points_reward: 1.5 }).success, false);
});

test("publishing needs a prompt, explanation, and two choices", () => {
  const result = triviaSchema.safeParse({ ...base, prompt: "  ", explanation: "", options: [base.options[0]] });
  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues.map(({ path }) => path.join(".")), ["prompt", "explanation", "options"]);
});

test("publishing rejects blank choices, duplicate labels, and invalid answer count", () => {
  const result = triviaSchema.safeParse({
    ...base,
    options: [
      { label: "Mencair", is_correct: false },
      { label: " mencair ", is_correct: false },
      { label: " ", is_correct: false },
    ],
  });
  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues.map(({ path }) => path.join(".")), ["options.1.label", "options.2.label", "options"]);
  assert.equal(triviaSchema.safeParse({
    ...base,
    options: base.options.map((option) => ({ ...option, is_correct: true })),
  }).success, false);
});

test("updates require a revision", () => {
  assert.equal(triviaSchema.safeParse({ ...base, id: "b035433f-5a5c-4b57-8be1-821838ac1fbd" }).success, false);
});
