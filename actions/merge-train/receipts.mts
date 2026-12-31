/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * The `proof_receipts:` block of a test's knowledge file. Proving a test
 * rewrites it, so two branches that prove the same test conflict in it even
 * when neither changed the test. These helpers tell such a conflict apart from
 * one in the rest of the file.
 *
 * A test file is Markdown with YAML front matter between a first line `---`
 * and the next one. The block is the `proof_receipts:` line at column 0 and
 * every following line that is empty or starts with a space or `-`.
 */

type Parts = Readonly<{
  lines: string[];
  /** Index of the closing `---`, or -1 without front matter. */
  end: number;
  /** The block is lines[from, to); both are -1 when there is none. */
  from: number;
  to: number;
}>;

function parts(text: string): Parts {
  const lines = text.split("\n");
  const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const from = lines.findIndex(
    (line, index) => index < end && line.startsWith("proof_receipts:"),
  );
  if (from === -1) return { lines, end, from, to: -1 };
  let to = from + 1;
  while (to < end && /^(?:$|[ -])/.test(lines[to] as string)) to += 1;
  return { lines, end, from, to };
}

/** The text without its receipt block; unchanged when there is none. */
export function withoutReceipts(text: string): string {
  const { lines, from, to } = parts(text);
  if (from === -1) return text;
  return [...lines.slice(0, from), ...lines.slice(to)].join("\n");
}

/**
 * `target` with its receipt block replaced by `source`'s: removed when
 * `source` has none, added before the closing `---` when `target` has none.
 */
export function withReceiptsOf(target: string, source: string): string {
  const from = parts(source);
  const block = from.from === -1 ? [] : from.lines.slice(from.from, from.to);
  const into = parts(target);
  if (into.end === -1) return target;
  const start = into.from === -1 ? into.end : into.from;
  const stop = into.from === -1 ? into.end : into.to;
  return [
    ...into.lines.slice(0, start),
    ...block,
    ...into.lines.slice(stop),
  ].join("\n");
}

/**
 * The content that settles a conflict in a test file by keeping the base
 * branch's receipts, or null when the two sides differ in more than receipts.
 * `ours` is the pull request's version, `theirs` the base branch's and `base`
 * the merge base's (null when the file is new on both sides). Nothing outside
 * the receipts is merged: one side must have left it alone, or both agree.
 */
export function resolveReceiptConflict(
  base: string | null,
  ours: string,
  theirs: string,
): string | null {
  const mine = withoutReceipts(ours);
  const other = withoutReceipts(theirs);
  if (base === null) return mine === other ? theirs : null;
  const before = withoutReceipts(base);
  if (mine === before) return theirs;
  if (other === before || other === mine) return withReceiptsOf(ours, theirs);
  return null;
}
