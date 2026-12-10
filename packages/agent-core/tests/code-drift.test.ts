import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CODE_CONTRADICTION_VERSION,
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions";
import {
  clearCodeChangeMemo,
  codeChangedAfterRecord,
  describeCodeChange,
  describeCodeChangeShort,
  originRef,
} from "../src/code-drift";
import { firmEditStatementHash } from "../src/firm-edit-review";
import { linkedCodeOf, readEntitySummary } from "../src/knowledge-index";
import { describeEntity } from "../src/snippets";

const dirs: string[] = [];
afterEach(() => {
  clearCodeChangeMemo();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

const STATEMENT = "A default value, please-change-me, stays in place.";

function git(root: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
    },
  });
}

function write(root: string, file: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

function commit(root: string, message: string, date: string): void {
  git(root, "add", "-A");
  execFileSync("git", ["commit", "-q", "-m", message], {
    cwd: root,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    },
  });
}

/**
 * A repository where `config` gets a default in #10, loses it in #11 (with a
 * changeset), and is reformatted by a chore; the requirement recording #10 is
 * written last, as an onboarding from history would write it.
 */
function repository(origin = "  ref: 'merged pull requests: #10'"): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-code-drift-"));
  dirs.push(root);
  git(root, "init", "-q", "-b", "main");
  write(
    root,
    "src/config.ts",
    "export const config = {\n  secret: 'please-change-me',\n};\n",
  );
  commit(
    root,
    "feat(config): add a default secret (#10)",
    "2026-01-01T00:00:00Z",
  );
  write(
    root,
    "src/config.ts",
    "export const config = {\n  secret: undefined,\n};\n",
  );
  write(
    root,
    ".changeset/no-default.md",
    "---\n---\nThe default secret is removed after a disclosure.\n",
  );
  commit(
    root,
    "fix(config): no longer use a default secret (#11)",
    "2026-02-01T00:00:00Z",
  );
  write(
    root,
    "src/config.ts",
    "export const config = {\n  secret: undefined ,\n};\n",
  );
  commit(root, "chore(lint): reformat (#12)", "2026-03-01T00:00:00Z");
  write(
    root,
    ".kb/requirements/REQ-a.md",
    `---\nid: REQ-a\ntitle: Default stays\nstatus: active\nfirmness: firm\nsemantic_text: ${STATEMENT}\norigin:\n  kind: import\n${origin}\n  recorded_at: '2026-04-01T00:00:00Z'\n---\n\n${STATEMENT}\n`,
  );
  write(
    root,
    ".kb/symbols.yaml",
    "symbols:\n  - id: SYM-config\n    title: config\n    sourceFile: src/config.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n",
  );
  write(
    root,
    ".kb/symbol-coordinates.yaml",
    "coordinates:\n  SYM-config:\n    sourceFile: src/config.ts\n    sourceLine: 1\n    sourceEndLine: 3\n",
  );
  commit(root, "chore(kb): onboard the knowledge base", "2026-04-01T00:00:00Z");
  return root;
}

function changed(root: string) {
  const document = fs.readFileSync(
    path.join(root, ".kb/requirements/REQ-a.md"),
    "utf8",
  );
  return codeChangedAfterRecord(
    root,
    "REQ-a",
    document,
    linkedCodeOf(root, "REQ-a"),
  );
}

describe("code changed after the change a requirement records", () => {
  test("reads the origin reference in block and flow front matter", () => {
    expect(
      originRef(
        "---\norigin:\n  kind: import\n  ref: 'pull requests: #892'\n---\n",
      ),
    ).toBe("pull requests: #892");
    expect(originRef("---\norigin: { kind: agent, ref: abc1234 }\n---\n")).toBe(
      "abc1234",
    );
    expect(originRef("---\nid: REQ-a\n---\n")).toBeUndefined();
  });

  test("names the behaviour change after the cited pull request, with its changeset, and skips chores", () => {
    const root = repository();
    const change = changed(root);
    expect(change?.anchor).toBe("#10");
    expect(change?.changes.map((c) => c.subject)).toEqual([
      "fix(config): no longer use a default secret (#11)",
    ]);
    expect(change?.changes[0]?.notes).toEqual([".changeset/no-default.md"]);
    expect(describeCodeChange(change as NonNullable<typeof change>)).toContain(
      "after the change it records (#10)",
    );
  });

  test("puts the requirement in doubt wherever it is described", () => {
    const root = repository();
    const summary = readEntitySummary(root, "REQ-a");
    expect(summary.codeChanged?.anchor).toBe("#10");
    expect(describeEntity(summary)).toContain(
      "[firm, but in doubt: its code changed after the change it records (#10)",
    );
  });

  test("a requirement that cites nothing is anchored on the commit that added it", () => {
    const root = repository("  ref: 'onboarding'");
    // Every code change came before the requirement was added.
    expect(changed(root)).toBeUndefined();
  });

  test("a statement restated in the commit that changed its code is current as of that commit", () => {
    const root = repository();
    const restated = "No default secret: the secret must be set.";
    write(
      root,
      "src/config.ts",
      "export const config = {\n  secret: process.env.SECRET,\n};\n",
    );
    write(
      root,
      ".kb/requirements/REQ-a.md",
      `---\nid: REQ-a\ntitle: Secret must be set\nstatus: active\nfirmness: firm\nsemantic_text: ${restated}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n  recorded_at: '2026-04-01T00:00:00Z'\n---\n\n${restated}\n`,
    );
    commit(
      root,
      "feat(config): read the secret from the environment",
      "2026-05-01T00:00:00Z",
    );
    // The commit changed the code and restated the record together, so the earlier changes are what it describes.
    expect(changed(root)).toBeUndefined();

    write(
      root,
      "src/config.ts",
      "export const config = {\n  secret: process.env.SECRET ?? 'set-me',\n};\n",
    );
    commit(
      root,
      "fix(config): fall back to a default secret",
      "2026-06-01T00:00:00Z",
    );
    const change = changed(root);
    expect(change?.anchor).toMatch(/^restated in [0-9a-f]{8}$/);
    expect(change?.changes.map((c) => c.subject)).toEqual([
      "fix(config): fall back to a default secret",
    ]);
  });

  test("a later edit that keeps the statement does not move the anchor", () => {
    const root = repository();
    const document = fs.readFileSync(
      path.join(root, ".kb/requirements/REQ-a.md"),
      "utf8",
    );
    write(
      root,
      ".kb/requirements/REQ-a.md",
      document.replace("title: Default stays", "title: The default stays"),
    );
    commit(root, "chore(kb): retitle", "2026-05-01T00:00:00Z");
    expect(changed(root)?.anchor).toBe("#10");
  });

  test("the person's confirmation that it holds, after the change, clears it", () => {
    const root = repository();
    const file = codeContradictionPath(
      "REQ-a",
      "src/config.ts",
      "config",
    ) as string;
    write(
      root,
      file,
      serializeCodeContradiction({
        version: CODE_CONTRADICTION_VERSION,
        requirementId: "REQ-a",
        sourceFile: "src/config.ts",
        symbol: "config",
        note: "secret: undefined",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: "sha256:abc",
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-04-02T00:00:00Z",
        confirmed: {
          quote: "The default stays.",
          recordedAt: "2026-04-03T00:00:00Z",
        },
      }),
    );
    expect(changed(root)).toBeUndefined();
  });

  test("shows the changed lines, and leaves a requirement about another field of the same symbol alone", () => {
    const root = repository();
    expect(
      describeCodeChange(
        changed(root) as NonNullable<ReturnType<typeof changed>>,
      ),
    ).toContain("(changed: secret: 'please-change-me', | secret: undefined,)");
    // A second requirement on the same symbol, about a field #11 did not touch.
    write(
      root,
      ".kb/requirements/REQ-b.md",
      "---\nid: REQ-b\ntitle: Webhooks are signed\nstatus: active\nfirmness: firm\nsemantic_text: Inbound webhooks are signed with the relay key.\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\nInbound webhooks are signed with the relay key.\n",
    );
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-config\n    title: config\n    sourceFile: src/config.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n      - type: implements\n        target: REQ-b\n",
    );
    commit(root, "chore(kb): link REQ-b", "2026-04-02T00:00:00Z");
    clearCodeChangeMemo();
    const document = fs.readFileSync(
      path.join(root, ".kb/requirements/REQ-b.md"),
      "utf8",
    );
    expect(
      codeChangedAfterRecord(
        root,
        "REQ-b",
        document,
        linkedCodeOf(root, "REQ-b"),
      ),
    ).toBeUndefined();
    expect(changed(root)?.changes[0]?.subject).toContain("(#11)");
  });

  test("a comment-only change does not count, whatever its commit subject", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-code-drift-comment-"),
    );
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    write(
      root,
      "src/config.ts",
      "export const config = {\n  // the default secret\n  secret: 'please-change-me',\n};\n",
    );
    commit(root, "Add a default secret (#10)", "2026-01-01T00:00:00Z");
    write(
      root,
      "src/config.ts",
      "export const config = {\n  // the default secret, please-change-me, stays\n  secret: 'please-change-me',\n};\n",
    );
    commit(root, "Update notes", "2026-02-01T00:00:00Z");
    write(
      root,
      ".kb/requirements/REQ-a.md",
      `---\nid: REQ-a\ntitle: Default stays\nstatus: active\nfirmness: firm\nsemantic_text: ${STATEMENT}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${STATEMENT}\n`,
    );
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-config\n    title: config\n    sourceFile: src/config.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n",
    );
    commit(root, "Onboard the knowledge base", "2026-04-01T00:00:00Z");
    expect(changed(root)).toBeUndefined();
  });

  test("a changed limit in a compound identifier counts when the statement names the limit", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-code-drift-limit-"),
    );
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    const statement = "The client must retry a failed request at most 3 times.";
    write(
      root,
      "src/client.ts",
      "const MAX_RETRIES = 3;\nexport function shouldRetry(attempt: number) {\n  return attempt < MAX_RETRIES;\n}\n",
    );
    commit(root, "feat: retry failed requests (#10)", "2026-01-01T00:00:00Z");
    write(
      root,
      ".kb/requirements/REQ-retry.md",
      `---\nid: REQ-retry\ntitle: Retry limit\nstatus: active\nfirmness: firm\nsemantic_text: ${statement}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${statement}\n`,
    );
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-should-retry\n    title: shouldRetry\n    sourceFile: src/client.ts\n    relationships:\n      - type: implements\n        target: REQ-retry\n",
    );
    commit(root, "chore(kb): onboard", "2026-01-02T00:00:00Z");
    write(
      root,
      "src/client.ts",
      "const MAX_RETRIES = 5;\nexport function shouldRetry(attempt: number) {\n  return attempt < MAX_RETRIES + 1;\n}\n",
    );
    commit(root, "feat: allow five retries", "2026-02-01T00:00:00Z");
    clearCodeChangeMemo();
    const document = fs.readFileSync(
      path.join(root, ".kb/requirements/REQ-retry.md"),
      "utf8",
    );
    const change = codeChangedAfterRecord(
      root,
      "REQ-retry",
      document,
      linkedCodeOf(root, "REQ-retry"),
    );
    expect(change?.changes[0]?.subject).toBe("feat: allow five retries");
    expect(change?.changes[0]?.lines).toContain("const MAX_RETRIES = 3;");
  });

  test("a number the statement does not name leaves it alone", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-code-drift-other-number-"),
    );
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    const statement = "The client must log every failed request.";
    write(
      root,
      "src/client.ts",
      "const TIMEOUT_MS = 30;\nexport function send() {}\n",
    );
    commit(root, "feat: send requests (#10)", "2026-01-01T00:00:00Z");
    write(
      root,
      ".kb/requirements/REQ-log.md",
      `---\nid: REQ-log\ntitle: Log failures\nstatus: active\nfirmness: firm\nsemantic_text: ${statement}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${statement}\n`,
    );
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-send\n    title: send\n    sourceFile: src/client.ts\n    relationships:\n      - type: implements\n        target: REQ-log\n",
    );
    commit(root, "chore(kb): onboard", "2026-01-02T00:00:00Z");
    write(
      root,
      "src/client.ts",
      "const TIMEOUT_MS = 60;\nexport function send() {}\n",
    );
    commit(root, "feat: wait longer", "2026-02-01T00:00:00Z");
    clearCodeChangeMemo();
    const document = fs.readFileSync(
      path.join(root, ".kb/requirements/REQ-log.md"),
      "utf8",
    );
    expect(
      codeChangedAfterRecord(
        root,
        "REQ-log",
        document,
        linkedCodeOf(root, "REQ-log"),
      ),
    ).toBeUndefined();
  });

  test("outside a Git repository nothing is known", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-code-drift-nogit-"),
    );
    dirs.push(root);
    expect(
      codeChangedAfterRecord(
        root,
        "REQ-a",
        `---\nid: REQ-a\n---\n${STATEMENT}`,
        [{ sourceFile: "src/config.ts" }],
      ),
    ).toBeUndefined();
  });
});

describe("describeCodeChangeShort", () => {
  const change = (lines: string[]) => ({
    anchor: "added",
    changes: [
      { commit: "947338e9", subject: "s", date: "d", notes: [], lines },
    ],
  });

  test("names the newest commit and up to three changed names, skipping filler words", () => {
    expect(
      describeCodeChangeShort(
        change([
          "+  return countRefundsSent(account) < limit;",
          "-  const limit = maxRefundsPerDay;",
        ]),
      ),
    ).toBe("947338e9 changed countRefundsSent, account, limit");
  });

  test("stays within 70 characters and is the commit alone without names", () => {
    const short = describeCodeChangeShort(
      change([`+ ${"a".repeat(40)} ${"b".repeat(40)}`]),
    );
    expect(short.length).toBeLessThanOrEqual(70);
    expect(short).toBe(`947338e9 changed ${"a".repeat(40)}`);
    expect(describeCodeChangeShort(change(["+ }"]))).toBe("947338e9");
  });
});
