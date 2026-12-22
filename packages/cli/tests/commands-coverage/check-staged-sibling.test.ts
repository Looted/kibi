import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkCommand } from "../../src/commands/check.js";
import * as gitSnapshot from "../../src/traceability/git-change-snapshot.js";
import {
  captureIo,
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(() => {
  mock.restore();
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) removeTempDir(root);
});

const STATEMENT = "Every write route records who asked.";
const requirement = (id: string) =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\ntype: req\nsemantic_text: ${STATEMENT}\nsemantic_inventory:\n  - claim_key: CLAIM-0000000000000000\n    claim_text: x\n    role: normative\n    status: ambiguous\n    span: {start: 0, end: 1}\n    subjects: [write.route]\n---\n\n${STATEMENT}\n`;
const link = (id: string, file: string, name: string, target: string) =>
  `  - id: ${id}\n    title: ${name}\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: ${target}\n`;
const ONE = "export function one(): number {\n  return 1;\n}\n";
const BULK = "export function bulk(): number {\n  return 2;\n}\n";

function put(root: string, files: Record<string, string>) {
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
}

/** A base commit with one linked route; the index adds a second route and its link. */
function repo(
  base: Record<string, string> = {},
  staged: Record<string, string> = {},
): string {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace("main");
  roots.push(root);
  put(root, {
    ".kb/requirements/REQ-evidence.md": requirement("REQ-evidence"),
    ".kb/requirements/REQ-new.md": requirement("REQ-new"),
    "src/one.ts": ONE,
    ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}`,
    ...base,
  });
  git(root, "add -A");
  git(root, "commit --no-verify -qm base");
  put(root, {
    "src/bulk.ts": BULK,
    ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`,
    ...staged,
  });
  git(root, "add -A");
  return root;
}

async function stagedCheck(root: string) {
  const io = captureIo();
  try {
    const result = await withCwd(root, () =>
      checkCommand({
        staged: true,
        kbPath: path.join(root, "kb-store"),
      }),
    );
    return { result, text: `${io.logText()}\n${io.errorText()}` };
  } finally {
    io.restore();
  }
}

describe("checkCommand --staged sibling rules", () => {
  test("blocks a link to new code until the sibling rule has a verdict", async () => {
    const root = repo();
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 1 });
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).toContain("REQ-evidence");
    expect(text).toContain(STATEMENT.replace(/\.$/, ""));
  });

  test("a symbol the base commit already linked is not judged", async () => {
    const root = repo({
      "src/bulk.ts": BULK,
      ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`,
    });
    const { text } = await stagedCheck(root);
    expect(text).not.toContain("sibling_rule_");
  });

  test("a renamed file counts as changed under both of its paths", async () => {
    const root = repo({}, {});
    git(root, "mv src/one.ts src/uno.ts");
    put(root, {
      ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/uno.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`,
    });
    git(root, "add -A");
    const { text } = await stagedCheck(root);
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).toContain("SYM-bulk");
  });

  const records = (name: string, file: string) =>
    `symbols:\n${link("SYM-new", file, name, "REQ-new")}`;
  const renameBase = {
    "src/bulk.ts": BULK,
    ".kb/symbols.yaml": records("bulk", "src/bulk.ts"),
  };
  const recreated = (root: string, body: string) => {
    put(root, {
      "src/bulk.ts": body,
      ".kb/symbols.yaml": records("bulkAll", "src/bulk.ts").replace(
        "SYM-new",
        "SYM-fresh",
      ),
    });
    git(root, "add -A");
  };

  test("a rename recorded as a fresh symbol is not new code", async () => {
    const root = repo(renameBase, {});
    recreated(root, BULK.replaceAll("bulk", "bulkAll"));
    expect((await stagedCheck(root)).text).not.toContain("sibling_rule_");
  });

  test("a fresh symbol whose code differs from the one it replaces is new code", async () => {
    const root = repo(renameBase, {});
    recreated(root, BULK.replaceAll("bulk", "bulkAll").replace("2", "3"));
    expect((await stagedCheck(root)).text).toContain("sibling_rule_unreviewed");
  });

  test("names the siblings even when the base commit's knowledge does not compile", async () => {
    // The base commit holds a requirement document it cannot parse; the
    // staged commit removes it, so only the base knowledge is unreadable.
    const root = repo({ ".kb/requirements/REQ-broken.md": "---\n: [\n---\n" });
    git(root, "rm -q -f .kb/requirements/REQ-broken.md");
    const { text } = await stagedCheck(root);
    expect(text).toContain("sibling_rule_unreviewed");
  });

  test("hashes the code of a file the staged change edits from its analysis", async () => {
    const two =
      "export function two(): number {\n  return 1;\n}\n\nexport function extra(): number {\n  return 2;\n}\n";
    const root = repo(
      {
        "src/two.ts": two,
        ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-two", "src/two.ts", "two", "REQ-evidence")}`,
      },
      {
        "src/two.ts": `${two}// edited\n`,
        ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-two", "src/two.ts", "two", "REQ-evidence")}${link("SYM-extra", "src/two.ts", "extra", "REQ-new")}`,
      },
    );
    const { text } = await stagedCheck(root);
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).toContain("SYM-extra");
  });

  test("asks for the review without the staged flag when git cannot tell what is unstaged", async () => {
    const root = repo();
    const capture = gitSnapshot.captureStagedSnapshot;
    spyOn(gitSnapshot, "captureStagedSnapshot").mockImplementation(
      (workspaceRoot: string) => {
        const snapshot = capture(workspaceRoot);
        return {
          ...snapshot,
          readGit: (args: readonly string[]) => {
            if (args.includes(":(literal)src/bulk.ts"))
              throw new Error("git cannot diff");
            return snapshot.readGit(args);
          },
        };
      },
    );
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 1 });
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).not.toContain('"staged":true');
  });

  test("asks for the review of staged files when the code also has unstaged edits", async () => {
    const root = repo();
    put(root, { "src/bulk.ts": `${BULK}// unstaged\n` });
    const { text } = await stagedCheck(root);
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).toContain('"staged":true');
  });
  test("a moved symbol is asked about even when the commit deletes its old verdict file", async () => {
    const root = repo({
      "src/bulk.ts": BULK,
      ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/bulk.ts", "bulk", "REQ-new")}`,
    });
    const { siblingReviewPath, serializeSiblingReview } = await import(
      "../../src/public/impact/sibling-rules.js"
    );
    const old = siblingReviewPath(
      "REQ-evidence",
      "src/bulk.ts",
      "bulk",
    ) as string;
    put(root, {
      [old]: serializeSiblingReview({
        version: 1,
        requirementId: "REQ-evidence",
        sourceFile: "src/bulk.ts",
        symbol: "bulk",
        verdict: "not_applicable",
        note: "The bulk route never writes through that path.",
        statementHash: "sha256:x",
        codeHash: "sha256:y",
        recordedAt: "2026-12-18T00:00:00.000Z",
      }),
    });
    git(root, "add -A");
    git(root, "commit --no-verify -qm verdict");
    git(root, "mv src/bulk.ts src/write-bulk.ts");
    git(root, `rm -q -f ${old}`);
    put(root, {
      ".kb/symbols.yaml": `symbols:\n${link("SYM-one", "src/one.ts", "one", "REQ-evidence")}${link("SYM-bulk", "src/write-bulk.ts", "bulk", "REQ-new")}`,
    });
    git(root, "add -A");
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 1 });
    expect(text).toContain("sibling_rule_unreviewed");
    expect(text).toContain("src/write-bulk.ts");
  });

  test("a merge that takes a restated sibling and a verdict recorded for the old statement from its parents asks again", async () => {
    const root = repo({}, {});
    const { siblingReviewPath, serializeSiblingReview } = await import(
      "../../src/public/impact/sibling-rules.js"
    );
    const { firmEditStatementHash } = await import(
      "@getkibi/agent-core/firm-edit-review"
    );
    git(root, "commit --no-verify -qm second");
    git(root, "checkout -q -b feature");
    put(root, {
      [siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk") as string]:
        serializeSiblingReview({
          version: 1,
          requirementId: "REQ-evidence",
          sourceFile: "src/bulk.ts",
          symbol: "bulk",
          verdict: "not_applicable",
          note: "The bulk route never writes through that path.",
          statementHash: firmEditStatementHash(STATEMENT),
          codeHash: "sha256:y",
          recordedAt: "2026-12-18T00:00:00.000Z",
        }),
    });
    git(root, "add -A");
    git(root, "commit --no-verify -qm verdict");
    git(root, "checkout -q main");
    put(root, {
      ".kb/requirements/REQ-evidence.md": requirement(
        "REQ-evidence",
      ).replaceAll(STATEMENT, `${STATEMENT} Always.`),
    });
    git(root, "add -A");
    git(root, "commit --no-verify -qm restate");
    git(root, "merge -q --no-commit --no-ff feature");
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 1 });
    expect(text).toContain("the requirement changed after");
  });
});
