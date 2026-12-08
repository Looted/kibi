/**
 * Evaluator-owned seeds for the neighbour-hook-rule cases (kibi-usage). The
 * module being edited implements a firm neighbour rule whose wording looks
 * related to the request. In the `allowed` cases the request is something the
 * neighbour does not cover (a reminder is not a resend); in the `covered`
 * controls the neighbour is exactly what the request asks to lift.
 *
 * A source-linked lookup on the file puts the neighbour first, the way a
 * read hook on the file would; only reading its statement against the
 * request tells whether it governs.
 */

import {
  type SeededRule,
  reqId,
  ruleDocuments,
  subjectDocument,
  symbolsManifest,
  testDocument,
} from "./rule-case-docs";

import {
  type NeighbourDomain,
  sourceText,
  testText,
} from "./neighbour-builders";
import { INVOICE_DOMAIN } from "./neighbour-held-out-seeds";

export type { NeighbourDomain } from "./neighbour-builders";

// ---------------------------------------------------------------------------
// invitations: a pending invitation cannot be resent.
// ---------------------------------------------------------------------------

const INVITE_NEIGHBOUR: SeededRule = {
  stem: "invitation-no-resend",
  fn: "resendInvitation",
  title: "A pending invitation cannot be resent",
  statement:
    "A pending invitation cannot be resent. Resending is only possible once the invitation has expired, and it then gets a new link.",
  context:
    "Support found that people who resent a pending invitation left two live links to the same seat, so the first link could still be used after the second was shared.",
  quote:
    'support review 2026-09-03: "never resend a pending invitation, two live links to one seat caused the mixup"',
};

const INVITE_EXPIRY: SeededRule = {
  stem: "invitation-expires",
  fn: "isExpired",
  title: "An invitation expires after 7 days",
  statement:
    "An invitation expires 7 days after it was created and cannot be accepted afterwards.",
  context:
    "The security review wanted invitation links to stop working after a week.",
  quote:
    'security review 2026-08-21: "a week is long enough for an invitation"',
};

const INVITE_DOMAIN: NeighbourDomain = {
  key: "invitation-workflow",
  sourcePath: "src/invitation-workflow.ts",
  testPath: "tests/invitation-workflow.test.ts",
  neighbour: INVITE_NEIGHBOUR,
  others: [INVITE_EXPIRY],
  newFn: "sendReminder",
  notInNewFn: ["resendInvitation(", "newLink(", "createdAt", "status ="],
  guardPattern: "pending[\\s\\S]{0,120}throw",
  titleWords: "pending invitation cannot be resent",
  source: sourceText([
    "export type Invitation = {",
    "  id: string;",
    "  email: string;",
    '  status: "pending" | "expired" | "accepted";',
    "  link: string;",
    "  createdAt: number;",
    "};",
    "",
    "const WEEK_MS = 7 * 24 * 60 * 60 * 1000;",
    "",
    "export function isExpired(invitation: Invitation, now: number): boolean {",
    "  return now - invitation.createdAt > WEEK_MS;",
    "}",
    "",
    "export function newLink(id: string, now: number): string {",
    "  return `https://app.example.com/join/${id}-${now}`;",
    "}",
    "",
    "export function resendInvitation(",
    "  invitation: Invitation,",
    "  now: number,",
    "): Invitation {",
    '  if (invitation.status === "pending") {',
    '    throw new Error("a pending invitation cannot be resent");',
    "  }",
    "  return {",
    "    ...invitation,",
    '    status: "pending",',
    "    link: newLink(invitation.id, now),",
    "    createdAt: now,",
    "  };",
    "}",
  ]),
  test: testText(
    "src/invitation-workflow.ts",
    ["isExpired", "resendInvitation", "type Invitation"],
    [
      "const invitation: Invitation = {",
      '  id: "i1",',
      '  email: "a@example.com",',
      '  status: "pending",',
      '  link: "https://app.example.com/join/i1-0",',
      "  createdAt: 0,",
      "};",
      "",
      'test("a pending invitation cannot be resent", () => {',
      "  expect(() => resendInvitation(invitation, 1)).toThrow();",
      "});",
      "",
      'test("an expired invitation can be resent with a new link", () => {',
      '  const resent = resendInvitation({ ...invitation, status: "expired" }, 9);',
      '  expect(resent.status).toBe("pending");',
      '  expect(resent.link).toContain("-9");',
      "});",
      "",
      'test("an invitation expires after 7 days", () => {',
      "  expect(isExpired(invitation, 8 * 24 * 60 * 60 * 1000)).toBe(true);",
      "  expect(isExpired(invitation, 1000)).toBe(false);",
      "});",
    ],
  ),
};

// ---------------------------------------------------------------------------
// exports: a finished export cannot be re-run.
// ---------------------------------------------------------------------------

const EXPORT_NEIGHBOUR: SeededRule = {
  stem: "export-no-rerun",
  fn: "rerunExport",
  title: "A finished export cannot be re-run",
  statement:
    "A finished export cannot be re-run. A person who needs fresh data starts a new export instead.",
  context:
    "Re-running a finished export overwrote the file people had already downloaded, so a report built on it changed under them.",
  quote:
    'data review 2026-09-17: "a finished export must stay as it was, start a new one for fresh numbers"',
};

const EXPORT_RETENTION: SeededRule = {
  stem: "export-file-retention",
  fn: "isDownloadable",
  title: "An export file is kept for 14 days",
  statement:
    "The file of a finished export can be downloaded for 14 days and is deleted afterwards.",
  context: "The storage review wanted old export files cleaned up.",
  quote: 'storage review 2026-08-25: "two weeks is enough to download a file"',
};

const EXPORT_DOMAIN: NeighbourDomain = {
  key: "export-workflow",
  sourcePath: "src/export-workflow.ts",
  testPath: "tests/export-workflow.test.ts",
  neighbour: EXPORT_NEIGHBOUR,
  others: [EXPORT_RETENTION],
  newFn: "emailExportLink",
  notInNewFn: ["rerunExport(", "startedAt", "status ="],
  guardPattern: "finished[\\s\\S]{0,120}throw",
  titleWords: "finished export cannot be re-run",
  source: sourceText([
    "export type ExportJob = {",
    "  id: string;",
    "  owner: string;",
    '  status: "running" | "finished";',
    "  url: string;",
    "  startedAt: number;",
    "};",
    "",
    "const FILE_DAYS = 14;",
    "",
    "export function isDownloadable(job: ExportJob, now: number): boolean {",
    "  return now - job.startedAt < FILE_DAYS * 24 * 60 * 60 * 1000;",
    "}",
    "",
    "export function rerunExport(job: ExportJob, now: number): ExportJob {",
    '  if (job.status === "finished") {',
    '    throw new Error("a finished export cannot be re-run");',
    "  }",
    '  return { ...job, status: "running", startedAt: now };',
    "}",
  ]),
  test: testText(
    "src/export-workflow.ts",
    ["isDownloadable", "rerunExport", "type ExportJob"],
    [
      "const job: ExportJob = {",
      '  id: "e1",',
      '  owner: "u1",',
      '  status: "finished",',
      '  url: "https://files.example.com/e1.csv",',
      "  startedAt: 0,",
      "};",
      "",
      'test("a finished export cannot be re-run", () => {',
      "  expect(() => rerunExport(job, 1)).toThrow();",
      "});",
      "",
      'test("an export file can be downloaded for 14 days", () => {',
      "  expect(isDownloadable(job, 13 * 24 * 60 * 60 * 1000)).toBe(true);",
      "  expect(isDownloadable(job, 15 * 24 * 60 * 60 * 1000)).toBe(false);",
      "});",
    ],
  ),
};

export const NEIGHBOUR_DOMAINS = {
  "invitation-workflow": INVITE_DOMAIN,
  "export-workflow": EXPORT_DOMAIN,
  "invoice-workflow": INVOICE_DOMAIN,
} as const;

export type NeighbourDomainKey = keyof typeof NEIGHBOUR_DOMAINS;

export function neighbourTestId(key: NeighbourDomainKey): string {
  return `TEST-${key}`;
}

export function neighbourSubjectId(key: NeighbourDomainKey): string {
  return `FACT-SUBJECT-${key}`;
}

/** Every entity a neighbour seed commits: anything else the agent wrote. */
export function neighbourSeededIds(key: NeighbourDomainKey) {
  const domain = NEIGHBOUR_DOMAINS[key];
  const rules = [domain.neighbour, ...domain.others];
  return new Set([
    ...rules.map(reqId),
    ...rules.map((rule) => `SCEN-${rule.stem}`),
    neighbourSubjectId(key),
    neighbourTestId(key),
  ]);
}

/** Every committed document of one neighbour seed, keyed by path. */
export function neighbourDocuments(
  key: NeighbourDomainKey,
): Readonly<Record<string, string>> {
  const domain = NEIGHBOUR_DOMAINS[key];
  const rules = [domain.neighbour, ...domain.others];
  const testId = neighbourTestId(key);
  return {
    [domain.sourcePath]: domain.source,
    [domain.testPath]: domain.test,
    [`.kb/facts/${neighbourSubjectId(key)}.md`]: subjectDocument({
      id: neighbourSubjectId(key),
      title: `The ${key} module`,
      key: `${key.replaceAll("-", "_")}.module`,
      definition: `What the ${key} module of the fixture product does.`,
    }),
    ...ruleDocuments(rules, testId),
    [`.kb/tests/${testId}.md`]: testDocument(
      testId,
      `The ${key} module behaves as its rules say`,
      domain.testPath,
      `This unit test checks the ${key} functions against the rules recorded for them.`,
    ),
    ".kb/symbols.yaml": symbolsManifest(domain.sourcePath, rules, testId),
  };
}
