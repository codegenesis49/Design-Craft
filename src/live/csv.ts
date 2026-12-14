import type { Topic } from "./api";

export const TEMPLATE_HEADERS = [
  "topic_code",
  "type",
  "difficulty",
  "question",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "correct",
  "explanation",
  "code",
];

export const TEMPLATE =
  TEMPLATE_HEADERS.join(",") +
  "\n" +
  '1.3.1,multiple_choice,foundation,"Which device forwards data packets between different networks?",Switch,Router,Hub,Monitor,B,"A router forwards packets between networks using IP addresses.",\n' +
  '1.2,true_false,foundation,"1 kilobyte is 1000 bytes.",,,,,True,"OCR uses 1 KB = 1000 bytes.",\n';

// Small RFC 4180 style parser: quoted fields, doubled quotes, CRLF.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

export type ImportRow = {
  line: number;
  payload?: {
    topic_id: string;
    kind: "multiple_choice" | "true_false";
    difficulty: string;
    text: string;
    options: string[];
    correct: number;
    explanation: string;
    code: string;
  };
  error?: string;
  preview: string;
};

export function readImport(
  text: string,
  topics: Topic[],
  qualification: string,
): ImportRow[] {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const missing = ["topic_code", "question", "correct"].filter(
    (h) => !head.includes(h),
  );
  if (missing.length)
    return [
      {
        line: 1,
        error: "Missing column: " + missing.join(", ") + ". Use the template.",
        preview: "",
      },
    ];
  const col = (r: string[], name: string) =>
    (r[head.indexOf(name)] ?? "").trim();
  return rows.slice(1).map((r, i) => {
    const line = i + 2;
    const text = col(r, "question");
    const fail = (error: string): ImportRow => ({ line, error, preview: text });
    const topic = topics.find(
      (t) =>
        t.qualification_id === qualification && t.code === col(r, "topic_code"),
    );
    if (!topic)
      return fail(
        `Unknown topic code "${col(r, "topic_code")}" for this qualification.`,
      );
    const kind = (col(r, "type") || "multiple_choice")
      .toLowerCase()
      .replace(/[\s/-]+/g, "_");
    if (kind !== "multiple_choice" && kind !== "true_false")
      return fail("Type must be multiple_choice or true_false.");
    const difficulty = (col(r, "difficulty") || "foundation").toLowerCase();
    if (!["foundation", "intermediate", "higher"].includes(difficulty))
      return fail("Difficulty must be foundation, intermediate or higher.");
    if (text.length < 5) return fail("Question text is missing.");
    if (text.length > 500)
      return fail("Question text is longer than 500 characters.");
    const options =
      kind === "true_false"
        ? ["True", "False"]
        : ["option_a", "option_b", "option_c", "option_d"]
            .map((c) => col(r, c))
            .filter(Boolean);
    if (options.length < 2) return fail("Add at least two options.");
    if (options.some((o) => o.length > 200))
      return fail("An option is longer than 200 characters.");
    const answer = col(r, "correct").toLowerCase();
    let correct =
      kind === "true_false"
        ? ["true", "t", "a"].includes(answer)
          ? 0
          : ["false", "f", "b"].includes(answer)
            ? 1
            : -1
        : "abcd".indexOf(answer);
    if (answer.length !== 1 && kind === "multiple_choice") correct = -1;
    if (correct < 0 || correct >= options.length)
      return fail(
        kind === "true_false"
          ? "Correct must be True or False."
          : "Correct must be A, B, C or D and match a filled option.",
      );
    return {
      line,
      preview: text,
      payload: {
        topic_id: topic.id,
        kind,
        difficulty,
        text,
        options,
        correct,
        explanation: col(r, "explanation"),
        code: col(r, "code"),
      },
    };
  });
}
