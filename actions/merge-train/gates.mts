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
 * The boarding rules the merge train applies on top of its admission checks,
 * as pure functions: a release freeze, one fresh-context review per pull
 * request, and a size limit. Each rule is off until its input is set.
 *
 * Each function returns the sentence the train posts on the pull request, or
 * null when the rule lets the pull request board.
 */

/** A pull request that holds one of the rules, with a key that names the exact reason. */
export type Hold = Readonly<{
  /** Same key, same reasons: the train says it once per key. */
  key: string;
  reasons: readonly string[];
}>;

export const HOLD_MARKER = "kibi-merge-train-hold";

/** The comment the train posts on a held pull request, once per key. */
export function holdBody(hold: Hold, label: string): string {
  return [
    "Not boarding the merge train yet:",
    "",
    ...hold.reasons.map((reason) => `- ${reason}`),
    "",
    `It keeps the \`${label}\` label and boards by itself once this clears.`,
    "",
    `<!-- ${HOLD_MARKER} ${hold.key} -->`,
  ].join("\n");
}

/** Whether a comment is the train's note for this hold. */
export function isHoldNote(body: string, hold: Hold): boolean {
  return body.includes(`<!-- ${HOLD_MARKER} ${hold.key} -->`);
}

// --- Release freeze ---------------------------------------------------------

export type Freeze = Readonly<{ freezeAt: number; until: number }>;

export type FreezeFile =
  | { kind: "none" }
  | { kind: "window"; window: Freeze }
  | { kind: "invalid"; why: string };

const HOUR = 3_600_000;

/**
 * Reads the freeze announcement: `{"freezeAt": "<ISO time>", "until":
 * "<ISO time>"}`. `null` is no file, which is no freeze.
 */
export function parseFreeze(text: string | null): FreezeFile {
  if (text === null) return { kind: "none" };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: "invalid", why: "it is not JSON" };
  }
  const record = (
    typeof value === "object" && value !== null ? value : {}
  ) as Record<string, unknown>;
  const times = (["freezeAt", "until"] as const).map((name) => {
    const raw = record[name];
    return typeof raw === "string" && /^\d{4}-\d\d-\d\dT/.test(raw)
      ? Date.parse(raw)
      : Number.NaN;
  }) as [number, number];
  if (Number.isNaN(times[0]) || Number.isNaN(times[1]))
    return {
      kind: "invalid",
      why: 'it needs "freezeAt" and "until" as ISO 8601 times',
    };
  if (times[1] <= times[0])
    return { kind: "invalid", why: '"until" must be after "freezeAt"' };
  return { kind: "window", window: { freezeAt: times[0], until: times[1] } };
}

const iso = (time: number) => new Date(time).toISOString();

/**
 * The freeze's hold on a feature pull request: from `leadHours` before the
 * freeze until it ends. A malformed announcement holds every feature pull
 * request, so a typo cannot lift the freeze.
 */
export function freezeHold(
  file: FreezeFile,
  now: number,
  leadHours: number,
  exemptLabel: string,
): Hold | null {
  const how = `A pull request labelled \`${exemptLabel}\` (release work) is not held.`;
  if (file.kind === "none") return null;
  if (file.kind === "invalid")
    return {
      key: "freeze:invalid",
      reasons: [
        `The release freeze file cannot be read (${file.why}), so feature pull requests do not board until it is fixed. ${how}`,
      ],
    };
  const { freezeAt, until } = file.window;
  const start = freezeAt - leadHours * HOUR;
  if (now < start || now >= until) return null;
  return {
    key: `freeze:${iso(freezeAt)}:${iso(until)}`,
    reasons: [
      `A release freeze runs from ${iso(freezeAt)} to ${iso(until)}, and feature pull requests stop boarding ${leadHours} h before it, from ${iso(start)}. This pull request can board after ${iso(until)}. ${how}`,
    ],
  };
}

// --- Review -----------------------------------------------------------------

export type Review = Readonly<{ verdict: "pass" | "changes"; sha: string }>;

const REVIEW_LINE =
  /^Kibi review: (pass|changes) ([0-9a-f]{12,40})(?![0-9a-z])/;

/** The review a comment records, from its first line, or null. */
export function parseReview(body: string): Review | null {
  const match = REVIEW_LINE.exec(body);
  return match
    ? { verdict: match[1] as Review["verdict"], sha: match[2] as string }
    : null;
}

/** Who may record a review. */
export const REVIEW_ASSOCIATIONS: readonly string[] = [
  "OWNER",
  "MEMBER",
  "COLLABORATOR",
];

/** A test receipt file: the only content a refresh commit holds. */
export const RECEIPT_FILE = /^\.kb\/tests\/[^/]+\.md$/;

export function reviewHold(
  head: string,
  newest: "pass" | "changes" | null,
  brief: string,
): Hold | null {
  if (newest === "pass") return null;
  const where = brief === "" ? "" : ` Follow the reviewer brief in ${brief}.`;
  const short = head.slice(0, 12);
  return {
    key: `review:${newest ?? "none"}:${short}`,
    reasons: [
      newest === "changes"
        ? `The newest review of this head (${short}) asks for changes. Fix them and have the new head reviewed.${where}`
        : `It has no review of its current head (${short}). A reviewer with fresh context posts a comment whose first line is \`Kibi review: pass ${head}\` (or \`Kibi review: changes ${head}\`); later commits that only merge the base branch or refresh test receipts keep it.${where}`,
    ],
  };
}

// --- Size -------------------------------------------------------------------

export type ChangedFile = Readonly<{
  filename: string;
  additions: number;
  deletions: number;
}>;

/** A glob over paths: `**` crosses directories, `*` and `?` stay in one. */
export function globToRegExp(glob: string): RegExp {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index] as string;
    if (glob.startsWith("**/", index)) {
      source += "(?:.*/)?";
      index += 2;
    } else if (glob.startsWith("**", index)) {
      source += ".*";
      index += 1;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else source += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

export type Size = Readonly<{ lines: number; files: number }>;

/** Changed lines and files, leaving out generated and mechanical paths. */
export function sizeOf(
  files: readonly ChangedFile[],
  exclude: readonly RegExp[],
): Size {
  const counted = files.filter(
    (file) => !exclude.some((pattern) => pattern.test(file.filename)),
  );
  return {
    lines: counted.reduce(
      (sum, file) => sum + file.additions + file.deletions,
      0,
    ),
    files: counted.length,
  };
}

export function sizeHold(
  size: Size,
  maxLines: number,
  maxFiles: number,
  overrideLabel: string,
): Hold | null {
  const over = [
    maxLines > 0 && size.lines > maxLines
      ? `${size.lines} changed lines (the limit is ${maxLines})`
      : null,
    maxFiles > 0 && size.files > maxFiles
      ? `${size.files} changed files (the limit is ${maxFiles})`
      : null,
  ].filter((part) => part !== null);
  if (over.length === 0) return null;
  return {
    key: `size:${size.lines}:${size.files}`,
    reasons: [
      `It changes ${over.join(" and ")}, not counting generated or mechanical files (the size-exclude paths). Split it into smaller pull requests, or add the \`${overrideLabel}\` label if it cannot be split.`,
    ],
  };
}
