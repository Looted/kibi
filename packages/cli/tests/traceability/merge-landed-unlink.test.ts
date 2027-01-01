import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const CLI = resolve(import.meta.dir, "../../bin/kibi");
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const manifest = (linked: boolean) =>
  `symbols:\n  - id: SYM-body\n    title: body\n    sourceFile: src/body.ts\n    relationships:\n${
    linked ? "      - type: implements\n        target: REQ-firm\n" : ""
  }      - type: relates_to\n        target: REQ-firm\n`;

/** A repository on `develop` holding REQ-firm, `body` and `symbols`. */
function repository(symbols: string) {
  const root = mkdtempSync(join(tmpdir(), "kibi-landed-unlink-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  const commit = (message: string) => {
    git("add", ".");
    git("commit", "-qm", message);
  };
  git("init", "-q", "-b", "develop");
  git("config", "user.name", "fixture");
  git("config", "user.email", "fixture@example.invalid");
  write(
    ".kb/requirements/REQ-firm.md",
    "---\nid: REQ-firm\ntitle: REQ-firm\nstatus: open\nfirmness: firm\nsemantic_text: The body must hold.\n---\n\nThe body must hold.\n",
  );
  write("src/body.ts", "export function body() {\n  return 1;\n}\n");
  write(".kb/symbols.yaml", symbols);
  commit("base");
  git("branch", "feature");
  const check = () => {
    const run = spawnSync("bun", [CLI, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, KIBI_BRANCH: undefined },
    });
    return { status: run.status, output: `${run.stdout}${run.stderr}` };
  };
  return { git, write, commit, check };
}

/** `develop` drops a firm link with no receipt; `feature` then merges it. */
function mergeOfUnlink(published: boolean) {
  const { git, write, commit, check } = repository(manifest(true));
  write(".kb/symbols.yaml", manifest(false));
  commit("unlink");
  if (published) {
    git("update-ref", "refs/remotes/origin/develop", "develop");
    git(
      "symbolic-ref",
      "refs/remotes/origin/HEAD",
      "refs/remotes/origin/develop",
    );
  }
  git("checkout", "-q", "feature");
  write("src/other.ts", "export const other = 1;\n");
  commit("feature work");
  git("merge", "-q", "--no-ff", "--no-commit", "develop");
  return check();
}

/** `develop` links a symbol that `feature` removed, and `feature` merges it. */
function mergeOfRemovedSymbol() {
  const { git, write, commit, check } = repository(manifest(false));
  write(".kb/symbols.yaml", manifest(true));
  commit("link");
  git("checkout", "-q", "feature");
  write(".kb/symbols.yaml", "symbols: []\n");
  git("rm", "-q", "src/body.ts");
  commit("remove body");
  try {
    git("merge", "-q", "--no-ff", "--no-commit", "develop");
  } catch {
    // Both sides changed the manifest; the merge keeps the removal.
  }
  write(".kb/symbols.yaml", "symbols: []\n");
  git("add", ".kb/symbols.yaml");
  return check();
}

describe("a firm link the default branch dropped", () => {
  test("is not judged as the merging branch's own change", () => {
    const run = mergeOfUnlink(true);
    expect(run.output).not.toContain("firm_edit_unreviewed");
    expect(run.status).toBe(0);
  }, 120_000);

  test("is judged while the merged side is not on the default branch", () => {
    const run = mergeOfUnlink(false);
    expect(run.output).toContain("firm_edit_unreviewed");
    expect(run.status).toBe(1);
  }, 120_000);
});

describe("a link to a symbol the merging branch removed", () => {
  test("is not offered for restoring", () => {
    const run = mergeOfRemovedSymbol();
    expect(run.output).toContain("HEAD removed this symbol itself");
    expect(run.output).not.toContain("Restore the link and stage it");
  }, 120_000);
});
