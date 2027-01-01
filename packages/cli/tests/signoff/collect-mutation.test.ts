/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ASSUMPTION_VERSION,
  assumptionPath,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  type CodeContradiction,
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  collectChangeDecisions,
  collectDecisions,
  collectSignoffQuestions,
  collectSignoffSummary,
  conflictRef,
  loadAffectedForScope,
  parseSignoffQuestionsInput,
  requirementStatement,
  signoffLevel,
} from "../../src/signoff/collect.js";
import { writeDecisionApprovals } from "../../src/signoff/decision-approvals.js";
import type { SignoffProof } from "../../src/signoff/model.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

const NOW = new Date("2026-10-22T09:00:00.000Z");
const now = () => NOW;

function workspace(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-signoff-collect-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function repo(): { root: string; git: (...args: string[]) => string } {
  const root = workspace();
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  return { root, git };
}

function write(root: string, file: string, content: string): void {
  const absolute = path.join(root, file);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

function requirement(
  id: string,
  statement: string,
  extra: Record<string, unknown> = {},
): string {
  const fields: Record<string, unknown> = {
    id,
    title: `${id} title`,
    status: "open",
    semantic_text: statement,
    ...extra,
  };
  const frontmatter = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");
  return `---\n${frontmatter}\n---\n${statement}\n`;
}

const writeReq = (
  root: string,
  id: string,
  statement: string,
  extra: Record<string, unknown> = {},
) =>
  write(root, `.kb/requirements/${id}.md`, requirement(id, statement, extra));

function relationships(
  root: string,
  edges: ReadonlyArray<readonly [string, string, string]>,
): void {
  write(
    root,
    ".kb/relationships/00.yaml",
    [
      "relationships:",
      ...edges.flatMap(([type, from, to], index) => [
        `  - id: rel-${index}`,
        `    type: ${type}`,
        `    from: ${from}`,
        `    to: ${to}`,
        "    created_at: 2026-10-22T09:00:00.000Z",
        "    created_by: test",
        "    source: test",
      ]),
      "",
    ].join("\n"),
  );
}

const PROOF: SignoffProof = {
  status: "tested",
  gate: "tested",
  testCount: 1,
  contradictions: [],
};

describe("requirementStatement", () => {
  test("flattens the semantic text, else the title", () => {
    const entity = {
      id: "REQ-x",
      type: "req",
      title: " Title\n of x ",
      status: "open",
      created_at: "c",
      updated_at: "u",
      source: "s",
    };
    expect(requirementStatement(entity)).toBe("Title of x");
    expect(
      requirementStatement({ ...entity, semantic_text: "  a \n\t b  " }),
    ).toBe("a b");
  });
});

describe("collectSignoffSummary in a repository", () => {
  function baseRepo() {
    const { root, git } = repo();
    writeReq(root, "REQ-a", "Refunds need approval.", { firmness: "firm" });
    writeReq(root, "REQ-b", "Refunds are batched.");
    writeReq(root, "REQ-c", "Refunds are logged.");
    writeReq(root, "REQ-d", "Refunds are mailed.");
    writeReq(root, "REQ-e", "Refunds are faxed.");
    writeReq(root, "REQ-old", "Refunds were manual.", { status: "deprecated" });
    writeReq(root, "REQ-dep", "Refunds were weekly.", { status: "obsolete" });
    writeReq(root, "REQ-flag", "A flag in the wrong place.", { type: "flag" });
    writeReq(root, "REQ-a/REQ-b", "Nested.");
    write(root, ".kb/requirements/REQ-t.txt", requirement("REQ-t", "Text."));
    write(root, ".kb/scenarios/SCEN-bad.md", "---\ntitle: [\n---\n");
    write(
      root,
      ".kb/scenarios/SCEN-a/SCEN-b.md",
      "---\nid: SCEN-b\ntitle: Nested\n---\n",
    );
    write(
      root,
      ".kb/requirements/ADR-x.md",
      "---\nid: ADR-x\ntitle: Decision\ntype: adr\n---\n",
    );
    write(
      root,
      ".kb/scenarios/SCEN-approve.md",
      "---\nid: SCEN-approve\ntitle: Finance\n  approves\nstatus: active\n---\nbody\n",
    );
    git("add", ".");
    git("commit", "-q", "-m", "base");
    return { root, git };
  }

  test("lists new, changed, retired and affected requirements", async () => {
    const { root } = baseRepo();
    writeReq(root, "REQ-a", "Refunds  need\nfinance approval.", {
      firmness: "firm",
    });
    writeReq(root, "REQ-c", "Refunds are logged.", { title: "Renamed  c" });
    unlinkSync(path.join(root, ".kb/requirements/REQ-d.md"));
    writeReq(root, "REQ-e", "Refunds are faxed.", { status: "superseded" });
    writeReq(root, "REQ-old", "Refunds were manual.", { status: "rejected" });
    writeReq(root, "REQ-new", "Refunds use the order currency.", {
      firmness: "exploratory",
      origin: { kind: "agent", ref: " Dana:\n  use it ", approved_by: "dana" },
    });
    write(root, ".kb/requirements/notes.txt", "x");
    write(root, ".kb/requirements/REQ-t.txt", requirement("REQ-t", "Text 2."));
    write(root, ".kb/requirements/REQ-u.txt", requirement("REQ-u", "Text."));
    unlinkSync(path.join(root, ".kb/requirements/ADR-x.md"));
    write(
      root,
      ".kb/requirements/ADR-x.md",
      "---\nid: ADR-x\ntitle: D2\ntype: adr\n---\n",
    );
    relationships(root, [
      ["specified_by", "REQ-a", "SCEN-approve"],
      ["specified_by", "REQ-a", "SCEN-missing"],
      ["specified_by", "REQ-a", "SCEN-bad"],
      ["specified_by", "REQ-a", "TEST-1"],
      ["specified_by", "REQ-a", "SCEN-a/SCEN-b"],
      ["specified_by", "REQ-b", "SCEN-approve"],
      ["relates_to", "REQ-a", "SCEN-2"],
      ["supersedes", "REQ-new", "REQ-e"],
      ["supersedes", "REQ-new", "REQ-gone"],
      ["supersedes", "REQ-new", "bad id"],
      ["supersedes", "REQ-new", "REQ-a/REQ-b"],
      ["supersedes", "REQ-new", "REQ-flag"],
      ["supersedes", "REQ-b", "REQ-e"],
    ]);
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () =>
        new Map([
          ["REQ-c", ["writeLog", "auditLog"]],
          ["REQ-b", ["zeta", "alpha"]],
          ["REQ-gone", ["x"]],
          ["REQ-old", ["y"]],
          ["REQ-dep", ["w"]],
          ["REQ-flag", []],
        ]),
      loadProof: async () => new Map([["REQ-a", PROOF]]),
    });
    expect(summary).toStrictEqual({
      version: "kibi.signoff.v1",
      kind: "summary",
      scope: "working",
      generatedAt: "2026-10-22T09:00:00.000Z",
      level: { level: "test", setting: "the default" },
      decisions: [],
      branch: "main",
      requirements: [
        {
          id: "REQ-new",
          title: "REQ-new title",
          change: "new",
          status: "open",
          statement: "Refunds use the order currency.",
          firmness: "exploratory",
          originKind: "agent",
          originRef: "Dana: use it",
          approvedBy: "dana",
          supersedes: [
            {
              id: "REQ-e",
              title: "REQ-e title",
              statement: "Refunds are faxed.",
              firmness: "firm",
            },
            {
              id: "REQ-flag",
              title: "REQ-flag title",
              statement: "REQ-flag title",
            },
          ],
          scenarios: [],
          symbols: [],
          source: ".kb/requirements/REQ-new.md",
        },
        {
          id: "REQ-a",
          title: "REQ-a title",
          change: "changed",
          status: "open",
          statement: "Refunds need finance approval.",
          previousStatement: "Refunds need approval.",
          firmness: "firm",
          supersedes: [],
          scenarios: [
            { id: "SCEN-approve", title: "Finance approves" },
            { id: "SCEN-missing", title: "SCEN-missing" },
            { id: "SCEN-bad", title: "SCEN-bad" },
            { id: "SCEN-a/SCEN-b", title: "SCEN-a/SCEN-b" },
          ],
          symbols: [],
          source: ".kb/requirements/REQ-a.md",
          proof: PROOF,
        },
        {
          id: "REQ-c",
          title: "Renamed c",
          change: "changed",
          status: "open",
          statement: "Refunds are logged.",
          firmness: "firm",
          supersedes: [],
          scenarios: [],
          symbols: ["auditLog", "writeLog"],
          source: ".kb/requirements/REQ-c.md",
        },
        {
          id: "REQ-old",
          title: "REQ-old title",
          change: "changed",
          status: "rejected",
          statement: "Refunds were manual.",
          firmness: "firm",
          supersedes: [],
          scenarios: [],
          symbols: ["y"],
          source: ".kb/requirements/REQ-old.md",
        },
        {
          id: "REQ-b",
          title: "REQ-b title",
          change: "affected",
          status: "open",
          statement: "Refunds are batched.",
          firmness: "firm",
          supersedes: [
            {
              id: "REQ-e",
              title: "REQ-e title",
              statement: "Refunds are faxed.",
              firmness: "firm",
            },
          ],
          scenarios: [{ id: "SCEN-approve", title: "Finance approves" }],
          symbols: ["alpha", "zeta"],
          source: ".kb/requirements/REQ-b.md",
        },
        {
          id: "REQ-flag",
          title: "REQ-flag title",
          change: "affected",
          status: "open",
          statement: "REQ-flag title",
          supersedes: [],
          scenarios: [],
          symbols: [],
          source: ".kb/requirements/REQ-flag.md",
        },
        {
          id: "REQ-d",
          title: "REQ-d title",
          change: "retired",
          status: "open",
          statement: "Refunds are mailed.",
          firmness: "firm",
          supersedes: [],
          scenarios: [],
          symbols: [],
          source: ".kb/requirements/REQ-d.md",
        },
        {
          id: "REQ-e",
          title: "REQ-e title",
          change: "retired",
          status: "superseded",
          statement: "Refunds are faxed.",
          firmness: "firm",
          supersedes: [],
          scenarios: [],
          symbols: [],
          source: ".kb/requirements/REQ-e.md",
        },
      ],
      notes: [
        "REQ-c, REQ-new, REQ-old, REQ-b, REQ-flag are not in the synced knowledge base yet; run kibi sync to see their proof state.",
      ],
    });
  });

  test("reads the index for the staged scope", async () => {
    const { root, git } = baseRepo();
    writeReq(root, "REQ-a", "Staged statement.");
    git("add", ".kb/requirements/REQ-a.md");
    writeReq(root, "REQ-a", "Working statement.");
    writeReq(root, "REQ-c", "Unstaged statement.");
    writeReq(root, "REQ-new", "Untracked.");
    git("rm", "-q", ".kb/requirements/REQ-d.md");
    const summary = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change, row.statement]),
    ).toStrictEqual([
      ["REQ-a", "changed", "Staged statement."],
      ["REQ-d", "retired", "Refunds are mailed."],
    ]);
    expect(summary.scope).toBe("staged");
    expect(summary.notes).toStrictEqual([]);
  });

  test("omits a detached branch and survives a malformed relationship shard", async () => {
    const { root, git } = baseRepo();
    git("checkout", "-q", "--detach");
    write(root, ".kb/relationships/00.yaml", "relationships: [\n");
    writeReq(root, "REQ-a", "Changed.");
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
      loadProof: async () => new Map(),
    });
    expect(summary.branch).toBe(undefined);
    expect("branch" in summary).toBe(false);
    expect(summary.requirements.map((row) => row.id)).toStrictEqual(["REQ-a"]);
    expect(summary.requirements[0]?.scenarios).toStrictEqual([]);
    expect(summary.notes).toStrictEqual([]);
  });

  test("compares against the empty tree before the first commit", async () => {
    const { root, git } = repo();
    writeReq(root, "REQ-x", "First.");
    writeReq(root, "REQ-y", "Second.");
    git("add", ".kb/requirements/REQ-y.md");
    const working = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      working.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([
      ["REQ-x", "new"],
      ["REQ-y", "new"],
    ]);
    expect("branch" in working).toBe(false);
    const staged = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(staged.requirements.map((row) => row.id)).toStrictEqual(["REQ-y"]);
  });
});

describe("signoff lists the branch's unapproved requirements", () => {
  test("as open assumptions the person's approval confirms", async () => {
    const { root, git } = repo();
    write(root, ".kb/manifest.json", JSON.stringify({ schemaVersion: 23 }));
    write(root, "src/a.ts", "export const a = 1;\n");
    git("add", ".");
    git("commit", "-qm", "base");
    writeReq(root, "REQ-a", "Serve it.", {
      priority: "must",
      origin: { kind: "agent", recorded_at: "2026-01-01T00:00:00Z" },
    });
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-a\n    title: a\n    sourceFile: src/a.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n",
    );
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.assumptions).toStrictEqual([
      {
        requirement: "REQ-a",
        question:
          'Do you approve REQ-a ("REQ-a title") as written? An agent wrote it, code implements it and no person has approved it in 14 days.',
        recommendation:
          "Approve it if it states the intended behaviour, and record origin.approved_by with those words; otherwise fix it, or lower its priority from must.",
        confirm: "say so: your approval is recorded in the origin of REQ-a",
        reverse: "undo the uncommitted edit",
      },
    ]);
  });

  test("resolves the real title for a non-ASCII requirement filename whose stem differs from its id", async () => {
    const { root, git } = repo();
    write(
      root,
      ".kb/manifest.json",
      JSON.stringify({
        manifestVersion: 1,
        schemaVersion: 23,
        semanticAdvisorBackfill: "completed",
      }),
    );
    write(root, "src/cafe.ts", "export const cafe = 1;\n");
    git("add", ".");
    git("commit", "-qm", "base");
    write(
      root,
      ".kb/requirements/café-rule.md",
      [
        "---",
        "id: REQ-cafe-old",
        "title: Café old rule",
        "type: req",
        "status: open",
        "priority: must",
        "origin:",
        "  kind: agent",
        "  recorded_at: '2026-01-01T00:00:00Z'",
        "---",
        "",
        "Serve café inline.",
        "",
      ].join("\r\n"),
    );
    write(
      root,
      ".kb/requirements/notes.txt",
      "---\nid: REQ-cafe-old\ntitle: Ignored non-markdown\ntype: req\n---\n\nIgnored.\n",
    );
    write(root, ".kb/requirements/unparsable.md", "not a requirement\n");
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-cafe\n    title: cafe\n    sourceFile: src/cafe.ts\n    relationships:\n      - type: implements\n        target: REQ-cafe-old\n",
    );
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.assumptions).toStrictEqual([
      {
        requirement: "REQ-cafe-old",
        question:
          'Do you approve REQ-cafe-old ("Café old rule") as written? An agent wrote it, code implements it and no person has approved it in 14 days.',
        recommendation:
          "Approve it if it states the intended behaviour, and record origin.approved_by with those words; otherwise fix it, or lower its priority from must.",
        confirm:
          "say so: your approval is recorded in the origin of REQ-cafe-old",
        reverse: "undo the uncommitted edit",
      },
    ]);
    expect(summary.unapproved).toStrictEqual([
      {
        requirement: "REQ-cafe-old",
        title: "Café old rule",
        symbols: ["cafe"],
      },
    ]);
    rmSync(path.join(root, ".kb/requirements"), {
      recursive: true,
      force: true,
    });
    const withoutDir = collectSignoffQuestions(
      root,
      [{ statement: "New.", conflictsWith: ["REQ-cafe-old"] }],
      now,
    );
    expect(withoutDir.questions[0]?.conflicts).toStrictEqual([]);
  });
});

describe("the rows signoff lists for the person", () => {
  const view = (root: string) =>
    collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
  const record = (root: string, name: string, fields: object) =>
    write(
      root,
      `.kb/assumptions/REQ-${name}/${name}.json`,
      JSON.stringify({
        version: 1,
        requirementId: `REQ-${name}`,
        statementHash: firmEditStatementHash("Serve it."),
        question: "Q?",
        recommendation: "R.",
        rollback: [],
        recordedAt: "2026-01-01",
        ...fields,
      }),
    );

  test("says how to confirm each kind and what was taken", async () => {
    const root = workspace();
    for (const name of ["a", "b", "c", "d", "e", "f"])
      writeReq(root, `REQ-${name}`, "Serve it.", {
        required_evidence: "asserted",
      });
    record(root, "a", {
      kind: "code_contradiction",
      sourceFile: "src/a.ts",
      symbol: "serveA",
      behaviourCommit: "abc1234",
      behaviourSubject: "feat: serve",
      side: "keep_code",
    });
    record(root, "b", {
      kind: "code_contradiction",
      sourceFile: "src/b.ts",
      symbol: "serveB",
      behaviourCommit: "def5678",
      side: "make_change",
    });
    record(root, "c", { kind: "rule_change" });
    record(root, "d", {
      kind: "supersede",
      change: { proposedStatement: "Serve it twice." },
    });
    record(root, "e", {
      kind: "evidence",
      change: { from: "tested", to: "asserted" },
    });
    record(root, "f", {
      kind: "level",
      requirementId: undefined,
      change: { from: "remember", to: "test" },
    });

    const rows = (await view(root)).assumptions ?? [];
    const common = {
      question: "Q?",
      recommendation: "R.",
      reverse: "undo the uncommitted edit",
    };
    const superseding = (id: string) =>
      `say so: a requirement that supersedes ${id} with your words`;
    const words = "say so: your words are recorded with kibi signoff --approve";
    expect(rows).toStrictEqual([
      {
        ...common,
        requirement: "REQ-a",
        took: "kept the code",
        code: "serveA in src/a.ts",
        behaviourCommit: 'abc1234 "feat: serve"',
        confirm:
          'say so: a "holds" verdict with your words, or a requirement that supersedes REQ-a',
      },
      {
        ...common,
        requirement: "REQ-b",
        took: "made the change",
        code: "serveB in src/b.ts",
        behaviourCommit: "def5678",
        confirm:
          'say so: a "holds" verdict with your words, or a requirement that supersedes REQ-b',
      },
      {
        ...common,
        requirement: "REQ-c changed by an edit",
        confirm: superseding("REQ-c"),
      },
      {
        ...common,
        requirement: 'REQ-d proposed as "Serve it twice."',
        confirm: superseding("REQ-d"),
      },
      {
        ...common,
        requirement: "REQ-e required_evidence tested to asserted",
        confirm: words,
      },
      {
        ...common,
        requirement: "Kibi level remember to test",
        confirm: words,
      },
    ]);
  });

  test("lists unapproved implemented requirements from schema 15 on", async () => {
    const root = workspace();
    const agent = {
      priority: "must",
      origin: { kind: "agent", recorded_at: "2026-01-01T00:00:00Z" },
    };
    writeReq(root, "REQ-a", "Serve it.", agent);
    writeReq(root, "REQ-b", "Log it.", agent);
    writeReq(root, "REQ-c", "Count it.", { ...agent, title: undefined });
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...[
          ["SYM-a", "serve", "REQ-a"],
          ["SYM-b", "other", "REQ-x"],
          ["SYM-c", "count", "REQ-c"],
        ].flatMap(([id, title, target]) => [
          `  - id: ${id}`,
          `    title: ${title}`,
          "    sourceFile: src/a.ts",
          "    relationships:",
          "      - type: implements",
          `        target: ${target}`,
        ]),
        "",
      ].join("\n"),
    );
    const manifest = (schemaVersion: number) =>
      write(
        root,
        ".kb/manifest.json",
        JSON.stringify({
          manifestVersion: 1,
          schemaVersion,
          semanticAdvisorBackfill: "completed",
        }),
      );

    expect((await view(root)).unapproved).toBeUndefined();
    manifest(14);
    expect((await view(root)).unapproved).toBeUndefined();
    manifest(15);
    expect((await view(root)).unapproved).toStrictEqual([
      { requirement: "REQ-a", title: "REQ-a title", symbols: ["serve"] },
      { requirement: "REQ-c", title: "REQ-c", symbols: ["count"] },
    ]);
    unlinkSync(path.join(root, ".kb/symbols.yaml"));
    expect("unapproved" in (await view(root))).toBe(false);
    for (const id of ["REQ-a", "REQ-b", "REQ-c"])
      unlinkSync(path.join(root, `.kb/requirements/${id}.md`));
    expect("unapproved" in (await view(root))).toBe(false);
  });

  test("quotes the commit behind a conflicting requirement's code", () => {
    const { root, git } = repo();
    writeReq(root, "REQ-a", "Refunds need approval.");
    const link = (file: string) =>
      write(
        root,
        ".kb/symbols.yaml",
        `symbols:\n  - id: SYM-refund\n    title: refund\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: REQ-a\n`,
      );
    const coordinates = (...fields: string[]) =>
      write(
        root,
        ".kb/symbol-coordinates.yaml",
        `coordinates:\n  SYM-refund:\n${fields.map((field) => `    ${field}\n`).join("")}`,
      );
    const origin = () =>
      collectSignoffQuestions(
        root,
        [{ statement: "S", conflictsWith: ["REQ-a"] }],
        now,
      ).questions[0]?.conflicts[0]?.codeOrigin;
    link("src/a.ts");
    write(root, "src/a.ts", "const a = 1;\n\n\nconst refund = 1;\n");
    git("add", ".");
    git("commit", "-q", "-m", "feat: refund without approval");
    write(root, "src/a.ts", "const a = 2;\n\n\nconst refund = 1;\n");
    git("commit", "-q", "-am", "chore: change the other line");

    for (const partial of [["sourceLine: 4"], ["sourceEndLine: 4"], []]) {
      coordinates(...partial);
      expect([partial, origin()]).toStrictEqual([
        partial,
        expect.stringMatching(/^src\/a\.ts: .*chore: change the other line/),
      ]);
    }
    coordinates("sourceLine: 4", "sourceEndLine: 4");
    expect(origin()).toMatch(/^src\/a\.ts: .*feat: refund without approval/);
    link("src/untracked.ts");
    write(root, "src/untracked.ts", "x\n");
    expect(origin()).toBeUndefined();
  });

  test("lists a change's decisions, committed or not", () => {
    const { root, git } = repo();
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    const lowered = () =>
      writeReq(root, "REQ-low", "Low.", { required_evidence: "asserted" });
    // Nothing is committed yet, so there is no change to compare.
    expect(collectChangeDecisions(root)).toStrictEqual([]);
    git("add", ".");
    git("commit", "-qm", "base");
    expect(collectChangeDecisions(root)).toStrictEqual([]);
    git("checkout", "-q", "-b", "work");
    lowered();
    const expected = [
      {
        kind: "evidence" as const,
        requirementId: "REQ-low",
        title: "REQ-low title",
        from: "tested",
        to: "asserted",
      },
    ];
    expect(collectChangeDecisions(root)).toStrictEqual(expected);
    git("commit", "-qam", "lower");
    expect(collectChangeDecisions(root)).toStrictEqual(expected);
    // Uncommitted decisions stand for the change being made.
    writeReq(root, "REQ-low", "Low.", { required_evidence: "unverified" });
    expect(collectChangeDecisions(root)).toStrictEqual([
      { ...expected[0], from: "asserted", to: "unverified" },
    ]);
    // A moved requirement's new file is untracked, and still compared by id.
    const directory = path.join(root, ".kb/requirements");
    renameSync(
      path.join(directory, "REQ-low.md"),
      path.join(directory, "REQ-moved.md"),
    );
    expect(collectChangeDecisions(root)).toStrictEqual([
      { ...expected[0], from: "asserted", to: "unverified" },
    ]);
  });

  test("dates the summary with the current time by default", async () => {
    const { root } = repo();
    write(
      root,
      ".kb/manifest.json",
      JSON.stringify({
        manifestVersion: 1,
        schemaVersion: 15,
        semanticAdvisorBackfill: "completed",
      }),
    );
    const before = Date.now();
    const summary = await collectSignoffSummary(root, "working", {
      loadAffected: async () => new Map(),
    });
    expect(Date.parse(summary.generatedAt)).toBeGreaterThanOrEqual(before);
  });
});

describe("signoff decisions only the person makes", () => {
  const settings = (level?: string) =>
    JSON.stringify(
      level === undefined ? { name: "app" } : { name: "app", kibi: { level } },
    );

  test("shows the level, and lists a level change and each lowered floor", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    writeReq(root, "REQ-firm", "Firm.");
    writeReq(root, "REQ-up", "Up.", { required_evidence: "asserted" });
    writeReq(root, "REQ-same", "Same.", { required_evidence: "tested" });
    writeReq(root, "REQ-gone", "Gone.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    const unchanged = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(unchanged.level).toStrictEqual({
      level: "test",
      setting: "the default",
    });
    expect(unchanged.decisions).toStrictEqual([]);

    write(root, "package.json", settings("remember"));
    writeReq(root, "REQ-low", "Low.", { required_evidence: "asserted" });
    // Leaving a firm requirement's floor to its firmness keeps it at tested;
    // making it exploratory lowers it to unverified.
    writeReq(root, "REQ-firm", "Firm.", { firmness: "exploratory" });
    writeReq(root, "REQ-up", "Up.", { required_evidence: "proved" });
    writeReq(root, "REQ-same", "Same again.", { required_evidence: "tested" });
    writeReq(root, "REQ-gone", "Gone.", {
      required_evidence: "unverified",
      status: "deprecated",
    });
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.level).toStrictEqual({
      level: "remember",
      setting: "kibi.level in package.json",
      previous: "test",
    });
    expect(summary.decisions).toStrictEqual([
      {
        kind: "level",
        from: "test",
        to: "remember",
        setting: "kibi.level in package.json",
      },
      {
        kind: "evidence",
        requirementId: "REQ-firm",
        title: "REQ-firm title",
        from: "tested",
        to: "unverified",
      },
      {
        kind: "evidence",
        requirementId: "REQ-low",
        title: "REQ-low title",
        from: "tested",
        to: "asserted",
      },
    ]);

    // The staged view reads the index: nothing is staged yet.
    const staged = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(staged.level).toStrictEqual({
      level: "test",
      setting: "the default",
    });
    expect(staged.decisions).toStrictEqual([]);
  });

  test("collectDecisions lists the same decisions as the summary", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    writeReq(root, "REQ-gone", "Gone.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    // Nothing changed: no decision.
    expect(collectDecisions(root, "working")).toStrictEqual([]);
    write(root, "package.json", settings("remember"));
    writeReq(root, "REQ-low", "Low.", { required_evidence: "asserted" });
    // A requirement the change retires lowers no floor the person decides.
    writeReq(root, "REQ-gone", "Gone.", {
      required_evidence: "unverified",
      status: "deprecated",
    });
    // A requirement the change adds has no earlier floor.
    writeReq(root, "REQ-added", "Added.", { required_evidence: "unverified" });
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(collectDecisions(root, "working")).toStrictEqual([
      ...summary.decisions,
    ]);
    expect(summary.decisions.map((d) => d.kind)).toStrictEqual([
      "level",
      "evidence",
    ]);
    // Staged scope reads the index.
    expect(collectDecisions(root, "staged")).toStrictEqual([]);
    git("add", ".");
    expect(collectDecisions(root, "staged")).toStrictEqual([
      ...summary.decisions,
    ]);
    // A move into .kb does not excuse a floor the document declared.
    expect(
      collectDecisions(root, "staged", {
        relocated: [".kb/requirements/REQ-low.md"],
      }).map((d) => d.kind),
    ).toStrictEqual(["level", "evidence"]);
    // Against a base other than HEAD: the commit made, the index holds it.
    git("commit", "-qm", "change");
    expect(collectDecisions(root, "staged")).toStrictEqual([]);
    expect(collectDecisions(root, "staged", { base: "HEAD~1" })).toStrictEqual([
      ...summary.decisions,
    ]);
    // Without a commit to compare with there is nothing to decide.
    expect(
      collectDecisions(root, "staged", {
        git: () => {
          throw new Error("no HEAD");
        },
      }),
    ).toStrictEqual([]);
  });

  test("only the floor kibi migrate pins is exempt for a relocated document", () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-legacy", "Legacy.");
    writeReq(root, "REQ-declared", "Declared.", {
      required_evidence: "tested",
    });
    writeReq(root, "REQ-firm", "Firm.", { firmness: "firm" });
    git("add", ".");
    git("commit", "-qm", "base");
    const migrated = {
      required_evidence: "asserted",
      origin: { kind: "migration", ref: "kibi migrate v5->v6" },
    };
    for (const id of ["REQ-legacy", "REQ-declared", "REQ-firm"])
      writeReq(root, id, `${id}.`, migrated);
    git("add", ".");
    const relocated = ["REQ-legacy", "REQ-declared", "REQ-firm"].map(
      (id) => `.kb/requirements/${id}.md`,
    );
    const ids = (files: readonly string[]) =>
      collectDecisions(root, "staged", { relocated: files })
        .flatMap((d) => (d.kind === "evidence" ? [d.requirementId] : []))
        .sort();
    // Moved by kibi migrate: the document without a floor takes the pin; one
    // that declared a floor or was firm still lowers it.
    expect(ids(relocated)).toStrictEqual(["REQ-declared", "REQ-firm"]);
    // Not a move: every lowered floor is a decision.
    expect(ids([])).toStrictEqual(["REQ-declared", "REQ-firm", "REQ-legacy"]);
    // Origin that is not kibi migrate's does not qualify.
    writeReq(root, "REQ-legacy", "Legacy.", {
      required_evidence: "asserted",
      origin: { kind: "migration", ref: "by hand" },
    });
    git("add", ".");
    expect(ids(relocated)).toContain("REQ-legacy");
  });

  test("a relocated document is exempt only when migration pinned it from a document nobody approved", () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-approved", "Approved.", {
      origin: { kind: "agent", ref: "Ann: ok", approved_by: "ann" },
    });
    writeReq(root, "REQ-bare", "Bare.");
    writeReq(root, "REQ-kind", "Kind.");
    git("add", ".");
    git("commit", "-qm", "base");
    const pin = { required_evidence: "asserted" };
    const migration = { kind: "migration", ref: "kibi migrate v5->v6" };
    // Approved before the move.
    writeReq(root, "REQ-approved", "Approved.", {
      ...pin,
      origin: { ...migration, approved_by: undefined },
    });
    // Pinned without any origin.
    writeReq(root, "REQ-bare", "Bare.", pin);
    // The migration's ref under another origin kind.
    writeReq(root, "REQ-kind", "Kind.", {
      ...pin,
      origin: { kind: "agent", ref: migration.ref },
    });
    git("add", ".");
    const decided = collectDecisions(root, "staged", {
      relocated: ["REQ-approved", "REQ-bare", "REQ-kind"].map(
        (id) => `.kb/requirements/${id}.md`,
      ),
    })
      .flatMap((d) => (d.kind === "evidence" ? [d.requirementId] : []))
      .sort();
    expect(decided).toStrictEqual(["REQ-approved", "REQ-bare", "REQ-kind"]);
  });

  test("documents that are not requirements are never compared as requirements", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-q", "Q.", { required_evidence: "tested" });
    writeReq(root, "REQ-fl", "Flag first.", {
      type: "flag",
      required_evidence: "proved",
    });
    write(root, ".kb/requirements/plain.md", "no front matter\n");
    write(root, ".kb/requirements/plain-gone.md", "no front matter\n");
    git("add", ".");
    git("commit", "-qm", "base");
    // A requirement turned into a flag, a flag turned into a requirement, and
    // documents that parse to nothing, changed, added and deleted.
    unlinkSync(path.join(root, ".kb/requirements/REQ-q.md"));
    write(
      root,
      ".kb/requirements/FL-new.md",
      requirement("REQ-q", "Q.", {
        type: "flag",
        required_evidence: "unverified",
      }),
    );
    unlinkSync(path.join(root, ".kb/requirements/REQ-fl.md"));
    write(
      root,
      ".kb/requirements/REQ-fl-now.md",
      requirement("REQ-fl", "Flag first.", { required_evidence: "unverified" }),
    );
    write(root, ".kb/requirements/plain.md", "still no front matter\n");
    write(root, ".kb/requirements/plain-new.md", "no front matter\n");
    unlinkSync(path.join(root, ".kb/requirements/plain-gone.md"));
    expect(collectDecisions(root, "working")).toStrictEqual([]);
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    const changes = Object.fromEntries(
      summary.requirements.map((r) => [r.id, r.change]),
    );
    // The flag that replaces REQ-q does not make it moved.
    expect(changes["REQ-q"]).toBe("retired");
    expect(changes["REQ-fl"]).toBe("new");
  });

  test("a modified document is compared with its own base, not with a deleted one of the same id", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    write(root, ".kb/requirements/A.md", requirement("REQ-dup", "Alpha."));
    write(root, ".kb/requirements/B.md", requirement("REQ-dup", "Beta."));
    git("add", ".");
    git("commit", "-qm", "base");
    unlinkSync(path.join(root, ".kb/requirements/A.md"));
    write(root, ".kb/requirements/B.md", requirement("REQ-dup", "Beta two."));
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    const dup = summary.requirements.find((r) => r.id === "REQ-dup");
    expect(dup?.change).toBe("changed");
    expect(dup?.previousStatement).toBe("Beta.");
  });

  test("a requirement document that moves is compared with itself by id", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    writeReq(root, "REQ-same", "Same.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    // Moving a document without touching its floor decides nothing, and a
    // requirement the change adds has no earlier floor.
    mkdirSync(path.join(root, ".kb/requirements/math"), { recursive: true });
    git(
      "mv",
      ".kb/requirements/REQ-same.md",
      ".kb/requirements/math/REQ-same.md",
    );
    writeReq(root, "REQ-new", "New.", { required_evidence: "unverified" });
    git("add", ".");
    expect(collectDecisions(root, "staged")).toStrictEqual([]);
    // Moving a document and lowering its floor is the same decision as
    // lowering it in place.
    git(
      "mv",
      ".kb/requirements/REQ-low.md",
      ".kb/requirements/math/REQ-low.md",
    );
    write(
      root,
      ".kb/requirements/math/REQ-low.md",
      requirement("REQ-low", "Low.", { required_evidence: "asserted" }),
    );
    git("add", ".");
    const decisions = collectDecisions(root, "staged");
    expect(decisions.map((d) => [d.kind, d.from, d.to])).toStrictEqual([
      ["evidence", "tested", "asserted"],
    ]);
    const summary = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.decisions).toStrictEqual(decisions);
    // A move is a change of the requirement, not a retirement.
    const changes = Object.fromEntries(
      summary.requirements.map((r) => [r.id, r.change]),
    );
    expect(changes["REQ-low"]).toBe("changed");
    expect(changes["REQ-same"]).toBe("changed");
    expect(changes["REQ-new"]).toBe("new");
  });

  test("a requirement retired as it moves is a retirement, not a lowered floor", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-gone", "Gone.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    mkdirSync(path.join(root, ".kb/requirements/old"), { recursive: true });
    git(
      "mv",
      ".kb/requirements/REQ-gone.md",
      ".kb/requirements/old/REQ-gone.md",
    );
    write(
      root,
      ".kb/requirements/old/REQ-gone.md",
      requirement("REQ-gone", "Gone.", {
        status: "deprecated",
        required_evidence: "asserted",
      }),
    );
    git("add", ".");
    expect(collectDecisions(root, "staged")).toStrictEqual([]);
    const summary = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.decisions).toStrictEqual([]);
    expect(summary.requirements.find((r) => r.id === "REQ-gone")?.change).toBe(
      "retired",
    );
  });

  test("the summary names who approved a decision and in what words, and which still wait", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    write(root, "package.json", settings("remember"));
    writeReq(root, "REQ-low", "Low.", { required_evidence: "asserted" });
    writeDecisionApprovals(root, [
      {
        version: 1,
        kind: "evidence",
        requirementId: "REQ-low",
        from: "tested",
        to: "asserted",
        approvedBy: "Ann",
        ref: "yes,\n drop it",
        recordedAt: "2026-12-18T10:00:00.000Z",
      },
    ]);
    const working = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(working.decisions.map((d) => [d.kind, d.approval])).toStrictEqual([
      ["level", undefined],
      [
        "evidence",
        {
          approvedBy: "Ann",
          ref: "yes, drop it",
          recordedAt: "2026-12-18T10:00:00.000Z",
        },
      ],
    ]);
    // The staged view reads the approvals the index holds.
    git("add", "package.json", ".kb/requirements");
    const stagedWithout = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(stagedWithout.decisions.map((d) => d.approval)).toStrictEqual([
      undefined,
      undefined,
    ]);
    git("add", ".kb/decision-approvals");
    const staged = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(staged.decisions.map((d) => d.approval?.approvedBy)).toStrictEqual([
      undefined,
      "Ann",
    ]);
  });

  test("without a root package.json the level is read from .kb/setup.json", async () => {
    const { root, git } = repo();
    write(root, ".kb/setup.json", JSON.stringify({ level: "remember" }));
    git("add", ".");
    git("commit", "-qm", "base");
    write(root, ".kb/setup.json", JSON.stringify({ level: "test" }));
    git("add", ".");
    const staged = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(staged.level).toStrictEqual({
      level: "test",
      setting: "level in .kb/setup.json",
      previous: "remember",
    });
    expect(staged.decisions).toStrictEqual([
      {
        kind: "level",
        from: "remember",
        to: "test",
        setting: "level in .kb/setup.json",
      },
    ]);
  });

  test("a repository with no commit has nothing to compare", async () => {
    const { root } = repo();
    write(root, "package.json", settings("remember"));
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(summary.level).toStrictEqual({
      level: "remember",
      setting: "kibi.level in package.json",
    });
    expect(summary.decisions).toStrictEqual([]);
    expect(
      collectSignoffQuestions(root, [{ statement: "S" }], now).level,
    ).toStrictEqual({
      level: "remember",
      setting: "kibi.level in package.json",
    });
  });
});

describe("collectSignoffSummary with a scripted git", () => {
  function scripted(
    responses: Record<string, string | Error>,
    calls: string[] = [],
  ) {
    return (args: readonly string[]): string => {
      const key = args.join(" ");
      calls.push(key);
      const response = responses[key];
      if (response === undefined || response instanceof Error)
        throw response ?? new Error(`unexpected git ${key}`);
      return response;
    };
  }
  const DIFF = "diff --name-status --no-renames HEAD -- .kb/requirements";
  const UNTRACKED = "ls-files --others --exclude-standard -- .kb/requirements";
  const HEAD = "rev-parse --verify --quiet HEAD";
  const BRANCH = "rev-parse --abbrev-ref HEAD";
  const REVIEWS =
    "diff --name-only --no-renames --diff-filter=AM HEAD -- .kb/firm-edit-reviews";
  const REVIEWS_UNTRACKED =
    "ls-files --others --exclude-standard -- .kb/firm-edit-reviews";

  test("keeps only added, modified and deleted Markdown files", async () => {
    const root = workspace();
    writeReq(root, "REQ-m", "Now retired.", { status: "deprecated" });
    writeReq(root, "REQ-r", "Renamed.");
    const calls: string[] = [];
    const git = scripted(
      {
        [HEAD]: "abc\n",
        [DIFF]: [
          "M\t.kb/requirements/REQ-m.md",
          "R100\t.kb/requirements/REQ-r.md",
          "C\t.kb/requirements/REQ-r.md",
          "A\t.kb/requirements/notes.txt",
          "M",
          "",
        ].join("\n"),
        [UNTRACKED]: "\n",
        [REVIEWS]: "",
        [REVIEWS_UNTRACKED]: "",
        [BRANCH]: "feature\n",
      },
      calls,
    );
    const summary = await collectSignoffSummary(root, "working", {
      git,
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([["REQ-m", "retired"]]);
    expect(summary.branch).toBe("feature");
    expect(calls).toStrictEqual([
      HEAD,
      "show HEAD:package.json",
      "show HEAD:.kb/setup.json",
      DIFF,
      UNTRACKED,
      "show HEAD:.kb/requirements/REQ-m.md",
      REVIEWS,
      REVIEWS_UNTRACKED,
      BRANCH,
    ]);
  });

  test("reads each change once from the right revision", async () => {
    const root = workspace();
    writeReq(root, "REQ-add", "Added.");
    writeReq(root, "REQ-u", "Untracked.");
    const calls: string[] = [];
    const git = scripted(
      {
        [HEAD]: "abc\n",
        [DIFF]: [
          "A\t.kb/requirements/REQ-add.md",
          "M\t.kb/requirements/REQ-missing.md",
          "D\t.kb/requirements/REQ-unknown.md",
        ].join("\n"),
        [UNTRACKED]: ".kb/requirements/REQ-u.md\n.kb/requirements/x.txt",
        [REVIEWS]: "",
        [REVIEWS_UNTRACKED]: "",
        [BRANCH]: "HEAD\n",
      },
      calls,
    );
    const summary = await collectSignoffSummary(root, "working", {
      git,
      now,
      loadAffected: async () => new Map(),
      loadProof: async () =>
        new Map([
          ["REQ-add", PROOF],
          ["REQ-u", PROOF],
        ]),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([
      ["REQ-add", "new"],
      ["REQ-u", "new"],
    ]);
    expect(summary.notes).toStrictEqual([]);
    expect("branch" in summary).toBe(false);
    expect(calls).toStrictEqual([
      HEAD,
      "show HEAD:package.json",
      "show HEAD:.kb/setup.json",
      DIFF,
      UNTRACKED,
      "show HEAD:.kb/requirements/REQ-unknown.md",
      "show HEAD:.kb/requirements/REQ-missing.md",
      REVIEWS,
      REVIEWS_UNTRACKED,
      BRANCH,
    ]);

    const stagedCalls: string[] = [];
    const STAGED_DIFF =
      "diff --cached --name-status --no-renames HEAD -- .kb/requirements";
    const staged = await collectSignoffSummary(root, "staged", {
      git: scripted(
        {
          [HEAD]: "abc\n",
          [STAGED_DIFF]: "M\t.kb/requirements/REQ-s.md\n",
          "show HEAD:.kb/requirements/REQ-s.md": requirement("REQ-s", "Old."),
          "show :.kb/requirements/REQ-s.md": requirement("REQ-s", "New."),
          [UNTRACKED]: ".kb/requirements/REQ-u.md\n",
          [`diff --cached ${REVIEWS.slice("diff ".length)}`]: "",
          [BRANCH]: "main\n",
        },
        stagedCalls,
      ),
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      staged.requirements.map((row) => [
        row.id,
        row.change,
        row.statement,
        row.previousStatement,
      ]),
    ).toStrictEqual([["REQ-s", "changed", "New.", "Old."]]);
    expect(stagedCalls).toStrictEqual([
      HEAD,
      "show :package.json",
      "show :.kb/setup.json",
      "show HEAD:package.json",
      "show HEAD:.kb/setup.json",
      STAGED_DIFF,
      "show HEAD:.kb/requirements/REQ-s.md",
      "show :.kb/requirements/REQ-s.md",
      `diff --cached ${REVIEWS.slice("diff ".length)}`,
      BRANCH,
      "ls-files -- .kb/decision-approvals",
    ]);
  });

  test("names what it could not compute", async () => {
    const root = workspace();
    writeReq(root, "REQ-a", "A.");
    let proofCalls = 0;
    const summary = await collectSignoffSummary(root, "working", {
      git: scripted({ [DIFF]: new Error("diff failed") }),
      now,
      loadAffected: async () => {
        throw "analysis offline";
      },
      loadProof: async () => {
        proofCalls += 1;
        return new Map();
      },
    });
    expect(summary).toStrictEqual({
      version: "kibi.signoff.v1",
      kind: "summary",
      scope: "working",
      generatedAt: "2026-10-22T09:00:00.000Z",
      level: { level: "test", setting: "the default" },
      decisions: [],
      requirements: [],
      notes: [
        "Changed requirement documents could not be listed: unexpected git diff --name-status --no-renames 4b825dc642cb6eb9a060e54bf8d69288fbee4904 -- .kb/requirements",
        "Requirements affected by code changes could not be computed: analysis offline",
        "Firm-edit reviews could not be listed: unexpected git diff --name-only --no-renames --diff-filter=AM 4b825dc642cb6eb9a060e54bf8d69288fbee4904 -- .kb/firm-edit-reviews",
      ],
    });
    expect(proofCalls).toBe(0);

    const failing = await collectSignoffSummary(root, "staged", {
      git: (args) => {
        if (args[0] === "diff") throw 7;
        throw new Error("no git");
      },
      now,
      loadAffected: async () => new Map([["REQ-a", ["s"]]]),
      loadProof: async () => {
        throw new Error("coverage offline");
      },
    });
    expect(failing.notes).toStrictEqual([
      "Changed requirement documents could not be listed: 7",
      "Firm-edit reviews could not be listed: 7",
      "Proof state is unavailable: coverage offline",
    ]);
    expect(failing.requirements.map((row) => row.id)).toStrictEqual(["REQ-a"]);

    const thrown = await collectSignoffSummary(root, "staged", {
      git: () => "",
      now,
      loadAffected: async () => {
        throw new Error("analysis failed");
      },
      loadProof: async () => {
        throw "x";
      },
    });
    expect(thrown.notes).toStrictEqual([
      "Requirements affected by code changes could not be computed: analysis failed",
    ]);
  });

  test("a superseded requirement that stays closed is changed, not newly retired", async () => {
    const { root, git } = repo();
    writeReq(root, "REQ-old", "Keys never expire.", { status: "closed" });
    writeReq(root, "REQ-next", "Keys expire weekly.");
    relationships(root, [["supersedes", "REQ-next", "REQ-old"]]);
    git("add", ".");
    git("commit", "-q", "-m", "base");
    writeReq(root, "REQ-old", "Keys never expire, reworded.", {
      status: "closed",
    });
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([["REQ-old", "changed"]]);
  });

  test("a rewrite of a document the base could not parse is changed and asks nothing", async () => {
    const { root, git } = repo();
    write(root, ".kb/requirements/REQ-x.md", "not a requirement\n");
    git("add", ".");
    git("commit", "-q", "-m", "base");
    writeReq(root, "REQ-x", "Now a requirement.");
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([["REQ-x", "changed"]]);
    expect(summary.decisions).toStrictEqual([]);
  });

  test("a closed requirement still governs its code unless a current one supersedes it", async () => {
    const { root, git } = repo();
    writeReq(root, "REQ-done", "Keys expire.", { status: "closed" });
    writeReq(root, "REQ-replaced", "Keys never expire.", { status: "closed" });
    writeReq(root, "REQ-next", "Keys expire weekly.");
    relationships(root, [["supersedes", "REQ-next", "REQ-replaced"]]);
    write(root, "README.md", "x\n");
    git("add", ".");
    git("commit", "-q", "-m", "base");
    const summary = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () =>
        new Map([
          ["REQ-done", ["f"]],
          ["REQ-replaced", ["g"]],
        ]),
    });
    expect(
      summary.requirements.map((row) => [row.id, row.change, row.symbols]),
    ).toStrictEqual([["REQ-done", "affected", ["f"]]]);
  });

  test("lists the firm-edit receipts the change records, as the agent's judgment", async () => {
    const { root, git } = repo();
    writeReq(root, "REQ-kept", "Keys expire.");
    writeReq(root, "REQ-new", "Keys rotate.");
    writeReq(root, "REQ-old", "Keys never expire.", { status: "deprecated" });
    write(root, "README.md", "x\n");
    git("add", ".");
    git("commit", "-q", "-m", "base");
    writeReq(root, "REQ-new", "Keys rotate weekly.");
    const receipt = (
      requirementId: string,
      symbol: string,
      extra: Record<string, unknown> = {},
    ) =>
      `${JSON.stringify({
        version: 1,
        requirementId,
        sourceFile: "src/keys.ts",
        symbol,
        verdict: "keeps",
        note: "Still  ninety\ndays.",
        statementHash: "sha256:s",
        codeHash: "sha256:c",
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-11-16T00:00:00.000Z",
        ...extra,
      })}\n`;
    const dir = ".kb/firm-edit-reviews";
    write(
      root,
      `${dir}/REQ-kept/src__keys.ts--zeta.json`,
      receipt("REQ-kept", "zeta"),
    );
    write(
      root,
      `${dir}/REQ-kept/src__keys.ts--alpha.json`,
      receipt("REQ-kept", "alpha", {
        verdict: "changes",
        requestQuote: " make it  91 ",
      }),
    );
    write(
      root,
      `${dir}/REQ-new/src__keys.ts--rotate.json`,
      receipt("REQ-new", "rotate"),
    );
    write(root, `${dir}/REQ-old/src__keys.ts--f.json`, receipt("REQ-old", "f"));
    write(
      root,
      `${dir}/REQ-gone/src__keys.ts--f.json`,
      receipt("REQ-gone", "f"),
    );
    write(root, `${dir}/REQ-kept/broken.json`, "not json");
    write(root, `${dir}/REQ-kept/notes.txt`, "x");
    const working = await collectSignoffSummary(root, "working", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      working.requirements.map((row) => [
        row.id,
        row.change,
        row.firmEditReviews,
      ]),
    ).toStrictEqual([
      [
        "REQ-new",
        "changed",
        [
          {
            symbol: "rotate",
            sourceFile: "src/keys.ts",
            verdict: "keeps",
            note: "Still ninety days.",
          },
        ],
      ],
      [
        "REQ-kept",
        "affected",
        [
          {
            symbol: "alpha",
            sourceFile: "src/keys.ts",
            verdict: "changes",
            note: "Still ninety days.",
            requestQuote: "make it 91",
          },
          {
            symbol: "zeta",
            sourceFile: "src/keys.ts",
            verdict: "keeps",
            note: "Still ninety days.",
          },
        ],
      ],
    ]);
    expect(working.notes).toStrictEqual([]);
    expect(working.requirements[1]?.source).toBe(
      ".kb/requirements/REQ-kept.md",
    );

    // Staged, only what the index holds counts; an unchanged receipt is not
    // part of the change.
    git("add", `${dir}/REQ-new`);
    const staged = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(
      staged.requirements.map((row) => [row.id, row.firmEditReviews?.length]),
    ).toStrictEqual([["REQ-new", 1]]);
    git("commit", "-q", "-m", "reviews");
    const committed = await collectSignoffSummary(root, "staged", {
      now,
      loadAffected: async () => new Map(),
    });
    expect(committed.requirements).toStrictEqual([]);
  });

  test("words the unsynced note for one requirement", async () => {
    const root = workspace();
    writeReq(root, "REQ-a", "A.");
    writeReq(root, "REQ-b", "B.");
    const summary = await collectSignoffSummary(root, "working", {
      git: () => "",
      now,
      loadAffected: async () =>
        new Map([
          ["REQ-a", []],
          ["REQ-b", []],
        ]),
      loadProof: async () => new Map([["REQ-b", PROOF]]),
    });
    expect(summary.notes).toStrictEqual([
      "REQ-a is not in the synced knowledge base yet; run kibi sync to see its proof state.",
    ]);
    expect(summary.requirements.map((row) => row.proof)).toStrictEqual([
      undefined,
      PROOF,
    ]);
    expect("proof" in (summary.requirements[0] as object)).toBe(false);
    const rejected = await collectSignoffSummary(root, "working", {
      git: () => "",
      now,
      loadAffected: async () => new Map([["REQ-a", []]]),
      loadProof: async () => new Map(),
    });
    expect(rejected.notes).toStrictEqual([]);
  });

  test("uses the real clock and the default affected loader", async () => {
    const root = workspace();
    const before = Date.now();
    const summary = await collectSignoffSummary(root, "working", {
      git: () => "",
    });
    expect(Date.parse(summary.generatedAt)).toBeGreaterThanOrEqual(before);
    expect(summary.requirements).toStrictEqual([]);
    expect(summary.notes).toStrictEqual([]);
  });
});

describe("loadAffectedForScope", () => {
  test("reads the requirements changed code implements in each scope", async () => {
    const { root, git } = repo();
    writeReq(root, "REQ-a", "Refunds are logged.");
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        ...["logRefund", "audit"].flatMap((title) => [
          `  - id: SYM-${title}`,
          `    title: ${title}`,
          "    sourceFile: src/a.ts",
          "    relationships:",
          "      - type: implements",
          "        target: REQ-a",
        ]),
        "",
      ].join("\n"),
    );
    const code = (n: number) =>
      `export function logRefund(x: number): number {\n  return x + ${n};\n}\n\nexport function audit(y: number): number {\n  return y * ${n};\n}\n`;
    write(root, "src/a.ts", code(1));
    git("add", ".");
    git("commit", "-q", "-m", "base");
    write(root, "src/a.ts", code(2));
    write(
      root,
      "src/loose.ts",
      "export function loose(): number {\n  return 1;\n}\n",
    );
    const expected = new Map([["REQ-a", ["audit", "logRefund"]]]);
    expect(await loadAffectedForScope(root, "working")).toStrictEqual(expected);
    expect(await loadAffectedForScope(root, "staged")).toStrictEqual(new Map());
    git("add", "src/a.ts");
    write(root, "src/a.ts", code(1));
    expect(await loadAffectedForScope(root, "staged")).toStrictEqual(expected);
  });
});

describe("collectSignoffQuestions", () => {
  test("numbers questions and quotes recorded requirements", () => {
    const root = workspace();
    writeReq(root, "REQ-a", "Refunds need approval.", { firmness: "firm" });
    writeReq(root, "REQ-b", "Refunds are batched.");
    const view = collectSignoffQuestions(
      root,
      [
        { statement: "S1", id: "REQ-a", conflictsWith: ["REQ-b", "REQ-zz"] },
        { statement: "S2", id: "REQ-new" },
        { statement: "S3", conflictsWith: ["bad id"] },
      ],
      now,
    );
    const ref = (id: string, statement: string) => ({
      id,
      title: `${id} title`,
      statement,
      firmness: "firm",
    });
    expect(view as unknown).toStrictEqual({
      version: "kibi.signoff.v1",
      kind: "questions",
      generatedAt: "2026-10-22T09:00:00.000Z",
      level: { level: "test", setting: "the default" },
      questions: [
        {
          statement: "S1",
          id: "REQ-a",
          conflictsWith: ["REQ-b", "REQ-zz"],
          number: 1,
          current: ref("REQ-a", "Refunds need approval."),
          conflicts: [ref("REQ-b", "Refunds are batched.")],
        },
        { statement: "S2", id: "REQ-new", number: 2, conflicts: [] },
        {
          statement: "S3",
          conflictsWith: ["bad id"],
          number: 3,
          conflicts: [],
        },
      ],
      notes: [
        "Question 1: REQ-zz is not a recorded requirement.",
        "Question 3: bad id is not a recorded requirement.",
      ],
    });
    const before = Date.now();
    const live = collectSignoffQuestions(root, [{ statement: "S" }]);
    expect(Date.parse(live.generatedAt)).toBeGreaterThanOrEqual(before);
  });

  test("reads a requirement document once and skips unparsable ones", () => {
    const root = workspace();
    write(root, ".kb/requirements/REQ-bad.md", "---\ntitle: [\n---\n");
    const view = collectSignoffQuestions(
      root,
      [
        { statement: "S", id: "REQ-bad", conflictsWith: ["REQ-bad"] },
        { statement: "T", id: "REQ-bad" },
      ],
      now,
    );
    expect(view.questions.map((q) => "current" in q)).toStrictEqual([
      false,
      false,
    ]);
    expect(view.notes).toStrictEqual([
      "Question 1: REQ-bad is not a recorded requirement.",
    ]);
  });
});

describe("parseSignoffQuestionsInput", () => {
  const fails = (raw: string) => {
    try {
      parseSignoffQuestionsInput(raw);
    } catch (error) {
      expect((error as { code?: string }).code).toBe("VALIDATION_FAILED");
      return (error as Error).message;
    }
    throw new Error("expected a failure");
  };

  test("reads every field, trimmed, from either shape", () => {
    const full = {
      statement: "  Refunds\n need  approval ",
      id: " REQ-a ",
      title: " T ",
      quote: " Q ",
      firmness: " firm ",
      governs: [" src/a.ts ", " "],
      conflictsWith: [" REQ-b "],
      question: " Why? ",
      answer: " Because ",
    };
    const expected = {
      statement: "Refunds need approval",
      id: "REQ-a",
      title: "T",
      quote: "Q",
      firmness: "firm",
      governs: ["src/a.ts"],
      conflictsWith: ["REQ-b"],
      question: "Why?",
      answer: "Because",
    };
    expect(
      parseSignoffQuestionsInput(
        JSON.stringify({ questions: [full] }),
      ) as unknown,
    ).toStrictEqual([expected]);
    expect(
      parseSignoffQuestionsInput(JSON.stringify([full])) as unknown,
    ).toStrictEqual([expected]);
    for (const firmness of ["default", "exploratory"]) {
      expect(
        parseSignoffQuestionsInput(
          JSON.stringify([{ statement: "S", firmness }]),
        ) as unknown,
      ).toStrictEqual([{ statement: "S", firmness }]);
    }
    expect(
      parseSignoffQuestionsInput(
        JSON.stringify([
          {
            statement: "S",
            id: " ",
            title: null,
            governs: [" "],
            conflictsWith: null,
            answer: "",
          },
        ]),
      ),
    ).toStrictEqual([{ statement: "S" }]);
  });

  test("rejects malformed input with the field named", () => {
    expect(fails("{")).toBe(
      `Questions input is not valid JSON: ${(() => {
        try {
          JSON.parse("{");
        } catch (error) {
          return (error as Error).message;
        }
        return "";
      })()}`,
    );
    const shape =
      'Questions input must be {"questions":[...]} or an array with at least one question';
    for (const raw of ["[]", "{}", "null", "5", '{"questions":{}}', '"x"']) {
      expect([raw, fails(raw)]).toStrictEqual([raw, shape]);
    }
    expect(fails("[null]")).toBe("questions[0] must be an object");
    expect(fails('[{"statement":"S"},[]]')).toBe(
      "questions[1] must be an object",
    );
    expect(fails("[5]")).toBe("questions[0] must be an object");
    expect(fails("[{}]")).toBe("questions[0].statement is required");
    expect(fails('[{"statement":" "}]')).toBe(
      "questions[0].statement is required",
    );
    expect(fails('[{"statement":5}]')).toBe(
      "questions[0].statement must be a string",
    );
    expect(fails('[{"statement":"S","firmness":"hard"}]')).toBe(
      "questions[0].firmness must be firm, default or exploratory",
    );
    expect(fails('[{"statement":"S","governs":"a"}]')).toBe(
      "questions[0].governs must be an array of strings",
    );
    expect(fails('[{"statement":"S","conflictsWith":["a",1]}]')).toBe(
      "questions[0].conflictsWith must be an array of strings",
    );
  });
});

describe("a clean working tree on a branch ahead of a default branch", () => {
  const settings = (level?: string) =>
    JSON.stringify(
      level === undefined ? { name: "app" } : { name: "app", kibi: { level } },
    );
  const collect = (root: string, scope: "working" | "staged" = "working") =>
    collectSignoffSummary(root, scope, {
      now,
      loadAffected: async () => new Map(),
    });

  function baseOnMain() {
    const { root, git } = repo();
    write(root, "package.json", settings());
    writeReq(root, "REQ-low", "Low.", { required_evidence: "tested" });
    git("add", ".");
    git("commit", "-qm", "base");
    return { root, git };
  }

  function changeOnFeature(
    root: string,
    git: (...args: string[]) => string,
    withLevel: boolean,
  ) {
    git("checkout", "-q", "-b", "feature");
    if (withLevel) write(root, "package.json", settings("remember"));
    writeReq(root, "REQ-low", "Low.", { required_evidence: "asserted" });
    writeReq(root, "REQ-new", "New.");
    git("add", ".");
    git("commit", "-qm", "feature");
  }

  test("is compared with the merge base: changes, level flip and lowered floor", async () => {
    const { root, git } = baseOnMain();
    changeOnFeature(root, git, true);
    const summary = await collect(root);
    expect(summary.level).toStrictEqual({
      level: "remember",
      setting: "kibi.level in package.json",
      previous: "test",
    });
    expect(summary.decisions).toStrictEqual([
      {
        kind: "level",
        from: "test",
        to: "remember",
        setting: "kibi.level in package.json",
      },
      {
        kind: "evidence",
        requirementId: "REQ-low",
        title: "REQ-low title",
        from: "tested",
        to: "asserted",
      },
    ]);
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([
      ["REQ-new", "new"],
      ["REQ-low", "changed"],
    ]);
    expect(summary.notes).toStrictEqual([]);
  });

  test("lists no level decision when the level did not move", async () => {
    const { root, git } = baseOnMain();
    changeOnFeature(root, git, false);
    const summary = await collect(root);
    expect(summary.level).toStrictEqual({
      level: "test",
      setting: "the default",
    });
    expect(summary.decisions.map((decision) => decision.kind)).toStrictEqual([
      "evidence",
    ]);
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([
      ["REQ-new", "new"],
      ["REQ-low", "changed"],
    ]);
  });

  test("is not compared when the working tree has uncommitted files", async () => {
    const { root, git } = baseOnMain();
    changeOnFeature(root, git, true);
    write(root, "scratch.txt", "x\n");
    const summary = await collect(root);
    expect(summary.level).toStrictEqual({
      level: "remember",
      setting: "kibi.level in package.json",
    });
    expect(summary.decisions).toStrictEqual([]);
    expect(summary.requirements).toStrictEqual([]);
  });

  test("is not compared for the staged scope", async () => {
    const { root, git } = baseOnMain();
    changeOnFeature(root, git, true);
    const summary = await collect(root, "staged");
    expect(summary.decisions).toStrictEqual([]);
    expect(summary.requirements).toStrictEqual([]);
  });

  test("has nothing to compare on the default branch itself", async () => {
    const { root, git } = repo();
    write(root, "package.json", settings("remember"));
    git("add", ".");
    git("commit", "-qm", "base");
    const summary = await collect(root);
    expect(summary).toMatchObject({
      level: { level: "remember", setting: "kibi.level in package.json" },
      decisions: [],
      requirements: [],
      notes: [],
    });
    expect(summary.level).not.toHaveProperty("previous");
  });

  test("has nothing to compare when no default branch exists", async () => {
    const { root, git } = repo();
    git("checkout", "-q", "-b", "trunk");
    write(root, "package.json", settings("remember"));
    git("add", ".");
    git("commit", "-qm", "base");
    const summary = await collect(root);
    expect(summary.decisions).toStrictEqual([]);
    expect(summary.notes).toStrictEqual([]);
  });

  test("skips a default branch that sits at HEAD and uses the next one", async () => {
    const { root, git } = baseOnMain();
    git("checkout", "-q", "-b", "develop");
    writeReq(root, "REQ-new", "New.");
    git("add", ".");
    git("commit", "-qm", "develop");
    git("checkout", "-q", "-b", "feature");
    const summary = await collect(root);
    expect(
      summary.requirements.map((row) => [row.id, row.change]),
    ).toStrictEqual([["REQ-new", "new"]]);
  });
});

describe("the merge base lookup with a scripted git", () => {
  const DIFF = "diff --name-status --no-renames";
  const scripted = (
    responses: Record<string, string | Error>,
    calls: string[],
  ) => {
    return (args: readonly string[]): string => {
      const key = args.join(" ");
      calls.push(key);
      const response = responses[key];
      if (response === undefined || response instanceof Error)
        throw response ?? new Error(`unexpected git ${key}`);
      return response;
    };
  };
  const collect = (root: string, git: (args: readonly string[]) => string) =>
    collectSignoffSummary(root, "working", {
      git,
      now,
      loadAffected: async () => new Map(),
    });
  const listings = (calls: string[]) =>
    calls.filter((call) => call.startsWith(DIFF));
  const clean = {
    "rev-parse --verify --quiet HEAD": "abc\n",
    [`${DIFF} HEAD -- .kb/requirements`]: "",
    "ls-files --others --exclude-standard -- .kb/requirements": "",
  };

  test("trims git output, skips a merge base at HEAD and names a failed listing", async () => {
    const root = workspace();
    const calls: string[] = [];
    const summary = await collect(
      root,
      scripted(
        {
          ...clean,
          "status --porcelain": "\n",
          "rev-parse HEAD": "headsha\n",
          "merge-base HEAD origin/develop": new Error("no such ref"),
          "merge-base HEAD develop": "headsha\n",
          "merge-base HEAD origin/main": "basesha\n",
          [`${DIFF} basesha -- .kb/requirements`]: new Error("listing failed"),
        },
        calls,
      ),
    );
    expect(calls.filter((call) => call.startsWith("merge-base"))).toStrictEqual(
      [
        "merge-base HEAD origin/develop",
        "merge-base HEAD develop",
        "merge-base HEAD origin/main",
      ],
    );
    expect(calls).toContain("show basesha:package.json");
    expect(summary.notes).toContain(
      "Changed requirement documents could not be listed: listing failed",
    );
    expect(
      summary.notes.filter((note) => note.startsWith("Changed requirement")),
    ).toHaveLength(1);
  });

  test("looks for no merge base when git cannot say the tree is clean", async () => {
    for (const status of [
      new Error("no status"),
      " M file.txt\n",
      "?? file.txt\n",
    ]) {
      const calls: string[] = [];
      await collect(
        workspace(),
        scripted({ ...clean, "status --porcelain": status }, calls),
      );
      expect(calls.filter((call) => call.includes("merge-base"))).toStrictEqual(
        [],
      );
      expect(listings(calls)).toStrictEqual([
        `${DIFF} HEAD -- .kb/requirements`,
      ]);
    }
  });

  test("looks for no merge base when HEAD cannot be read", async () => {
    const calls: string[] = [];
    await collect(
      workspace(),
      scripted(
        {
          ...clean,
          "status --porcelain": "",
          "rev-parse HEAD": new Error("no head"),
          "merge-base HEAD origin/develop": "basesha\n",
        },
        calls,
      ),
    );
    expect(calls.filter((call) => call.includes("merge-base"))).toStrictEqual(
      [],
    );
    expect(listings(calls)).toStrictEqual([`${DIFF} HEAD -- .kb/requirements`]);
  });

  test("names a failed listing once when there is no merge base to retry against", async () => {
    const summary = await collect(
      workspace(),
      scripted(
        {
          "rev-parse --verify --quiet HEAD": "abc\n",
          [`${DIFF} HEAD -- .kb/requirements`]: new Error("listing failed"),
          "status --porcelain": "",
          "rev-parse HEAD": "headsha\n",
        },
        [],
      ),
    );
    expect(
      summary.notes.filter((note) => note.startsWith("Changed requirement")),
    ).toStrictEqual([
      "Changed requirement documents could not be listed: listing failed",
    ]);
  });

  test("does not ask for a merge base when the tree already holds a level change", async () => {
    const root = workspace();
    write(
      root,
      "package.json",
      JSON.stringify({ kibi: { level: "remember" } }),
    );
    const calls: string[] = [];
    const summary = await collect(
      root,
      scripted(
        {
          ...clean,
          "show HEAD:package.json": JSON.stringify({ name: "app" }),
          "status --porcelain": "",
          "rev-parse HEAD": "headsha\n",
          "merge-base HEAD origin/develop": "basesha\n",
        },
        calls,
      ),
    );
    expect(summary.decisions.map((decision) => decision.kind)).toStrictEqual([
      "level",
    ]);
    expect(calls).not.toContain("status --porcelain");
  });
});

describe("signoffLevel", () => {
  test("compares with HEAD unless told another base", () => {
    const calls: string[] = [];
    const git = (args: readonly string[]): string => {
      calls.push(args.join(" "));
      throw new Error("no such file");
    };
    expect(signoffLevel(workspace(), git, "working", true)).toStrictEqual({
      level: { level: "test", setting: "the default" },
    });
    expect(calls).toStrictEqual([
      "show HEAD:package.json",
      "show HEAD:.kb/setup.json",
    ]);
    calls.length = 0;
    signoffLevel(workspace(), git, "working", true, "basesha");
    expect(calls).toStrictEqual([
      "show basesha:package.json",
      "show basesha:.kb/setup.json",
    ]);
  });
});

describe("conflictRef", () => {
  const rule = "Uploads keep their name.";
  const entity = (id: string) =>
    ({ id, type: "req", title: "T", semantic_text: rule }) as never;

  test("names the commit behind the first linked code, when there is one", () => {
    const { root, git } = repo();
    git("config", "user.name", "t");
    git("config", "user.email", "t@example.com");
    const put = (file: string, text: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    };
    const save = (message: string) => {
      git("add", "-A");
      git("commit", "-qm", message);
      return git("rev-parse", "--short", "HEAD").trim();
    };
    const two = (top: string, bottom: string) =>
      `function top() {\n  return "${top}";\n}\n\n\n\n\n\n\n\nfunction bottom() {\n  return "${bottom}";\n}\n`;
    put(".kb/manifest.json", "{}\n");
    put("src/two.ts", two("a", "a"));
    save("feat: both");
    put("src/two.ts", two("b", "a"));
    const top = save("fix: top");
    put("src/two.ts", two("b", "b"));
    const bottom = save("fix: bottom");
    const symbol = (id: string, file: string, lines: string) =>
      `  - id: SYM-${id}\n    title: ${id}\n    sourceFile: ${file}\n${lines}    relationships:\n      - type: implements\n        target: ${id}\n`;
    put(
      ".kb/symbols.yaml",
      `symbols:\n${symbol("REQ-span", "src/two.ts", "    sourceLine: 1\n    sourceEndLine: 3\n")}${symbol("REQ-file", "src/two.ts", "    sourceLine: 1\n")}${symbol("REQ-lost", "src/none.ts", "")}`,
    );
    expect(conflictRef(root, entity("REQ-span")).codeOrigin).toBe(
      `src/two.ts: ${top} "fix: top"`,
    );
    expect(conflictRef(root, entity("REQ-file")).codeOrigin).toBe(
      `src/two.ts: ${bottom} "fix: bottom"`,
    );
    for (const id of ["REQ-lost", "REQ-unlinked"]) {
      const ref = conflictRef(root, entity(id));
      expect(ref).toMatchObject({ id, statement: rule });
      expect(ref).not.toHaveProperty("codeOrigin");
    }
  });
});

describe("an open assumption in the view", () => {
  test("says the change was made where that side was taken", async () => {
    const { root, git } = repo();
    const statement = "Uploads keep their name.";
    writeReq(root, "REQ-upload", statement);
    git("add", "-A");
    git("commit", "-q", "-m", "record");
    write(
      root,
      assumptionPath(
        "REQ-upload",
        "code_contradiction",
        "src/upload.ts",
        "upload",
      ) as string,
      serializeAssumption({
        version: ASSUMPTION_VERSION,
        kind: "code_contradiction",
        requirementId: "REQ-upload",
        statementHash: firmEditStatementHash(statement),
        question: "Keep the rename?",
        recommendation: "Rename.",
        rollback: [],
        recordedAt: "2026-11-16T00:00:00.000Z",
        sourceFile: "src/upload.ts",
        symbol: "upload",
        behaviourCommit: "abc1234",
        side: "make_change",
      }),
    );
    const view = await collectSignoffSummary(root, "working", { now });
    expect(view.assumptions?.[0]?.took).toBe("made the change");
  });
});

describe("the rows of open assumptions", () => {
  test("carry exactly what each record holds", async () => {
    const { root, git } = repo();
    const statement = "Uploads keep their name.";
    for (const id of ["REQ-a", "REQ-b", "REQ-c"]) writeReq(root, id, statement);
    git("add", "-A");
    git("commit", "-q", "-m", "record");
    const recordedHead = git("rev-parse", "HEAD").trim();
    git("commit", "-q", "--allow-empty", "-m", "work");
    const work = git("rev-parse", "--short", "HEAD").trim();
    const record = (
      requirementId: string,
      kind: string,
      fields: Record<string, unknown>,
    ) =>
      write(
        root,
        assumptionPath(requirementId, kind) as string,
        serializeAssumption({
          version: ASSUMPTION_VERSION,
          kind,
          requirementId,
          statementHash: firmEditStatementHash(statement),
          question: "Which?",
          recommendation: "Keep.",
          rollback: [],
          recordedAt: "2026-11-16T00:00:00.000Z",
          ...fields,
        }),
      );
    record("REQ-a", "code_contradiction", {
      sourceFile: "src/upload.ts",
      symbol: "upload",
      behaviourCommit: "abc1234",
      behaviourSubject: "feat: rename",
      side: "keep_code",
      rollback: [work],
      recordedHead,
    });
    record("REQ-b", "later_kind", {});
    record("REQ-c", "later_kind", { behaviourCommit: "def5678" });
    const view = await collectSignoffSummary(root, "working", { now });
    const confirm = (id: string) =>
      `say so: a "holds" verdict with your words, or a requirement that supersedes ${id}`;
    const plain = { question: "Which?", recommendation: "Keep." };
    expect(view.assumptions).toStrictEqual([
      {
        requirement: "REQ-a",
        ...plain,
        took: "kept the code",
        code: "upload in src/upload.ts",
        behaviourCommit: 'abc1234 "feat: rename"',
        confirm: confirm("REQ-a"),
        reverse: `git revert ${work}`,
      },
      {
        requirement: "REQ-b",
        ...plain,
        confirm: confirm("REQ-b"),
        reverse: "undo the uncommitted edit",
      },
      {
        requirement: "REQ-c",
        ...plain,
        behaviourCommit: "def5678",
        confirm: confirm("REQ-c"),
        reverse: "undo the uncommitted edit",
      },
    ]);
  });
});

describe("open contradictions in the summary", () => {
  const RULE = "Refunds need approval.";
  const contradict = (
    root: string,
    symbol: string,
    extra: Partial<CodeContradiction> = {},
  ) =>
    write(
      root,
      codeContradictionPath("REQ-a", "src/a.ts", symbol) as string,
      serializeCodeContradiction({
        version: 1,
        requirementId: "REQ-a",
        sourceFile: "src/a.ts",
        symbol,
        note: "Pays\n  unapproved.",
        statementHash: firmEditStatementHash(RULE),
        codeHash: "sha256:x",
        startLine: 1,
        endLine: 1,
        recordedAt: "2026-01-01",
        ...extra,
      }),
    );
  const confirm =
    'say which holds: a "holds" verdict with your words, or a requirement that supersedes REQ-a';
  const rows = async (root: string) =>
    (await collectSignoffSummary(root, "working", { now })).contradictions;

  test("name the commit and the question they have, and only those", async () => {
    const { root, git } = repo();
    write(root, "src/a.ts", "export const pay = 1;\n");
    git("add", ".");
    git("commit", "-q", "-m", "feat: pay");
    const head = git("rev-parse", "--short", "HEAD").trim();
    writeReq(root, "REQ-a", RULE, { firmness: "firm" });
    expect(await rows(root)).toBeUndefined();
    contradict(root, "asked", {
      behaviourCommit: "abc1234",
      behaviourSubject: "fix: pay",
      conflictQuestion: "Approve\n  first?",
    });
    contradict(root, "bare", { behaviourCommit: "def5678" });
    contradict(root, "old");
    const row = { requirement: "REQ-a", note: "Pays unapproved.", confirm };
    expect(await rows(root)).toEqual(
      expect.arrayContaining([
        {
          ...row,
          code: "asked in src/a.ts",
          behaviourCommit: 'abc1234 "fix: pay"',
          question: "Approve first?",
        },
        {
          ...row,
          code: "bare in src/a.ts",
          behaviourCommit: 'def5678 ""',
        },
        {
          ...row,
          code: "old in src/a.ts",
          behaviourCommit: `${head} "feat: pay"`,
        },
      ]),
    );
  });

  test("take a record without a commit to the lines it covers", async () => {
    const { root, git } = repo();
    const line = (lines: string[], message: string) => {
      write(root, "src/a.ts", `${lines.join("\n")}\n`);
      git("add", "src/a.ts");
      git("commit", "-q", "-m", message);
    };
    const first = "export const refunds = approval;";
    const second = "export const x = 1;";
    line([first], "feat: refunds");
    const made = git("rev-parse", "--short", "HEAD").trim();
    line([first, second], "chore: x");
    line(
      [first, second, "export const refundsApproval = refunds;"],
      "feat: elsewhere",
    );
    writeReq(root, "REQ-a", RULE, { firmness: "firm" });
    contradict(root, "old", { startLine: 1, endLine: 2 });
    expect((await rows(root))?.[0]?.behaviourCommit).toBe(
      `${made} "feat: refunds"`,
    );
  });

  test("name no commit where Git has none", async () => {
    const root = workspace();
    write(root, "src/a.ts", "export const pay = 1;\n");
    writeReq(root, "REQ-a", RULE, { firmness: "firm" });
    contradict(root, "old");
    expect(await rows(root)).toStrictEqual([
      {
        requirement: "REQ-a",
        code: "old in src/a.ts",
        note: "Pays unapproved.",
        confirm,
      },
    ]);
  });
});
