import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { indexRepo, main, worktreeRepo } from "../check-changeset-claims.ts";

const CHANGESET =
  '---\n"@getkibi/cli": patch\n---\n\n<!-- release: fix -->\n\n**Refuses it.** It is refused.';
const TEST_FILE = `import { test, expect } from "bun:test";
import { createConsumerWorkspace } from "./workspace.js";
test("it is refused", () => {
  expect(createConsumerWorkspace("x")).toBeDefined();
});
`;

let root: string;
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, stdio: "pipe" });
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

function run(argv: string[]) {
  const log: string[] = [];
  const error: string[] = [];
  const code = main(argv, root, {
    log: (line) => log.push(line),
    error: (line) => error.push(line),
  });
  return { code, log, error };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "kibi-claims-"));
  git("init", "-q");
  put("t/a.test.ts", TEST_FILE);
  put(".changeset/a.md", CHANGESET);
  put(".changeset/README.md", "# readme");
  git("add", "-A");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("check-changeset-claims", () => {
  test("the index is what --staged reads, the working tree otherwise", () => {
    const linked = `${CHANGESET} <!-- test: t/a.test.ts::it is refused -->\n`;
    put(".changeset/a.md", linked);
    // Not staged yet: the index still holds the unlinked changeset.
    expect(run(["--staged"]).code).toBe(1);
    expect(run([]).code).toBe(0);
    git("add", ".changeset/a.md");
    expect(run(["--staged"]).code).toBe(0);
  });

  test("prints a problem per claim and how to link it", () => {
    put(
      ".changeset/b.md",
      `${CHANGESET.replace("It is refused.", "It is refused with `A_B`.")}\n`,
    );
    const result = run([]);
    expect(result.code).toBe(1);
    expect(result.error.join("\n")).toContain(".changeset/b.md");
    expect(result.error.at(-1)).toContain("CONTRIBUTING.md");
    rmSync(join(root, ".changeset/b.md"));
  });

  test("a clean run says how many claims it checked, and prints notes", () => {
    put(
      ".changeset/c.md",
      `${CHANGESET.replace("Refuses it.", "Spawns less.").replace("It is refused.", "It no longer spawns git.")}\n`,
    );
    const result = run([]);
    expect(result.code).toBe(0);
    expect(result.log[0]).toStartWith("note:");
    expect(result.log.at(-1)).toContain("1 claim(s)");
    rmSync(join(root, ".changeset/c.md"));
  });

  test("a missing or untracked path reads as absent", () => {
    expect(indexRepo(root).read("nope.ts")).toBeUndefined();
    expect(worktreeRepo(root).read("nope.ts")).toBeUndefined();
    expect(worktreeRepo(root).list("nope")).toEqual([]);
    put("untracked.txt", "x");
    expect(indexRepo(root).read("untracked.txt")).toBeUndefined();
    expect(indexRepo(root).list(".changeset").sort()).toEqual([
      "README.md",
      "a.md",
    ]);
    expect(indexRepo(root).list("nope")).toEqual([]);
  });

  test("a changeset whose name has non-ASCII letters is listed", () => {
    put(".changeset/zażółć-refusal.md", CHANGESET);
    git("add", ".changeset");
    expect(indexRepo(root).list(".changeset")).toContain("zażółć-refusal.md");
    expect(run(["--staged"]).error.join("\n")).toContain("zażółć-refusal.md");
    git("rm", "-q", "--cached", ".changeset/zażółć-refusal.md");
    rmSync(join(root, ".changeset/zażółć-refusal.md"));
  });

  test("outside a Git repository the index lists nothing", () => {
    const outside = mkdtempSync(join(tmpdir(), "kibi-claims-outside-"));
    try {
      expect(indexRepo(outside).list(".changeset")).toEqual([]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
