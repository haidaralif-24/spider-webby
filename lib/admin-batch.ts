import id from "../messages/id.json" with { type: "json" };

export const batchLimits = {
  materials: 20,
  steps: 20,
  concepts: 10,
  hazards: 20,
} as const;

export type BatchSection = keyof typeof batchLimits;
export type BatchRows = {
  materials: { label: string }[];
  steps: { title: string; body: string; flow_label: string }[];
  concepts: { title: string; body: string }[];
  hazards: { hazard: string; prevention: string; response: string }[];
};

export type BatchIssueCode =
  | "format"
  | "missing"
  | "length"
  | "count"
  | "empty"
  | "unknownSection"
  | "duplicateSection"
  | "tooLarge";

export type BatchIssue = {
  code: BatchIssueCode;
  line: number;
  section?: BatchSection;
  field?: string;
  limit?: number;
};

const format = id.adminBatchFormat;
const sections: BatchSection[] = ["materials", "steps", "concepts", "hazards"];
const fields = {
  materials: [{ label: format.label, limit: 120, required: true }],
  steps: [
    { label: format.stepTitle, limit: 120, required: true },
    { label: format.stepBody, limit: 2000, required: false },
    { label: format.flowLabel, limit: 40, required: false },
  ],
  concepts: [
    { label: format.conceptTitle, limit: 120, required: true },
    { label: format.conceptBody, limit: 2000, required: true },
  ],
  hazards: [
    { label: format.hazard, limit: 500, required: true },
    { label: format.prevention, limit: 500, required: true },
    { label: format.response, limit: 500, required: true },
  ],
};
const maxInputLength = 200_000;

export function batchTemplate(section?: BatchSection): string {
  return (section ? [section] : sections).map((name) => {
    const header = `[${format[name]}]`;
    if (name === "materials") return [header, "-", "-"].join("\n");
    const row = fields[name].map(({ label }) => `${label}:`).join("\n");
    return [header, row, "---", row].join("\n");
  }).join("\n\n");
}

type SourceRow = { line: number; cells: string[] };
type SectionBlock = { section: BatchSection; start: number; lines: string[] };

const normalized = (value: string) => value.trim().toLowerCase();
const oneLine = (line: string) => line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "").trim();

function startsWithLabel(section: BatchSection, line: string): boolean {
  return section !== "materials" && fields[section].some(({ label }) =>
    normalized(oneLine(line)).startsWith(normalized(label) + ":")
  );
}

function splitSections(input: string, section: BatchSection | undefined, issues: BatchIssue[]): SectionBlock[] {
  const lines = input.split("\n");
  const blocks: SectionBlock[] = [];
  const seen = new Set<BatchSection>();
  let block: SectionBlock | undefined;
  let quoted = false;
  let labelled: boolean | undefined;

  if (section && !/^\[.*\]$/.test(lines.find((line) => line.trim())?.trim() ?? "")) {
    return [{ section, start: 1, lines }];
  }

  lines.forEach((line, index) => {
    const heading = !quoted ? /^\[([^\]]+)\]$/.exec(line.trim()) : null;
    if (heading) {
      const key = sections.find((name) => normalized(format[name]) === normalized(heading[1]));
      labelled = undefined;
      if (!key || (section && section !== key)) {
        issues.push({ code: "unknownSection", line: index + 1 });
        block = undefined;
      } else if (seen.has(key)) {
        issues.push({ code: "duplicateSection", section: key, line: index + 1 });
        block = undefined;
      } else {
        seen.add(key);
        block = { section: key, start: index + 2, lines: [] };
        blocks.push(block);
      }
      return;
    }
    if (block) {
      block.lines.push(line);
      if (labelled === undefined && line.trim()) labelled = startsWithLabel(block.section, line);
      if (!labelled && (quoted || /(?:^|\t)"/.test(line))) {
        const quotes = line.match(/"/g)?.length ?? 0;
        if (quotes % 2) quoted = !quoted;
      }
    } else if (line.trim() && issues.length === 0) {
      issues.push({ code: "format", line: index + 1 });
    }
  });
  return blocks;
}

function readTsv(block: SectionBlock, issues: BatchIssue[]): SourceRow[] {
  const rows: SourceRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let line = block.start;
  let rowLine = line;
  let state: "plain" | "quoted" | "closed" = "plain";
  const source = block.lines.join("\n") + "\n";

  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (state === "quoted") {
      if (char === '"' && source[index + 1] === '"') {
        cell += char;
        index++;
      } else if (char === '"') {
        state = "closed";
      } else {
        cell += char;
      }
    } else if (char === "\t" || char === "\n") {
      cells.push(cell);
      cell = "";
      state = "plain";
      if (char === "\n") {
        rows.push({ line: rowLine, cells });
        cells = [];
        rowLine = line + 1;
      }
    } else if (state === "closed") {
      issues.push({ code: "format", section: block.section, line });
      return rows;
    } else if (char === '"' && cell === "") {
      state = "quoted";
    } else {
      cell += char;
    }
    if (char === "\n") line++;
  }
  if (state === "quoted") issues.push({ code: "format", section: block.section, line: rowLine });
  return rows;
}

function readLabelled(block: SectionBlock, issues: BatchIssue[]): SourceRow[] {
  const labels = fields[block.section].map(({ label }) => normalized(label));
  const rows: SourceRow[] = [];
  let row: SourceRow = { line: block.start, cells: [] };
  let currentField = -1;

  block.lines.forEach((line, offset) => {
    if (line.trim() === "---") {
      rows.push(row);
      row = { line: block.start + offset + 1, cells: [] };
      currentField = -1;
      return;
    }
    const marker = /^([^:]+):(.*)$/.exec(oneLine(line));
    const nextField = marker ? labels.indexOf(normalized(marker[1])) : -1;
    if (marker && nextField >= 0) {
      if (!row.cells.length) row.line = block.start + offset;
      if (row.cells[nextField] !== undefined) {
        issues.push({ code: "format", section: block.section, field: marker[1], line: block.start + offset });
        return;
      }
      row.cells[nextField] = marker[2].trim();
      currentField = nextField;
    } else if (currentField >= 0) {
      row.cells[currentField] += "\n" + line;
    } else if (line.trim()) {
      issues.push({ code: "format", section: block.section, line: block.start + offset });
    }
  });
  rows.push(row);
  return rows;
}

function sourceRows(block: SectionBlock, issues: BatchIssue[]): SourceRow[] {
  const first = block.lines.find((line) => line.trim())?.trim() ?? "";
  if (startsWithLabel(block.section, first)) {
    return readLabelled(block, issues);
  }
  if (first.startsWith('"') || block.lines.some((line) => line.includes("\t"))) {
    const rows = readTsv(block, issues).filter(({ cells }) => cells.some((cell) => cell.trim()));
    const firstRow = rows[0]?.cells;
    if (firstRow?.length === fields[block.section].length &&
      fields[block.section].every(({ label }, index) => normalized(firstRow[index]) === normalized(label))) {
      rows.shift();
    }
    return rows;
  }
  if (block.section === "materials") {
    return block.lines.map((line, index) => ({
      line: block.start + index,
      cells: [line.trim() === "-" ? "" : oneLine(line)],
    }));
  }
  return readLabelled(block, issues);
}

function addRow(rows: BatchRows, section: BatchSection, cells: string[]) {
  const [first = "", second = "", third = ""] = cells;
  switch (section) {
    case "materials":
      rows.materials.push({ label: first });
      break;
    case "steps":
      rows.steps.push({ title: first, body: second, flow_label: third });
      break;
    case "concepts":
      rows.concepts.push({ title: first, body: second });
      break;
    case "hazards":
      rows.hazards.push({ hazard: first, prevention: second, response: third });
      break;
  }
}

export function parseBatch(input: string, section?: BatchSection): { rows: BatchRows; issues: BatchIssue[] } {
  const rows: BatchRows = { materials: [], steps: [], concepts: [], hazards: [] };
  const issues: BatchIssue[] = [];
  if (input.length > maxInputLength) {
    return { rows, issues: [{ code: "tooLarge", line: 1, limit: maxInputLength }] };
  }

  const normalizedInput = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (const block of splitSections(normalizedInput, section, issues)) {
    const name = block.section;
    const columns = fields[name];
    for (const row of sourceRows(block, issues)) {
      const cells = row.cells.map((cell) => cell?.trim() ?? "");
      if (!cells.some(Boolean)) continue;
      if (cells.length > columns.length) {
        issues.push({ code: "format", section: name, line: row.line });
        continue;
      }
      if (rows[name].length === batchLimits[name]) {
        issues.push({ code: "count", section: name, line: row.line, limit: batchLimits[name] });
        break;
      }
      columns.forEach(({ label, limit, required }, index) => {
        const value = cells[index] ?? "";
        if (required && !value) {
          issues.push({ code: "missing", section: name, line: row.line, field: label });
        } else if (value.length > limit) {
          issues.push({ code: "length", section: name, line: row.line, field: label, limit });
        }
      });
      addRow(rows, name, cells);
    }
  }
  if (!issues.length && sections.every((name) => rows[name].length === 0)) {
    issues.push({ code: "empty", section, line: 1 });
  }
  return { rows, issues };
}
