import { z } from "zod";
import id from "../messages/id.json" with { type: "json" };

const copy = id.admin.triviaValidation;
const invalid = { error: id.admin.formInvalid };

export const triviaLevels = [1, 2, 3] as const;
export const maxTriviaReward = 1_000_000;
export const triviaSubjects = z.enum(["fisika", "kimia", "biologi"] satisfies (keyof typeof id.field)[]);
export const triviaLimits = { prompt: 250, explanation: 1000, label: 120, options: 8 } as const;

export const triviaRevisionSchema = z.iso.datetime({ ...invalid, offset: true });

export const triviaSchema = z.object({
  id: z.uuid(invalid).nullable(),
  import_key: z.string(invalid).regex(/^[a-f0-9]{64}$/, invalid).optional(),
  expected_updated_at: triviaRevisionSchema.nullable(),
  experiment_id: z.uuid(invalid).nullable(),
  field_slug: triviaSubjects.nullable().optional(),
  prompt: z.string(invalid).trim().max(triviaLimits.prompt, copy.maxLength),
  explanation: z.string(invalid).trim().max(triviaLimits.explanation, copy.maxLength),
  level: z.literal(triviaLevels, invalid),
  xp_reward: z.number(invalid).int(invalid).min(0, invalid).max(maxTriviaReward, invalid).optional(),
  points_reward: z.number(invalid).int(invalid).min(0, invalid).max(maxTriviaReward, invalid).optional(),
  status: z.enum(["draft", "published"], invalid),
  options: z.array(z.object({
    label: z.string(invalid).trim().max(triviaLimits.label, copy.maxLength),
    is_correct: z.boolean(invalid),
  })).max(triviaLimits.options, copy.optionsLimit),
}).superRefine((question, context) => {
  function issue(path: (string | number)[], message: string) {
    context.addIssue({ code: "custom", path, message });
  }

  if (question.id !== null && question.expected_updated_at === null) {
    issue(["expected_updated_at"], copy.saveConflict);
  }

  if (question.import_key && (question.id !== null || question.status !== "draft")) {
    issue(["import_key"], copy.saveConflict);
  }

  const correctCount = question.options.filter(({ is_correct }) => is_correct).length;
  if (question.status === "draft") {
    if (correctCount > 1) issue(["options"], copy.oneCorrect);
    return;
  }

  if (!question.prompt) issue(["prompt"], copy.promptRequired);
  if (!question.explanation) issue(["explanation"], copy.explanationRequired);
  if (question.options.length < 2) issue(["options"], copy.optionsMinimum);

  const labels = new Set<string>();
  question.options.forEach(({ label }, index) => {
    const folded = label.toLowerCase();
    if (!folded) {
      issue(["options", index, "label"], copy.labelRequired);
    } else if (labels.has(folded)) {
      issue(["options", index, "label"], copy.labelDuplicate);
    }
    labels.add(folded);
  });

  if (correctCount !== 1) issue(["options"], copy.oneCorrect);
});

export type TriviaInput = z.input<typeof triviaSchema>;
export type TriviaLevel = typeof triviaLevels[number];
export type TriviaOption = TriviaInput["options"][number];
