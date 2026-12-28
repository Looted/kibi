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
  codeHistoryBeforeRecord,
  contradictedCodeNote,
  describeCodeChange,
  describeCodeChangeShort,
  describeLastTouch,
  originRef,
  readRequirementDocument,
} from "../src/code-drift";
import { firmStatementLines } from "../src/decision-guard";
import { firmEditStatementHash } from "../src/firm-edit-review";
import {
  codePredatingRecord,
  linkedCodeOf,
  readEntitySummary,
} from "../src/knowledge-index";
import { createEntitySummarizer, describeEntity } from "../src/snippets";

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

/** `git` calls made while `run` executes, one argument line each. */
function gitCalls(run: () => void): string[] {
  const real = execFileSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).trim();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-git-shim-"));
  dirs.push(bin);
  const log = path.join(bin, "calls.log");
  const shim = path.join(bin, "git");
  fs.writeFileSync(
    shim,
    `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nexec '${real}' "$@"\n`,
    { mode: 0o755 },
  );
  const saved = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${saved ?? ""}`;
  try {
    run();
  } finally {
    process.env.PATH = saved;
  }
  return fs.existsSync(log)
    ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean)
    : [];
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

  test("the summarizer reads a firm requirement's doubt only when a row asks for it", () => {
    const root = repository();
    const eager = readEntitySummary(root, "REQ-a");
    clearCodeChangeMemo();
    const summarize = createEntitySummarizer(root);
    let summary = summarize("REQ-a");
    // Ranking reads status and firmness: no Git call.
    const ranked = gitCalls(() => {
      summary = summarize("REQ-a");
      expect(summary.firmness).toBe("firm");
    });
    expect(ranked).toEqual([]);
    // A shown row reads the doubt once, and it is what the eager summary holds.
    const shown = gitCalls(() => {
      expect(summary.codeChanged).toEqual(eager.codeChanged);
      expect(summary.contradicted).toBeUndefined();
      expect(describeEntity(summary)).toBe(describeEntity(eager));
    });
    expect(shown.length).toBeGreaterThan(0);
    expect(summarize("REQ-a")).toBe(summary);
    expect(gitCalls(() => void summary.codeChanged)).toEqual([]);
  });

  test("a requirement removed before its row is shown has no doubt to read", () => {
    const root = repository();
    const summary = createEntitySummarizer(root)("REQ-a");
    fs.rmSync(path.join(root, ".kb/requirements/REQ-a.md"));
    expect(summary.firmness).toBe("firm");
    expect(summary.codeChanged).toBeUndefined();
    expect(summary.contradicted).toBeUndefined();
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

  describe("a commit that only renames identifiers", () => {
    const REFUND_RULE =
      "A refund must not exceed the amount paid for the order.";

    /** A repository whose requirement records #10 and whose later commit rewrites `after` over `before`. */
    function renamed(
      before: Record<string, string>,
      after: Record<string, string>,
      linked: { title: string; file: string }[],
    ): ReturnType<typeof changed> {
      const root = fs.mkdtempSync(
        path.join(os.tmpdir(), "kibi-code-drift-rename-"),
      );
      dirs.push(root);
      git(root, "init", "-q", "-b", "main");
      for (const [file, text] of Object.entries(before))
        write(root, file, text);
      commit(root, "feat: cap refunds (#10)", "2026-01-01T00:00:00Z");
      write(
        root,
        ".kb/requirements/REQ-refund.md",
        `---\nid: REQ-refund\ntitle: Refund cap\nstatus: active\nfirmness: firm\nsemantic_text: ${REFUND_RULE}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${REFUND_RULE}\n`,
      );
      write(
        root,
        ".kb/symbols.yaml",
        `symbols:\n${linked
          .map(
            (symbol, index) =>
              `  - id: SYM-refund-${index}\n    title: ${symbol.title}\n    sourceFile: ${symbol.file}\n    relationships:\n      - type: implements\n        target: REQ-refund\n`,
          )
          .join("")}`,
      );
      commit(root, "chore(kb): onboard", "2026-01-02T00:00:00Z");
      for (const [file, text] of Object.entries(after)) write(root, file, text);
      commit(root, "feat: rework the cap", "2026-02-01T00:00:00Z");
      clearCodeChangeMemo();
      const document = fs.readFileSync(
        path.join(root, ".kb/requirements/REQ-refund.md"),
        "utf8",
      );
      return codeChangedAfterRecord(
        root,
        "REQ-refund",
        document,
        linkedCodeOf(root, "REQ-refund"),
      );
    }

    const CAP = (name: string, extra = "") =>
      `export function ${name}(order: Order) {\n  return order.paid${extra};\n}\n`;

    test("is not a change to the code", () => {
      expect(
        renamed(
          { "src/refund.ts": CAP("refundLimit") },
          { "src/refund.ts": CAP("refundCap") },
          [{ title: "refundCap", file: "src/refund.ts" }],
        ),
      ).toBeUndefined();
    });

    test("a commit whose files Git cannot name is still a change to the code", () => {
      // Git quotes a path with non-ASCII letters in its listing, so the files cannot be read to find renames.
      const found = renamed(
        { "src/réfund.ts": CAP("refundLimit") },
        { "src/réfund.ts": CAP("refundCap") },
        [{ title: "refundCap", file: "src/réfund.ts" }],
      );
      expect(found?.changes[0]?.subject).toBe("feat: rework the cap");
    });

    test("covers several names, nested helpers and callers in other files", () => {
      const before = {
        "src/refund.ts":
          "import { paidOf } from './order';\nexport function refundLimit(order: Order) {\n  const trimmedPaid = (value: number) => Math.max(value, 0);\n  return trimmedPaid(paidOf(order));\n}\n",
        "src/order.ts":
          "export function paidOf(order: Order) {\n  return order.paid;\n}\n",
      };
      const after = {
        "src/refund.ts":
          "import { amountPaid } from './order';\nexport function refundCap(order: Order) {\n  const floorAtZero = (value: number) => Math.max(value, 0);\n  return floorAtZero(amountPaid(order));\n}\n",
        "src/order.ts":
          "export function amountPaid(order: Order) {\n  return order.paid;\n}\n",
      };
      expect(
        renamed(before, after, [{ title: "refundCap", file: "src/refund.ts" }]),
      ).toBeUndefined();
    });

    test("an exported function that calls two renamed helpers is renamed along with them", () => {
      const source = (outer: string, helper: string, failure: string) =>
        `export class ${failure} extends Error {\n  constructor() {\n    super("refund too large");\n  }\n}\n\nexport function ${outer}(order: Order, asked: number) {\n  const ${helper} = (value: number) => Math.max(value, 0);\n  if (asked > ${helper}(order.paid)) throw new ${failure}();\n  return asked;\n}\n`;
      expect(
        renamed(
          {
            "src/refund.ts": source(
              "refundLimit",
              "trimPaid",
              "RefundTooLarge",
            ),
          },
          {
            "src/refund.ts": source("refundCap", "floorPaid", "RefundOverCap"),
          },
          [{ title: "refundCap", file: "src/refund.ts" }],
        ),
      ).toBeUndefined();
      expect(
        renamed(
          {
            "src/refund.ts": source(
              "refundLimit",
              "trimPaid",
              "RefundTooLarge",
            ),
          },
          {
            "src/refund.ts": source(
              "refundCap",
              "floorPaid",
              "RefundOverCap",
            ).replace("return asked;", "return asked * 2;"),
          },
          [{ title: "refundCap", file: "src/refund.ts" }],
        )?.changes[0]?.subject,
      ).toBe("feat: rework the cap");
    });

    test("still counts when the commit changes anything else too", () => {
      const found = renamed(
        { "src/refund.ts": CAP("refundLimit") },
        { "src/refund.ts": CAP("refundCap", " * 2") },
        [{ title: "refundCap", file: "src/refund.ts" }],
      );
      expect(found?.changes[0]?.subject).toBe("feat: rework the cap");
    });

    describe("an exported function with same-named wrappers and stubs", () => {
      const tree = (
        limit: string,
        count: string,
        failure: string,
        extra = "",
      ) => ({
        "src/refunds.usecases.ts": `export function ${limit}(userId: string) {\n  if (repo.${count}(userId) > 5) throw ${failure}(userId);${extra}\n}\n`,
        "src/repo.ts": `export function createRepo() {\n  async function ${count}(userId: string) {\n    return userId.length;\n  }\n  return { ${count} };\n}\n`,
        "src/errors.ts": `export const ${failure} = (userId: string) => new Error(userId);\n`,
        "src/routes-a.ts": `const deps = {\n  ${limit}: async ({ userId, now }) => ${limit}({ userId, now }),\n};\n`,
        "src/routes-b.ts": `const wired = {\n  ${limit}: async ({ userId, now }) => ${limit}({ userId, now }),\n};\n`,
        "src/refunds.usecases.test.ts": Array.from({ length: 14 }, (_, i) =>
          i < 10
            ? `const stub${i} = {\n  ${limit}: async () => {},\n};\n`
            : `const stub${i} = {\n  ${limit}: async () => ${i},\n};\n`,
        ).join(""),
      });
      const linked = [
        { title: "assertRefundLimit", file: "src/refunds.usecases.ts" },
      ];
      const old = tree("checkRefundLimit", "countSentToday", "makeLimitError");

      test("a commit that only renames the three is not a change to the code", () => {
        expect(
          renamed(
            old,
            tree("assertRefundLimit", "countSent", "makeRefundLimitError"),
            linked,
          ),
        ).toBeUndefined();
      });

      test("the same commit that also changes behaviour still counts", () => {
        const found = renamed(
          old,
          tree(
            "assertRefundLimit",
            "countSent",
            "makeRefundLimitError",
            "\n  audit(userId);",
          ),
          linked,
        );
        expect(found?.changes[0]?.subject).toBe("feat: rework the cap");
      });
    });

    describe("with many requirements linked to the same code", () => {
      const COUNT = 6;
      const PAID = (name: string) =>
        `export function ${name}(order: Order) {\n  return order.total;\n}\n`;

      /** A repository with `count` requirements implemented by one file, a rename commit and a behaviour commit after them. */
      function crowded(count: number): {
        root: string;
        read: () => (ReturnType<typeof changed> | undefined)[];
      } {
        const root = fs.mkdtempSync(
          path.join(os.tmpdir(), "kibi-code-drift-crowd-"),
        );
        dirs.push(root);
        git(root, "init", "-q", "-b", "main");
        write(root, "src/refund.ts", CAP("refundLimit"));
        write(root, "src/order.ts", PAID("paidOf"));
        commit(root, "feat: cap refunds (#10)", "2026-01-01T00:00:00Z");
        const ids = Array.from({ length: count }, (_, i) => `REQ-refund-${i}`);
        for (const id of ids)
          write(
            root,
            `.kb/requirements/${id}.md`,
            `---\nid: ${id}\ntitle: Refund cap\nstatus: active\nfirmness: firm\nsemantic_text: ${REFUND_RULE}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${REFUND_RULE}\n`,
          );
        write(
          root,
          ".kb/symbols.yaml",
          `symbols:\n${ids
            .map(
              (id) =>
                `  - id: SYM-${id}\n    title: refundCap\n    sourceFile: src/refund.ts\n    relationships:\n      - type: implements\n        target: ${id}\n`,
            )
            .join("")}`,
        );
        commit(root, "chore(kb): onboard", "2026-01-02T00:00:00Z");
        write(root, "src/refund.ts", CAP("refundCap"));
        write(root, "src/order.ts", PAID("amountPaid"));
        commit(root, "feat: rename the cap", "2026-02-01T00:00:00Z");
        write(root, "src/refund.ts", CAP("refundCap", " * 2"));
        commit(root, "feat: double the cap", "2026-03-01T00:00:00Z");
        clearCodeChangeMemo();
        return {
          root,
          read: () =>
            ids.map((id) =>
              codeChangedAfterRecord(
                root,
                id,
                fs.readFileSync(
                  path.join(root, ".kb", "requirements", `${id}.md`),
                  "utf8",
                ),
                linkedCodeOf(root, id),
              ),
            ),
        };
      }

      /** The calls that read commits' files: a listing of each, and the batch of their texts. */
      function fileReads(requirements: number): string[] {
        const { read } = crowded(requirements);
        return gitCalls(() => {
          read();
        }).filter(
          (call) =>
            call.startsWith("cat-file") ||
            /^show .*--name-status/.test(call) ||
            /^show \S+:src\//.test(call),
        );
      }

      test("reads each commit's files once, not once per requirement", () => {
        const many = fileReads(COUNT);
        // Two commits changed the code after the record: a listing and a batch each, never one `show` per file.
        expect(many.filter((call) => call.startsWith("cat-file"))).toHaveLength(
          2,
        );
        expect(many).toHaveLength(4);
        expect(many.map((call) => call.split(" ")[0]).sort()).toEqual(
          fileReads(1)
            .map((call) => call.split(" ")[0])
            .sort(),
        );
      });

      test("every requirement gets the answer a lone requirement gets", () => {
        const many = crowded(COUNT).read();
        const lone = crowded(1).read();
        for (const found of many) {
          expect(found?.anchor).toBe("#10");
          expect(found?.changes.map((c) => c.subject)).toEqual([
            "feat: double the cap",
          ]);
          expect(found?.changes.map((c) => ({ ...c, commit: "" }))).toEqual(
            lone[0]?.changes.map((c) => ({ ...c, commit: "" })),
          );
        }
      });
    });

    test("an earlier behaviour change is still named after a later rename", () => {
      const root = fs.mkdtempSync(
        path.join(os.tmpdir(), "kibi-code-drift-rename-later-"),
      );
      dirs.push(root);
      git(root, "init", "-q", "-b", "main");
      write(root, "src/refund.ts", CAP("refundLimit"));
      commit(root, "feat: cap refunds (#10)", "2026-01-01T00:00:00Z");
      write(
        root,
        ".kb/requirements/REQ-refund.md",
        `---\nid: REQ-refund\ntitle: Refund cap\nstatus: active\nfirmness: firm\nsemantic_text: ${REFUND_RULE}\norigin:\n  kind: import\n  ref: 'merged pull requests: #10'\n---\n\n${REFUND_RULE}\n`,
      );
      write(
        root,
        ".kb/symbols.yaml",
        "symbols:\n  - id: SYM-refund\n    title: refundCap\n    sourceFile: src/refund.ts\n    relationships:\n      - type: implements\n        target: REQ-refund\n",
      );
      commit(root, "chore(kb): onboard", "2026-01-02T00:00:00Z");
      write(root, "src/refund.ts", CAP("refundLimit", " * 2"));
      commit(root, "feat: double the cap", "2026-02-01T00:00:00Z");
      write(root, "src/refund.ts", CAP("refundCap", " * 2"));
      commit(root, "feat: rename the cap", "2026-03-01T00:00:00Z");
      clearCodeChangeMemo();
      const document = fs.readFileSync(
        path.join(root, ".kb/requirements/REQ-refund.md"),
        "utf8",
      );
      const found = codeChangedAfterRecord(
        root,
        "REQ-refund",
        document,
        linkedCodeOf(root, "REQ-refund"),
      );
      expect(found?.changes.map((change) => change.subject)).toEqual([
        "feat: double the cap",
      ]);
    });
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

describe("the commit cited for the code's current behaviour", () => {
  const RULE = "Downloads are served as an attachment, never inline.";
  const doc = `---\nid: REQ-a\nstatus: active\nfirmness: firm\nsemantic_text: ${RULE}\n---\n\n${RULE}\n`;
  const sha = (root: string): string =>
    git(root, "rev-parse", "--short", "HEAD").trim();

  /** Commits `steps` to src/serve.ts in order, then records the requirement; returns the root and each step's sha. */
  function served(
    steps: { message: string; text: string }[],
    file = "src/serve.ts",
  ): { root: string; shas: string[] } {
    clearCodeChangeMemo();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-history-"));
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    const shas = steps.map((step, index) => {
      write(root, file, step.text);
      commit(
        root,
        step.message,
        `2026-01-${String(index + 1).padStart(2, "0")}T00:00:00Z`,
      );
      return sha(root);
    });
    write(root, ".kb/requirements/REQ-a.md", doc);
    commit(root, "chore(kb): record the rule", "2026-02-01T00:00:00Z");
    return { root, shas };
  }
  const history = (
    root: string,
    spans: { line: number; endLine: number }[] = [],
    file = "src/serve.ts",
  ) => codeHistoryBeforeRecord(root, "REQ-a", doc, file, spans);

  const INLINE =
    "export function serve(name) {\n  return { disposition: 'inline', name };\n}\n";
  const ATTACHMENT =
    "export function serve(name) {\n  return { disposition: 'attachment', name };\n}\n";
  const REFORMATTED =
    'export function serve(name) {\n  return {\n    disposition: "attachment",\n    name,\n  };\n}\n';

  test("cites the behaviour commit when a reformat came after it, and carries the last", () => {
    const { root, shas } = served([
      { message: "feat: serve inline", text: INLINE },
      { message: "fix: serve as attachment to stop XSS", text: ATTACHMENT },
      { message: "style: replace eslint with oxlint", text: REFORMATTED },
    ]);
    for (const spans of [[{ line: 1, endLine: 6 }], []]) {
      const found = history(root, spans);
      expect(found?.commit).toBe(shas[1] as string);
      expect(found?.subject).toBe("fix: serve as attachment to stop XSS");
      expect(found?.lastCommit).toBe(shas[2] as string);
      expect(found?.lastSubject).toBe("style: replace eslint with oxlint");
      expect(found?.span).toBe(spans.length > 0);
      expect(describeLastTouch(found as never)).toBe(
        ` (last touched by ${shas[2]} "style: replace eslint with oxlint", formatting or another change)`,
      );
    }
  });

  test("skips an unrelated change with no term of the statement, preferring a commit that shares one", () => {
    const body = (disposition: string, extra: string) =>
      `export function serve(name) {\n${extra}  return { disposition: '${disposition}', name };\n}\n`;
    const { root, shas } = served([
      {
        message: "feat: serve inline",
        text: body("inline", "  const t = 1;\n"),
      },
      {
        message: "fix: serve as attachment",
        text: body("attachment", "  const t = 1;\n"),
      },
      {
        message: "build: drop the unused constant",
        text: body("attachment", ""),
      },
    ]);
    const found = history(root, [{ line: 1, endLine: 3 }]);
    expect(found?.commit).toBe(shas[1] as string);
    expect(found?.lastCommit).toBe(shas[2] as string);
    expect(found?.span).toBe(true);
  });

  test("takes the newest non-formatting commit when none shares a term", () => {
    const { root, shas } = served([
      { message: "feat: first", text: "export const limit = 1;\n" },
      { message: "feat: raise", text: "export const limit = 2;\n" },
      { message: "style: format", text: "export const limit = 2\n" },
    ]);
    const found = history(root);
    expect(found?.commit).toBe(shas[1] as string);
    expect(found?.lastCommit).toBe(shas[2] as string);
    expect(found?.span).toBe(false);
  });

  test("falls back to the last commit when every commit is formatting, and carries no last commit", () => {
    const { root, shas } = served([
      { message: "feat: add", text: "export const a = { b: 1, c: 2 };\n" },
      {
        message: "style: wrap",
        text: "export const a = {\n  b: 1,\n  c: 2,\n};\n",
      },
    ]);
    const found = history(root);
    // The commit that added the file is not formatting; the wrap after it is.
    expect(found?.commit).toBe(shas[0] as string);
    const only = served([{ message: "style: touch", text: "\n" }]);
    expect(history(only.root)?.commit).toBe(only.shas[0] as string);
    expect(history(only.root)?.lastCommit).toBeUndefined();
    expect(describeLastTouch(history(only.root) as never)).toBe("");
  });

  test("treats a pure reordering or a comment-only change as formatting", () => {
    const { root, shas } = served([
      {
        message: "feat: serve",
        text: "import a from 'a';\nimport b from 'b';\nexport const x = 1;\n",
      },
      {
        message: "refactor: order",
        text: "import b from 'b';\nimport a from 'a';\nexport const x = 1;\n",
      },
      {
        message: "docs: comment",
        text: "import b from 'b';\nimport a from 'a';\n// note\nexport const x = 1;\n",
      },
    ]);
    const found = history(root);
    expect(found?.commit).toBe(shas[0] as string);
    expect(found?.lastCommit).toBe(shas[2] as string);
  });

  test("reads at most the newest twenty commits", () => {
    const steps = [
      { message: "feat: serve as attachment", text: "export const v = 0;\n" },
    ];
    for (let i = 1; i <= 21; i++)
      steps.push({
        message: `style: ${i}`,
        text: `export const v = 0${" ".repeat(i)};\n`,
      });
    const { root, shas } = served(steps);
    // Every commit within reach is formatting, so the last one answers.
    expect(history(root)?.commit).toBe(shas[21] as string);
  });

  test("code committed together with the record does not predate it", () => {
    clearCodeChangeMemo();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-history-"));
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    write(root, "src/serve.ts", INLINE);
    write(root, ".kb/requirements/REQ-a.md", doc);
    commit(root, "feat: serve inline", "2026-01-01T00:00:00Z");
    expect(history(root)).toBeUndefined();
    // A later commit that only reformats leaves the behaviour with the record's own commit.
    write(root, "src/serve.ts", INLINE.replace("name };", "name  };"));
    commit(root, "style: space", "2026-01-02T00:00:00Z");
    clearCodeChangeMemo();
    expect(history(root)).toBeUndefined();
  });

  test("a file with no history has none", () => {
    const { root } = served([{ message: "feat: serve", text: INLINE }]);
    expect(history(root, [], "src/missing.ts")).toBeUndefined();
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

describe("code older than a firm record that is otherwise not in doubt", () => {
  const statement = "A document file must be served inline to the browser.";
  const serve = (disposition: string) =>
    `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;
  const requirement = (id: string) =>
    `---\nid: ${id}\ntitle: Inline\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${statement}\n---\n\n${statement}\n`;

  function served(span: string): { root: string; behaviour: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-predating-"));
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    write(root, "src/serve.ts", serve("inline"));
    commit(root, "feat: serve inline", "2026-01-01T00:00:00Z");
    write(root, "src/serve.ts", serve("attachment"));
    commit(root, "fix: serve as attachments", "2026-02-01T00:00:00Z");
    const behaviour = git(root, "rev-parse", "--short", "HEAD").trim();
    write(root, ".kb/manifest.json", "{}\n");
    write(root, ".kb/requirements/REQ-inline.md", requirement("REQ-inline"));
    write(root, ".kb/requirements/REQ-bare.md", requirement("REQ-bare"));
    write(
      root,
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve\n    title: serveDocument\n    sourceFile: src/serve.ts\n${span}    relationships:\n      - type: implements\n        target: REQ-inline\n`,
    );
    commit(root, "docs: record the rule", "2026-03-01T00:00:00Z");
    return { root, behaviour };
  }

  test("is read from the symbol's span, or the file without one", () => {
    for (const span of ["    sourceLine: 1\n    sourceEndLine: 3\n", ""]) {
      const { root, behaviour } = served(span);
      expect(
        codePredatingRecord(root, readEntitySummary(root, "REQ-inline"))
          ?.commit,
      ).toBe(behaviour);
      // A rule no symbol implements has no code to predate it.
      expect(
        codePredatingRecord(root, readEntitySummary(root, "REQ-bare")),
      ).toBeUndefined();
    }
  });

  test("says nothing for a decision that is no rule, or code with no history", () => {
    const { root } = served("");
    const summary = readEntitySummary(root, "REQ-inline");
    expect(
      codePredatingRecord(root, { ...summary, id: "ADR-inline" }),
    ).toBeUndefined();
    expect(
      contradictedCodeNote(root, {
        requirementId: "REQ-inline",
        sourceFile: "src/untracked.ts",
        startLine: 1,
        endLine: 1,
      }),
    ).toBe("");
    expect(
      contradictedCodeNote(root, {
        requirementId: "REQ-inline",
        sourceFile: "src/serve.ts",
        startLine: 1,
        endLine: 3,
      }),
    ).toContain("fix: serve as attachments");
  });

  test("a rule not committed yet names the commit behind its code", () => {
    const { root, behaviour } = served("");
    write(root, ".kb/requirements/REQ-draft.md", requirement("REQ-draft"));
    const lines = firmStatementLines(root, ["REQ-draft"], "src/serve.ts").join(
      "\n",
    );
    expect(lines).toContain("REQ-draft is not committed yet");
    expect(lines).toContain(behaviour);
  });

  test("resolves a requirement whose filename stem differs from its id", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-code-drift-stem-"),
    );
    dirs.push(root);
    git(root, "init", "-q", "-b", "main");
    write(
      root,
      "src/discount.ts",
      "export function discountCap(pct: number): number {\n  return Math.min(pct, 50);\n}\n",
    );
    commit(root, "feat: cap discount at 50", "2026-01-01T00:00:00Z");
    const behaviour = git(root, "rev-parse", "--short", "HEAD").trim();
    const rule = "Discounts must never exceed 50 percent.";
    const doc = `---\nid: REQ-discount-cap\ntitle: Discount cap\nstatus: active\nfirmness: firm\nsemantic_text: ${rule}\n---\n\n${rule}\n`;
    write(root, ".kb/requirements/discount-policy.md", doc);
    commit(root, "docs: record discount cap", "2026-02-01T00:00:00Z");
    clearCodeChangeMemo();
    expect(readRequirementDocument(root, "REQ-discount-cap")).toBe(doc);
    expect(
      codeHistoryBeforeRecord(
        root,
        "REQ-discount-cap",
        doc,
        "src/discount.ts",
        [{ line: 1, endLine: 3 }],
      )?.commit,
    ).toBe(behaviour);
    // Restating the same non-matching-filename requirement updates the anchor.
    const restatedRule = "Discounts must never exceed 40 percent.";
    const restatedDoc = `---\nid: REQ-discount-cap\ntitle: Discount cap\nstatus: active\nfirmness: firm\nsemantic_text: ${restatedRule}\n---\n\n${restatedRule}\n`;
    write(root, ".kb/requirements/discount-policy.md", restatedDoc);
    commit(root, "docs: tighten discount cap", "2026-03-01T00:00:00Z");
    clearCodeChangeMemo();
    expect(
      codeHistoryBeforeRecord(
        root,
        "REQ-discount-cap",
        restatedDoc,
        "src/discount.ts",
        [{ line: 1, endLine: 3 }],
      )?.recordedDate,
    ).toBe("2026-03-01");
  });
});
