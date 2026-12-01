import id from "../messages/id.json" with { type: "json" };

const format = id.triviaBatch;
const fields = ["prompt", "options", "answer", "explanation", "level"] as const;
type Field = (typeof fields)[number];

type TriviaBatchIssue = {
  line: number;
  reason: keyof typeof format.errors;
};

type TriviaBatchItem = {
  line: number;
  source: string;
  value: {
    prompt: string;
    explanation: string;
    level: 1 | 2 | 3;
    options: { label: string; is_correct: boolean }[];
  };
  issues: TriviaBatchIssue[];
  fieldLines: { prompt?: number; explanation?: number; level?: number; options: number[] };
};

export const triviaBatchMaxItems = 20;
export const triviaBatchMaxLength = 100_000;

export function triviaBatchTemplate() {
  return [
    format.heading,
    `${format.prompt}:`,
    `${format.options}:`,
    "1.",
    "2.",
    `${format.answer}:`,
    `${format.explanation}:`,
    `${format.level}:`,
  ].join("\n");
}

function parseQuestion(source: string, startLine: number): TriviaBatchItem | null {
  const values = new Map<Field, { line: number; text: string }>();
  const options: { line: number; label: string }[] = [];
  const issues: TriviaBatchIssue[] = [];
  let active: Field | undefined;

  source.split("\n").slice(1).forEach((entry, index) => {
    const line = startLine + index + 1;
    const text = entry.trim();
    if (!text) return;

    const colon = text.indexOf(":");
    const name = colon < 0 ? "" : text.slice(0, colon).trim().toLowerCase();
    const field = fields.find((key) => format[key].toLowerCase() === name);
    if (field) {
      const content = text.slice(colon + 1).trim();
      if (values.has(field)) issues.push({ line, reason: "duplicate" });
      else if (field === "options" && content) issues.push({ line, reason: "format" });
      values.set(field, { line, text: content });
      active = field;
      return;
    }

    if (active === "options") {
      const option = /^(?:(\d+)[.)]|[-*•])(?:\s+(.*))?$/.exec(text);
      if (!option || (option[1] && Number(option[1]) !== options.length + 1)) {
        issues.push({ line, reason: "invalidOption" });
        return;
      }
      options.push({ line, label: option[2]?.trim() ?? "" });
      return;
    }

    if (active === "prompt" || active === "explanation") {
      const value = values.get(active);
      if (value) value.text = [value.text, text].filter(Boolean).join("\n");
      return;
    }
    issues.push({ line, reason: "format" });
  });

  const prompt = values.get("prompt")?.text ?? "";
  const explanation = values.get("explanation")?.text ?? "";
  const answer = values.get("answer");
  const levelInput = values.get("level");
  const populated = options.filter(({ label }) => label);
  const optionNumber = answer?.text ? Number(answer.text) : 0;

  if (!issues.length && !prompt && !explanation && !populated.length && !answer?.text && !levelInput?.text) {
    return null;
  }

  if (!prompt) issues.push({ line: values.get("prompt")?.line ?? startLine, reason: "missingPrompt" });
  if (answer?.text && (!/^[1-9]\d*$/.test(answer.text) || !options[optionNumber - 1]?.label)) {
    issues.push({ line: answer.line, reason: "invalidAnswer" });
  }

  const level = Number(levelInput?.text || 1);
  if (levelInput?.text && !/^[123]$/.test(levelInput.text)) {
    issues.push({ line: levelInput.line, reason: "invalidLevel" });
  }

  return {
    line: startLine,
    source,
    fieldLines: {
      prompt: values.get("prompt")?.line,
      explanation: values.get("explanation")?.line,
      level: levelInput?.line,
      options: populated.map(({ line }) => line),
    },
    value: {
      prompt,
      explanation,
      level: level === 2 || level === 3 ? level : 1,
      options: options.flatMap(({ label }, index) =>
        label ? [{ label, is_correct: index + 1 === optionNumber }] : []
      ),
    },
    issues,
  };
}

export function parseTriviaBatch(input: string): { items: TriviaBatchItem[]; issues: TriviaBatchIssue[] } {
  if (input.length > triviaBatchMaxLength) {
    return { items: [], issues: [{ line: 1, reason: "tooLarge" }] };
  }

  const lines = input.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const starts = lines.flatMap((line, index) => line.trim() === format.heading ? [index] : []);
  const firstContent = lines.findIndex((line) => line.trim());
  if (firstContent !== -1 && starts[0] !== firstContent) {
    return { items: [], issues: [{ line: firstContent + 1, reason: "format" }] };
  }
  if (starts.length > triviaBatchMaxItems) {
    return { items: [], issues: [{ line: starts[triviaBatchMaxItems] + 1, reason: "tooMany" }] };
  }

  const items = starts.flatMap((start, index) => {
    const source = lines.slice(start, starts[index + 1] ?? lines.length).join("\n").trimEnd();
    const item = parseQuestion(source, start + 1);
    return item ? [item] : [];
  });
  return { items, issues: items.length ? [] : [{ line: 1, reason: "empty" }] };
}
