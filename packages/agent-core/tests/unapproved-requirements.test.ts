import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  APPROVAL_CLOCK_SKEW_MS,
  UNAPPROVED_IMPLEMENTED_GRACE_DAYS,
  approvalDateProblem,
  pastApprovalGrace,
} from "../src/approval-clock.js";
import {
  ASSUMPTION_ANSWER_STEPS,
  assumptionSubject,
  describeAssumption,
  openAssumptions,
  pullRequestRefusal,
} from "../src/assumptions.js";
import { branchBase, defaultBranches, gitText } from "../src/default-branch.js";
import { firmEditStatementHash } from "../src/firm-edit-review.js";
import { kbSchemaVersion } from "../src/kb-schema.js";
import { unapprovedRequirements } from "../src/unapproved-requirements.js";

const ID = "REQ-inline";
const DOC = `.kb/requirements/${ID}.md`;
const OLD = "2020-01-01T00:00:00Z";
const NOW = new Date("2026-01-01T00:00:00Z");

let root: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

type Doc = Partial<{
  id: string;
  title: string;
  status: string;
  priority: string;
  firmness: string;
  evidence: string;
  origin: string;
  extra: string;
  body: string;
}>;

function requirement(doc: Doc = {}): string {
  const rows = [
    doc.id === "" ? undefined : `id: ${doc.id ?? ID}`,
    doc.title === "" ? undefined : `title: ${doc.title ?? "Inline"}`,
    `status: ${doc.status ?? "open"}`,
    `priority: ${doc.priority ?? "must"}`,
    doc.firmness && `firmness: ${doc.firmness}`,
    doc.evidence && `required_evidence: ${doc.evidence}`,
    `origin: ${doc.origin ?? `{kind: agent, recorded_at: '${OLD}'}`}`,
    doc.extra,
  ].filter(Boolean);
  return `---\n${rows.join("\n")}\n---\n\n${doc.body ?? "Serve it inline."}\n`;
}

function symbols(...rows: [string, string, string, string][]): string {
  return `symbols:\n${rows
    .map(
      ([id, file, type, target]) =>
        `  - id: ${id}\n    title: ${id}\n    sourceFile: ${file}\n    relationships:\n      - type: ${type}\n        target: ${target}\n`,
    )
    .join("")}`;
}

const listed = (options: Parameters<typeof unapprovedRequirements>[1] = {}) =>
  unapprovedRequirements(root, { now: NOW, env: {}, ...options });
const ids = () => listed().map((item) => item.requirementId);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-unapproved-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(".kb/manifest.json", JSON.stringify({ schemaVersion: 23 }));
  write(
    ".kb/symbols.yaml",
    symbols(["SYM-serve", "src/serve.ts", "implements", ID]),
  );
  write("src/serve.ts", "export const serve = 1;\n");
  commit("base");
  git("checkout", "-q", "-b", "work");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the approval clock", () => {
  const at = "2026-01-15T00:00:00.000Z";

  test("is old only after the whole grace period", () => {
    expect(UNAPPROVED_IMPLEMENTED_GRACE_DAYS).toBe(14);
    expect(pastApprovalGrace("2026-01-01T00:00:00.000Z", at)).toBe(false);
    expect(pastApprovalGrace("2025-12-31T23:59:59.999Z", at)).toBe(true);
    expect(pastApprovalGrace("2026-01-14", at)).toBe(false);
  });

  test("counts an unusable date or check time as old", () => {
    for (const since of ["", "yesterday", "2026-02-30", "2026-13-01"])
      expect(pastApprovalGrace(since, at)).toBe(true);
    expect(pastApprovalGrace("2026-01-14", "no time")).toBe(true);
    expect(pastApprovalGrace("2027-01-01", at)).toBe(true);
  });

  test("names why a date cannot start the clock", () => {
    for (const value of [
      "2026-01-01",
      "2026-01-01T10:00",
      "2026-01-01 10:00:00.123Z",
      "2026-01-01T10:00:00+01:00",
      "2026-01-01T10:00:00-0100",
    ])
      expect(approvalDateProblem(value, at)).toBeUndefined();
    for (const value of [
      "x2026-01-01",
      "2026-01-01x",
      "January 1, 2026",
      "2026-02-30",
      "2026-1-1",
      "2026-01-01T23:60",
    ])
      expect(approvalDateProblem(value, at)).toBe("not-a-date");
    expect(APPROVAL_CLOCK_SKEW_MS).toBe(86_400_000);
    expect(approvalDateProblem("2026-01-16T00:00:00.000Z", at)).toBeUndefined();
    expect(approvalDateProblem("2026-01-16T00:00:00.001Z", at)).toBe("future");
  });
});

describe("the branch's base", () => {
  test("reads git, or nothing outside a repository", () => {
    expect(gitText(root, ["rev-parse", "--abbrev-ref", "HEAD"])).toBe("work");
    expect(gitText(root, ["rev-parse", "--verify", "nope"])).toBeUndefined();
  });

  test("is where the branch left the default branch", () => {
    const base = git("rev-parse", "HEAD");
    write("a.txt", "a");
    commit("work");
    expect(defaultBranches(root)).toEqual(["main", "master"]);
    expect(branchBase(root, "HEAD", {})).toBe(base);
  });

  test("prefers the pull request's base, then the remote's default", () => {
    const first = git("rev-parse", "HEAD");
    write("a.txt", "a");
    commit("second");
    const second = git("rev-parse", "HEAD");
    git("update-ref", "refs/remotes/origin/main", second);
    git("update-ref", "refs/remotes/origin/release", first);
    write("b.txt", "b");
    commit("third");
    expect(branchBase(root, "HEAD", {})).toBe(second);
    expect(branchBase(root, "HEAD", { GITHUB_BASE_REF: "release" })).toBe(
      first,
    );
    git(
      "symbolic-ref",
      "refs/remotes/origin/HEAD",
      "refs/remotes/origin/release",
    );
    expect(defaultBranches(root)).toEqual(["release"]);
    expect(branchBase(root, "HEAD", {})).toBe(first);
  });

  test("starts from HEAD and this process's environment by default", () => {
    const base = git("rev-parse", "HEAD");
    write("a.txt", "a");
    commit("work");
    expect(branchBase(root)).toBe(base);
  });

  test("is the head itself where no default branch is known", () => {
    git("branch", "-q", "-D", "main");
    expect(branchBase(root, "HEAD", {})).toBe("HEAD");
  });
});

describe("the manifest's schema", () => {
  test("is read, and 0 when none is recorded", () => {
    expect(kbSchemaVersion(root)).toBe(23);
    write(".kb/manifest.json", JSON.stringify({ schemaVersion: "23" }));
    expect(kbSchemaVersion(root)).toBe(0);
    unlinkSync(path.join(root, ".kb/manifest.json"));
    expect(kbSchemaVersion(root)).toBe(0);
  });
});

describe("unapproved requirements of the branch", () => {
  test("lists an added one with the commits that carry it", () => {
    write(DOC, requirement());
    const recorded = commit("record");
    write("src/serve.ts", "export const serve = 2;\n");
    const implemented = commit("implement");
    write("other.txt", "x");
    commit("unrelated");

    expect(listed()).toEqual([
      {
        requirementId: ID,
        title: "Inline",
        statementHash: firmEditStatementHash("Serve it inline."),
        since: OLD,
        rollback: [implemented, recorded],
      },
    ]);
  });

  test("lists an uncommitted and an untracked one", () => {
    write(DOC, requirement());
    expect(listed()).toMatchObject([{ requirementId: ID, rollback: [] }]);
    git("add", "-A");
    expect(ids()).toEqual([ID]);
  });

  test("needs schema 15", () => {
    write(DOC, requirement());
    write(".kb/manifest.json", JSON.stringify({ schemaVersion: 14 }));
    expect(ids()).toEqual([]);
    write(".kb/manifest.json", JSON.stringify({ schemaVersion: 15 }));
    expect(ids()).toEqual([ID]);
  });

  test("is gone once a person approved it", () => {
    write(
      DOC,
      requirement({
        origin: `{kind: agent, approved_by: Ann, recorded_at: '${OLD}'}`,
      }),
    );
    expect(ids()).toEqual([]);
    write(
      DOC,
      requirement({
        origin: `{kind: agent, approved_by: ' ', recorded_at: '${OLD}'}`,
      }),
    );
    expect(ids()).toEqual([ID]);
  });

  test("judges only current must requirements an agent wrote", () => {
    for (const doc of [
      { priority: "should" },
      { priority: "must-not-apply" },
      { status: "rejected" },
      { status: "deprecated" },
      { origin: "{kind: human}" },
      { extra: "proof_exempt: true\nproof_exempt_reason: manual" },
      { extra: "proof_exempt: yes\nproof_exempt_reason: manual" },
    ] satisfies Doc[]) {
      write(DOC, requirement(doc));
      expect([doc, ids()]).toEqual([doc, []]);
    }
    for (const doc of [
      { priority: "p0-must" },
      { status: "in_progress" },
      { status: "closed" },
      { status: "active" },
      { status: "approved" },
      { extra: "proof_exempt: true" },
      { extra: "proof_exempt: true\nproof_exempt_reason: ' '" },
      { extra: "proof_exempt: untrue\nproof_exempt_reason: manual" },
      { extra: "proof_exempt: true-ish\nproof_exempt_reason: manual" },
    ] satisfies Doc[]) {
      write(DOC, requirement(doc));
      expect([doc, ids()]).toEqual([doc, [ID]]);
    }
  });

  test("starts the clock at origin.recorded_at, else created_at", () => {
    const fresh = "2025-12-25T00:00:00Z";
    write(
      DOC,
      requirement({ origin: `{kind: agent, recorded_at: '${fresh}'}` }),
    );
    expect(ids()).toEqual([]);
    write(
      DOC,
      requirement({ origin: "{kind: agent}", extra: `created_at: '${fresh}'` }),
    );
    expect(ids()).toEqual([]);
    write(
      DOC,
      requirement({ origin: "{kind: agent}", extra: `created_at: '${OLD}'` }),
    );
    expect(listed()).toMatchObject([{ since: OLD }]);
    write(DOC, requirement({ origin: "{kind: agent}" }));
    expect(listed()).toMatchObject([{ since: "" }]);
  });

  test("judges the age at the current time by default", () => {
    write(DOC, requirement());
    expect(unapprovedRequirements(root)).toHaveLength(1);
    write(
      DOC,
      requirement({
        origin: `{kind: agent, recorded_at: '${new Date().toISOString()}'}`,
      }),
    );
    expect(unapprovedRequirements(root)).toEqual([]);
  });

  test("touches a requirement by the fields its floor reads, not its text", () => {
    git("checkout", "-q", "main");
    write(DOC, requirement());
    commit("on the default branch");
    git("checkout", "-q", "-B", "work");
    expect(ids()).toEqual([]);
    write(DOC, requirement({ title: "Renamed", body: "Other words." }));
    commit("reword");
    expect(ids()).toEqual([]);
    for (const doc of [
      { status: "in_progress" },
      { priority: "p0-must" },
      { firmness: "default" },
      { evidence: "tested" },
      { origin: `{kind: agent, recorded_at: '${OLD}', ref: ticket}` },
    ] satisfies Doc[]) {
      write(DOC, requirement(doc));
      expect([doc, ids()]).toEqual([doc, [ID]]);
    }
  });

  test("lists one that replaces front matter that was no mapping", () => {
    git("checkout", "-q", "main");
    write(DOC, "---\nnull\n---\n");
    commit("an empty document");
    git("checkout", "-q", "-B", "work");
    write(DOC, requirement());
    expect(ids()).toEqual([ID]);
  });

  test("skips a deleted, unreadable or non-document file", () => {
    write(".kb/requirements/note.txt", requirement());
    write(".kb/requirements/REQ-bad.md", "---\n: [\n---\n");
    write(".kb/requirements/REQ-plain.md", "no front matter\n");
    expect(ids()).toEqual([]);
    write(DOC, requirement());
    commit("record");
    git("checkout", "-q", "main");
    git("merge", "-q", "--ff-only", "work");
    unlinkSync(path.join(root, DOC));
    expect(ids()).toEqual([]);
  });

  test("names a document without id or title by its file", () => {
    write(DOC, requirement({ id: "", title: "" }));
    expect(listed()).toMatchObject([{ requirementId: ID, title: ID }]);
  });

  test("skips a superseded one", () => {
    write(DOC, requirement({ status: "closed" }));
    write(
      ".kb/requirements/REQ-next.md",
      requirement({
        id: "REQ-next",
        origin: "{kind: human}",
        extra: `links:\n  - type: supersedes\n    target: ${ID}`,
      }),
    );
    expect(ids()).toEqual([]);
  });

  test("needs production code that implements it", () => {
    write(DOC, requirement());
    unlinkSync(path.join(root, ".kb/symbols.yaml"));
    expect(ids()).toEqual([]);
    write(
      ".kb/symbols.yaml",
      symbols(
        ["SYM-covered", "src/a.ts", "covered_by", ID],
        ["SYM-other", "src/a.ts", "implements", "REQ-else"],
      ),
    );
    expect(ids()).toEqual([]);
    write(
      ".kb/symbols.yaml",
      `${symbols(["SYM-test", "tests/a.test.ts", "implements", ID])}      - type: executable_for\n        target: TEST-a\n`,
    );
    expect(ids()).toEqual([]);
  });

  test("reads nothing from front matter that is not a mapping", () => {
    for (const text of [
      "---\nnull\n---\n",
      "---\njust words\n---\n",
      `intro\n${requirement()}`,
      requirement().replace(/origin: .*\n/, ""),
    ]) {
      write(DOC, text);
      expect([text, ids()]).toEqual([text, []]);
    }
    write(DOC, requirement().split("\n\n")[0] as string);
    expect(ids()).toEqual([ID]);
  });

  test("names no commits where the repository has none yet", () => {
    rmSync(path.join(root, ".git"), { recursive: true, force: true });
    git("init", "-q", "-b", "main");
    write(DOC, requirement());
    expect(listed()).toMatchObject([{ requirementId: ID, rollback: [] }]);
  });

  test("reads a commit from another branch", () => {
    write(DOC, requirement());
    const recorded = commit("record");
    const full = git("rev-parse", "HEAD");
    git("checkout", "-q", "main");
    expect(listed({ commit: full })).toMatchObject([
      {
        requirementId: ID,
        statementHash: firmEditStatementHash(""),
        rollback: [recorded],
      },
    ]);
  });

  test("leaves out one no code implements beside one that is", () => {
    write(DOC, requirement());
    write(".kb/requirements/REQ-bare.md", requirement({ id: "REQ-bare" }));
    write(".kb/requirements/REQ-z.md", requirement({ id: "REQ-z" }));
    expect(ids()).toEqual([ID]);
  });

  test("orders several by id, not by file name", () => {
    write(
      ".kb/symbols.yaml",
      symbols(
        ["SYM-z", "src/z.ts", "implements", "REQ-z"],
        ["SYM-a", "src/a.ts", "implements", "REQ-a"],
      ),
    );
    write(".kb/requirements/REQ-1.md", requirement({ id: "REQ-z" }));
    write(".kb/requirements/REQ-2.md", requirement({ id: "REQ-a" }));
    expect(ids()).toEqual(["REQ-a", "REQ-z"]);
    // The statement is resolved by front-matter id even when the filename stem differs.
    expect(listed()[0]?.statementHash).toBe(
      firmEditStatementHash("Serve it inline."),
    );
  });

  test("orders several by id", () => {
    write(
      ".kb/symbols.yaml",
      symbols(
        ["SYM-b", "src/b.ts", "implements", "REQ-b"],
        ["SYM-a", "src/a.ts", "implements", "REQ-a"],
      ),
    );
    write(".kb/requirements/REQ-b.md", requirement({ id: "REQ-b" }));
    write(".kb/requirements/REQ-a.md", requirement({ id: "REQ-a" }));
    expect(ids()).toEqual(["REQ-a", "REQ-b"]);
  });

  test("reads non-ASCII and quote-containing requirement filenames", () => {
    const cafeFile = ".kb/requirements/café-rule.md";
    const quotedFile = '.kb/requirements/rule-"quoted".md';
    write(
      ".kb/symbols.yaml",
      symbols(
        ["SYM-cafe", "src/cafe.ts", "implements", "REQ-cafe-old"],
        ["SYM-quoted", "src/quoted.ts", "implements", "REQ-quoted"],
      ),
    );
    const cafeDoc = requirement({
      id: "REQ-cafe-old",
      title: "Café old rule",
    }).replace(/\n/g, "\r\n");
    const quotedDoc = requirement({
      id: "REQ-quoted",
      title: "Quoted rule",
    });
    write(cafeFile, cafeDoc);
    write(quotedFile, quotedDoc);
    // Untracked non-ASCII and quote-containing filenames are listed.
    expect(ids()).toEqual(["REQ-cafe-old", "REQ-quoted"]);
    expect(openAssumptions(root).map((item) => item.requirementId)).toEqual([
      "REQ-cafe-old",
      "REQ-quoted",
    ]);

    const recorded = commit("add non-ascii and quoted requirements");
    // Committed diff also preserves non-ASCII and quote-containing filenames.
    expect(listed()).toMatchObject([
      {
        requirementId: "REQ-cafe-old",
        title: "Café old rule",
        rollback: [recorded],
      },
      {
        requirementId: "REQ-quoted",
        title: "Quoted rule",
        rollback: [recorded],
      },
    ]);
    expect(openAssumptions(root).map((item) => item.requirementId)).toEqual([
      "REQ-cafe-old",
      "REQ-quoted",
    ]);
  });

  test("reads a commit's own files when one is named", () => {
    write(DOC, requirement());
    const recorded = commit("record");
    const full = git("rev-parse", "HEAD");
    write(DOC, requirement({ origin: "{kind: human}" }));
    write(".kb/symbols.yaml", "symbols: []\n");
    write(".kb/requirements/REQ-new.md", requirement({ id: "REQ-new" }));

    expect(listed({ commit: full })).toMatchObject([
      { requirementId: ID, rollback: [recorded] },
    ]);
    expect(ids()).toEqual([]);
  });
});

describe("as an open assumption", () => {
  test("is listed with the question, recommendation and rollback", () => {
    write(DOC, requirement());
    const recorded = commit("record");

    const [item] = openAssumptions(root);
    expect(item).toEqual({
      version: 1,
      kind: "unapproved_requirement",
      requirementId: ID,
      statementHash: firmEditStatementHash("Serve it inline."),
      question: `Do you approve ${ID} ("Inline") as written? An agent wrote it, code implements it and no person has approved it in 14 days.`,
      recommendation:
        "Approve it if it states the intended behaviour, and record origin.approved_by with those words; otherwise fix it, or lower its priority from must.",
      rollback: [recorded],
      recordedAt: OLD,
    });
    expect(assumptionSubject(item as never)).toBe(ID);
    expect(describeAssumption(item as never)).toContain(
      `Roll back: git revert ${recorded}.`,
    );
    expect(
      pullRequestRefusal(root, "Bash", { command: "gh pr create" }),
    ).toContain(`Do you approve ${ID}`);
  });

  test("is answered by recording the approval", () => {
    expect(ASSUMPTION_ANSWER_STEPS).toContain(
      "approve an unapproved requirement by recording origin.approved_by",
    );
  });

  test("closes when the approval is recorded", () => {
    write(DOC, requirement());
    commit("record");
    write(
      DOC,
      requirement({
        origin: `{kind: agent, approved_by: Ann, recorded_at: '${OLD}'}`,
      }),
    );
    expect(openAssumptions(root)).toEqual([]);
  });

  test("closes when the change no longer touches the requirement", () => {
    write(DOC, requirement());
    commit("on the default branch");
    git("checkout", "-q", "main");
    git("merge", "-q", "--ff-only", "work");
    git("checkout", "-q", "work");
    write(DOC, requirement({ priority: "p0-must" }));
    commit("move");
    expect(openAssumptions(root)).toHaveLength(1);
    write(DOC, requirement());
    commit("move back");
    expect(openAssumptions(root)).toEqual([]);
  });
});
