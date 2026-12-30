import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SYMBOLS_MANIFEST_COMMENT_BLOCK } from "../../src/utils/symbols-manifest-canonical.js";
import {
  createGitWorkspace,
  git,
  removeTempDir,
} from "../helpers/in-process-workspace.js";
import { isolatedCliSandboxEnv, spawnSync } from "../helpers/isolated-env.js";

const roots: string[] = [];
const BIN = path.resolve(import.meta.dir, "../../bin/kibi");

afterEach(() => {
  for (const root of roots.splice(0)) removeTempDir(root);
});

function kibi(cwd: string, args: string[]) {
  const result = spawnSync("bun", [BIN, ...args], {
    cwd,
    encoding: "utf8",
    env: isolatedCliSandboxEnv(),
  });
  return {
    status: result.status,
    text: `${result.stdout}\n${result.stderr}`,
  };
}

const manifest = (links: string) =>
  `${SYMBOLS_MANIFEST_COMMENT_BLOCK}symbols:\n  - id: SYM-greet\n    title: greet\n    sourceFile: src/greet.ts\n    status: active\n    relationships:\n${links}`;
const IMPLEMENTS = "      - type: implements\n        target: REQ-greet\n";
const COVERED = "      - type: covered_by\n        target: TEST-greet\n";

function commit(root: string, files: Record<string, string>) {
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
  git(root, "add -A");
  git(root, "commit --no-verify -qm change");
}

/** A firm requirement, its test, and a function that implements it. */
function repo(): string {
  const root = createGitWorkspace("main");
  roots.push(root);
  expect(kibi(root, ["init", "--no-hooks"]).status).toBe(0);
  commit(root, {
    ".kb/requirements/REQ-greet.md":
      "---\nid: REQ-greet\ntitle: Greeting\nstatus: open\nfirmness: firm\n---\n\nThe greeter returns a greeting.\n",
    ".kb/requirements/REQ-extra.md":
      "---\nid: REQ-extra\ntitle: Extra\nstatus: open\n---\n\nExtra.\n",
    ".kb/tests/TEST-greet.md":
      "---\nid: TEST-greet\ntitle: greet\nstatus: active\nlinks:\n  - type: validates\n    target: REQ-greet\n---\n\nCalls greet and asserts the value it returns for the fixture input.\n",
    "src/greet.ts": 'export function greet() {\n  return "hello";\n}\n',
    ".kb/symbols.yaml": manifest(IMPLEMENTS + COVERED),
  });
  return root;
}

/** Commit on a branch and on main, then merge without committing. */
function merged(
  root: string,
  side: (root: string) => void,
  main: Record<string, string>,
) {
  git(root, "checkout -q -b side");
  side(root);
  git(root, "checkout -q main");
  commit(root, main);
  git(root, "merge -q --no-ff --no-commit side");
}

describe("kibi check --staged as a command", () => {
  test("refuses a staged manifest out of the canonical layout", () => {
    const root = repo();
    writeFileSync(
      path.join(root, ".kb", "symbols.yaml"),
      `${manifest(IMPLEMENTS + COVERED)}# note\n`,
    );
    git(root, "add -A");
    const check = kibi(root, ["check", "--staged"]);
    expect(check.status).toBe(1);
    expect(check.text).toContain("[symbols-manifest-layout]");
  }, 120_000);

  test("refuses a merge whose link lost its endpoint with a coded finding", () => {
    const root = repo();
    merged(
      root,
      () => {
        git(root, "rm -q .kb/requirements/REQ-extra.md");
        git(root, "commit --no-verify -qm delete");
      },
      {
        ".kb/relationships/aa.yaml":
          "relationships:\n  - type: relates_to\n    from: REQ-greet\n    to: REQ-extra\n",
      },
    );
    const check = kibi(root, ["check", "--staged"]);
    expect(check.status).toBe(1);
    expect(check.text).toContain(
      "[no-dangling-refs] REQ-greet relates_to REQ-extra",
    );
  }, 120_000);

  test("refuses a merge that lost a firm requirement's implements link", () => {
    const root = repo();
    commit(root, { ".kb/symbols.yaml": manifest(COVERED) });
    git(root, "checkout -q -b side");
    commit(root, { "y.txt": "y\n" });
    git(root, "checkout -q main");
    commit(root, { ".kb/symbols.yaml": manifest(IMPLEMENTS + COVERED) });
    git(root, "merge -q --no-ff --no-commit side");
    git(root, "checkout side -- .kb/symbols.yaml");
    const check = kibi(root, ["check", "--staged"]);
    expect(check.status).toBe(1);
    expect(check.text).toContain("firm_edit_unreviewed");
    expect(check.text).toContain(
      "Warning: The merge drops the implements link from SYM-greet (greet) to REQ-greet.",
    );
  }, 120_000);

  /**
   * A branch unlinks a firm requirement, reviewing it or not, then restates
   * the requirement; another branch merges it.
   */
  function mergeUnlink(reviewed: boolean) {
    const root = repo();
    git(root, "checkout -q -b develop");
    writeFileSync(path.join(root, ".kb", "symbols.yaml"), manifest(COVERED));
    git(root, "add -A");
    if (reviewed) {
      const unreviewed = kibi(root, ["check", "--staged"]).text;
      const statementVersion = /\[version ([0-9a-f]+)\]/.exec(unreviewed)?.[1];
      const input = path.join(root, ".git", "review.json");
      writeFileSync(
        input,
        JSON.stringify({
          reviews: [
            {
              requirementId: "REQ-greet",
              sourceFile: "src/greet.ts",
              symbol: "greet",
              verdict: "keeps",
              note: "The link moved; the code is unchanged.",
              statementVersion,
            },
          ],
        }),
      );
      expect(kibi(root, ["review-firm-edit", "--input", input]).status).toBe(0);
      git(root, "add -A");
      expect(kibi(root, ["check", "--staged"]).status).toBe(0);
    }
    git(root, "commit --no-verify -qm unlink");
    commit(root, {
      ".kb/requirements/REQ-greet.md":
        "---\nid: REQ-greet\ntitle: Greeting\nstatus: open\nfirmness: firm\n---\n\nThe greeter returns a friendly greeting.\n",
    });
    git(root, "checkout -q -b feature main");
    commit(root, { "f.txt": "f\n" });
    git(root, "merge -q --no-ff --no-commit develop");
    return kibi(root, ["check", "--staged"]);
  }

  test("passes a merge of a branch that reviewed its own unlink", () => {
    const check = mergeUnlink(true);
    expect(check.text).not.toContain("firm_edit_unreviewed");
    expect(check.status).toBe(0);
  }, 240_000);

  /** A branch changes the knowledge; another branch merges it. */
  function mergeDevelop(
    changes: Record<string, string>[],
    start?: Record<string, string>,
  ) {
    const root = repo();
    if (start !== undefined) commit(root, start);
    git(root, "checkout -q -b develop");
    for (const files of changes) commit(root, files);
    git(root, "checkout -q -b feature main");
    commit(root, { "f.txt": "f\n" });
    git(root, "merge -q --no-ff --no-commit develop");
    return kibi(root, ["check", "--staged"]);
  }

  const requirement = (id: string, fields: string, links = "") =>
    `---\nid: ${id}\ntitle: Greeting\n${fields}\n${links}---\n\nThe greeter returns a greeting.\n`;

  const greet = (firmness: string) =>
    requirement("REQ-greet", `status: open\nfirmness: ${firmness}`);

  test("says nothing of a link the merged branch retargeted", () => {
    const check = mergeDevelop([
      {
        ".kb/requirements/REQ-greet.md": requirement(
          "REQ-greet",
          "status: closed\nfirmness: firm",
        ),
        ".kb/requirements/REQ-greet-v2.md": requirement(
          "REQ-greet-v2",
          "status: open\nfirmness: firm",
          "links:\n  - type: supersedes\n    target: REQ-greet\n",
        ),
        ".kb/symbols.yaml": manifest(
          `${IMPLEMENTS.replace("REQ-greet", "REQ-greet-v2")}${COVERED}`,
        ),
      },
    ]);
    expect(check.text).not.toContain("The merge drops");
    expect(check.status).toBe(0);
  }, 240_000);

  test("asks no review of an unlink made while the requirement was not firm", () => {
    const check = mergeDevelop(
      [
        { ".kb/symbols.yaml": manifest(COVERED) },
        { ".kb/requirements/REQ-greet.md": greet("firm") },
      ],
      { ".kb/requirements/REQ-greet.md": greet("default") },
    );
    expect(check.text).not.toContain("firm_edit_unreviewed");
    expect(check.text).not.toContain("The merge drops");
    expect(check.status).toBe(0);
  }, 240_000);

  test("refuses a branch's unlink of a requirement HEAD made firm", () => {
    const root = repo();
    commit(root, { ".kb/requirements/REQ-greet.md": greet("default") });
    merged(
      root,
      () => commit(root, { ".kb/symbols.yaml": manifest(COVERED) }),
      { ".kb/requirements/REQ-greet.md": greet("firm") },
    );
    const check = kibi(root, ["check", "--staged"]);
    expect(check.text).toContain("firm_edit_unreviewed");
    expect(check.status).toBe(1);
  }, 240_000);

  test("warns of a covered_by link both sides keep and the merge lacks", () => {
    const root = repo();
    merged(
      root,
      () => {
        commit(root, { "y.txt": "y\n" });
      },
      { "x.txt": "x\n" },
    );
    writeFileSync(path.join(root, ".kb", "symbols.yaml"), manifest(IMPLEMENTS));
    git(root, "add -A");
    expect(kibi(root, ["check", "--staged"]).text).toContain(
      "Warning: The merge drops the covered_by link from SYM-greet (greet) to TEST-greet.",
    );
  }, 120_000);

  test("refuses a merge of a branch that unlinked without a review", () => {
    const check = mergeUnlink(false);
    expect(check.text).toContain("firm_edit_unreviewed");
    expect(check.text).not.toContain("The merge drops");
    expect(check.status).toBe(1);
  }, 240_000);
});
