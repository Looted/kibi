import { afterEach, describe, expect, mock, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkCommand } from "../../src/commands/check.js";
import { SYMBOLS_MANIFEST_COMMENT_BLOCK } from "../../src/utils/symbols-manifest-canonical.js";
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

function put(root: string, files: Record<string, string>) {
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
}

const IMPLEMENTS = "      - type: implements\n        target: REQ-greet\n";
const COVERED = "      - type: covered_by\n        target: TEST-greet\n";
const record = (name: string, links: string, extra = "") =>
  `  - id: SYM-${name}\n    title: ${name}\n    sourceFile: src/${name}.ts\n    status: active\n${extra}    relationships:\n${links}`;
const manifest = (...records: string[]) =>
  `${SYMBOLS_MANIFEST_COMMENT_BLOCK}symbols:\n${records.join("")}`;
const BOTH = IMPLEMENTS + COVERED;
const full = manifest(record("greet", BOTH), record("other", BOTH));

function commit(root: string, files: Record<string, string>) {
  put(root, files);
  git(root, "add -A");
  git(root, "commit --no-verify --allow-empty -qm change");
}

/** A firm requirement, its test, and two functions that implement it. */
function repo(): string {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace("main");
  roots.push(root);
  commit(root, {
    ".kb/requirements/REQ-greet.md":
      "---\nid: REQ-greet\ntitle: Greeting\nstatus: open\nfirmness: firm\n---\n\nThe greeter returns a greeting.\n",
    ".kb/tests/TEST-greet.md":
      "---\nid: TEST-greet\ntitle: greet\nstatus: active\nlinks:\n  - type: validates\n    target: REQ-greet\n---\n\nCalls greet and asserts the value it returns for the fixture input.\n",
    "src/greet.ts": 'export function greet() {\n  return "hello";\n}\n',
    "src/other.ts": 'export function other() {\n  return "o";\n}\n',
    ".kb/symbols.yaml": full,
  });
  return root;
}

/** Merge `side` into main without committing; a conflict is left for the test. */
function merge(root: string) {
  git(root, "checkout -q main");
  try {
    git(root, "merge -q --no-ff --no-commit side");
  } catch {
    // Resolved by the test.
  }
}

/** A branch that commits `files`, and a commit of its own on main. */
function sides(
  root: string,
  side: Record<string, string>,
  main: Record<string, string> = { "x.txt": "x\n" },
) {
  git(root, "checkout -q -b side");
  commit(root, side);
  git(root, "checkout -q main");
  commit(root, main);
}

async function stagedCheck(root: string, options: object = {}) {
  const io = captureIo();
  try {
    const result = await withCwd(root, () =>
      checkCommand({
        staged: true,
        kbPath: path.join(root, "kb-store"),
        ...options,
      }),
    );
    return { result, text: `${io.logText()}\n${io.errorText()}` };
  } finally {
    io.restore();
  }
}

const BLOCKED = { exitCode: 1 };

/**
 * Main adds a link to the manifest, and the merge takes the merged side's
 * manifest instead, which drops it without writing anything of its own.
 */
function lostLink(root: string, before: string, added: string) {
  commit(root, { ".kb/symbols.yaml": before });
  sides(
    root,
    { ".kb/symbols.yaml": before.replace("status: active", "status: draft") },
    { ".kb/symbols.yaml": added },
  );
  merge(root);
  git(root, "checkout side -- .kb/symbols.yaml");
}

const only = (links: string) =>
  manifest(record("greet", links), record("other", BOTH));
const EXTRA = "      - type: covered_by\n        target: TEST-extra\n";

describe("a merge that drops a code link", () => {
  test("is refused when it loses a firm requirement's implements link", async () => {
    const root = repo();
    lostLink(root, only(COVERED), only(BOTH));
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain("firm_edit_unreviewed");
    expect(text).toContain("greet in src/greet.ts (removed");
    expect(text).toContain(
      "Warning: The merge drops the implements link from SYM-greet (greet) to REQ-greet.",
    );
  });

  test("is refused when it leaves a firm requirement's symbol uncovered", async () => {
    const root = repo();
    lostLink(root, only(IMPLEMENTS), only(BOTH));
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain("[symbol-coverage] SYM-greet");
  });

  test("warns about a dropped covered_by link and passes", async () => {
    const root = repo();
    commit(root, {
      ".kb/tests/TEST-extra.md":
        "---\nid: TEST-extra\ntitle: extra\nstatus: active\n---\n\nCalls greet and asserts the second value it returns for the fixture.\n",
    });
    lostLink(root, only(BOTH), only(BOTH + EXTRA));
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(text).toContain(
      "Warning: The merge drops the covered_by link from SYM-greet (greet) to TEST-extra.",
    );
  });

  test("warns about a dropped implements link to a default requirement", async () => {
    const root = repo();
    commit(root, {
      ".kb/requirements/REQ-greet.md":
        "---\nid: REQ-greet\ntitle: Greeting\nstatus: open\nfirmness: default\n---\n\nThe greeter returns a greeting.\n",
    });
    lostLink(root, only(COVERED), only(BOTH));
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(text).toContain(
      "Warning: The merge drops the implements link from SYM-greet (greet) to REQ-greet.",
    );
    expect(text).not.toContain("firm_edit_unreviewed");
  });

  test("is refused when the merged side removed implements without a review", async () => {
    const root = repo();
    sides(root, { ".kb/symbols.yaml": only(COVERED) });
    merge(root);
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain("greet in src/greet.ts (removed");
  });

  test("is refused when the merged side removed covered_by", async () => {
    const root = repo();
    sides(root, { ".kb/symbols.yaml": only(IMPLEMENTS) });
    merge(root);
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain("[symbol-coverage] SYM-greet");
  });

  test("is refused when resolving the merge discards a link the merged side added", async () => {
    const root = repo();
    const added = manifest(
      record("greet", BOTH),
      record("other", BOTH),
      record("third", BOTH),
    );
    sides(root, {
      ".kb/symbols.yaml": added,
      "src/third.ts": "export function third() {}\n",
    });
    merge(root);
    put(root, { ".kb/symbols.yaml": full });
    rmSync(path.join(root, "src/third.ts"));
    git(root, "add -A");
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain("third in src/third.ts (removed");
  });

  test("passes a merge of a branch that left the links alone", async () => {
    const root = repo();
    sides(root, { "y.txt": "y\n" });
    merge(root);
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(text).not.toContain("firm_edit_unreviewed");
  });

  test("finds nothing to check in a merge that keeps only HEAD's files", async () => {
    const root = repo();
    sides(root, { "y.txt": "y\n" });
    git(root, "merge -q -s ours --no-ff --no-commit side");
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(text).toContain("No staged files found.");
  });

  test("does not ask again about a link HEAD itself removed earlier", async () => {
    const root = repo();
    sides(
      root,
      { "y.txt": "y\n" },
      {
        ".kb/symbols.yaml": manifest(
          record("greet", COVERED),
          record("other", BOTH),
        ),
      },
    );
    merge(root);
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(text).not.toContain("firm_edit_unreviewed");
  });
});

describe("a merge that leaves a link with a missing endpoint", () => {
  const extra = {
    ".kb/requirements/REQ-extra.md":
      "---\nid: REQ-extra\ntitle: Extra\nstatus: open\n---\n\nExtra.\n",
  };
  const shard = {
    ".kb/relationships/aa.yaml":
      "relationships:\n  - type: relates_to\n    from: REQ-greet\n    to: REQ-extra\n",
  };

  function dangling() {
    const root = repo();
    commit(root, extra);
    git(root, "checkout -q -b side");
    git(root, "rm -q .kb/requirements/REQ-extra.md");
    git(root, "commit --no-verify -qm delete");
    git(root, "checkout -q main");
    commit(root, shard);
    merge(root);
    return root;
  }

  test("is a coded finding, not a crash", async () => {
    const root = dangling();
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain(
      "[no-dangling-refs] REQ-greet relates_to REQ-extra, but the staged knowledge does not hold both.",
    );
    expect(text).not.toContain("Error running staged validation");
  });

  test("lists the finding in JSON and does not block a dry run", async () => {
    const root = dangling();
    const { result, text } = await stagedCheck(root, {
      format: "json",
      dryRun: true,
    });
    expect(result).toStrictEqual({ exitCode: 0 });
    const { structuredContent } = JSON.parse(text.trim());
    expect(
      structuredContent.violations.map(
        (violation: { rule: string; entityId: string }) => [
          violation.rule,
          violation.entityId,
        ],
      ),
    ).toStrictEqual([["no-dangling-refs", "REQ-greet"]]);
    expect(structuredContent.operationalError).toBeUndefined();
  });
});

describe("a staged symbols manifest that drifted from canonical form", () => {
  const drifted = `${full}# note\n`;

  test("is refused by the staged check", async () => {
    const root = repo();
    put(root, { ".kb/symbols.yaml": drifted });
    git(root, "add -A");
    const { result, text } = await stagedCheck(root);
    expect(result).toStrictEqual(BLOCKED);
    expect(text).toContain(
      "[symbols-manifest-layout] .kb/symbols.yaml is not in the canonical layout CI requires. Run kibi sync --refresh-symbol-coordinates, review the diff, and stage it.",
    );
    expect((await stagedCheck(root, { dryRun: true })).result).toStrictEqual({
      exitCode: 0,
    });
  });

  test("is listed under its rule in JSON", async () => {
    const root = repo();
    put(root, { ".kb/symbols.yaml": drifted });
    git(root, "add -A");
    const { text } = await stagedCheck(root, { format: "json" });
    expect(JSON.parse(text.trim()).structuredContent.violations).toMatchObject([
      { rule: "symbols-manifest-layout", entityId: ".kb/symbols.yaml" },
    ]);
  });

  test("is not charged to a commit that leaves it alone or deletes it", async () => {
    const root = repo();
    commit(root, { ".kb/symbols.yaml": drifted });
    put(root, { "y.txt": "y\n" });
    git(root, "add -A");
    expect((await stagedCheck(root)).text).not.toContain(
      "symbols-manifest-layout",
    );
    git(root, "rm -q .kb/symbols.yaml");
    const deleted = (await stagedCheck(root)).text;
    expect(deleted).not.toContain("symbols-manifest-layout");
    expect(deleted).not.toContain("Error running staged validation");
  });
});
