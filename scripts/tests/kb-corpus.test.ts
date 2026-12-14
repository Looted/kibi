import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type CorpusGit,
  captureTree,
  composeCorpusFile,
  git,
  parseCorpusFile,
  restoreScenario,
  scenarioTree,
  serializeCorpusFile,
} from "../kb-corpus";

const created: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "kb-corpus-test-"));
  created.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of created.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function put(root: string, files: Record<string, string>): void {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

describe("captureTree", () => {
  test("keeps text files and skips derived stores, locks and .git", () => {
    const root = tempDir();
    put(root, {
      "a.txt": "a",
      "src/b.ts": "b",
      ".kb/requirements/REQ-1.md": "req",
      ".kb/branches/key/branch.json": "{}",
      ".kb/branches/key/sync-cache.json": "{}",
      ".kb/branches/key/rdf/lock": "x",
      ".kb/branches/key/rdf/aa/bb/file.jrn": "x",
      ".kb/branches/key/kb.rdf": "x",
      ".kb/branches/key/CURRENT": "x",
      ".kb/branches/key/storage.json": "x",
      ".kb/branches/key/.kibi-lock-owner.json": "x",
      ".kb/usage.log": "x",
      ".kb/briefs/b.md": "x",
      ".kb/proof/runs/r.json": "x",
      ".kb/migrations/main.json": "x",
      ".env.kibi": "x",
      "node_modules/pkg/index.js": "x",
    });
    git(root, ["init", "-q", "-b", "main"]);
    expect(Object.keys(captureTree(root))).toEqual([
      ".kb/branches/key/branch.json",
      ".kb/branches/key/sync-cache.json",
      ".kb/requirements/REQ-1.md",
      "a.txt",
      "src/b.ts",
    ]);
  });

  test("refuses a file that is not UTF-8 text", () => {
    const root = tempDir();
    writeFileSync(path.join(root, "blob.bin"), Buffer.from([0xff, 0xfe, 0x00]));
    expect(() => captureTree(root)).toThrow("blob.bin is not UTF-8 text");
  });
});

const GIT: CorpusGit = { commits: [], branch: "main", staged: [] };

describe("composeCorpusFile", () => {
  test("keeps shared files once and each scenario's differences", () => {
    const file = composeCorpusFile(
      { cli: "kibi-cli@1.0.0", version: "Kibi 1" },
      {
        one: {
          description: "one",
          tree: { shared: "s", changed: "1", extra: "x" },
          git: GIT,
          ownBlocking: [],
        },
        two: {
          description: "two",
          tree: { shared: "s", changed: "2" },
          git: GIT,
          ownBlocking: ["rule REQ-1"],
        },
      },
    );
    expect(file.base).toEqual({ shared: "s" });
    expect(file.scenarios.one?.files).toEqual({ changed: "1", extra: "x" });
    expect(file.scenarios.one?.without).toBeUndefined();
    expect(file.scenarios.two?.files).toEqual({ changed: "2" });
    expect(scenarioTree(file, "one")).toEqual({
      shared: "s",
      changed: "1",
      extra: "x",
    });
    expect(scenarioTree(file, "two")).toEqual({ shared: "s", changed: "2" });
    expect(file.scenarios.two?.ownBlocking).toEqual(["rule REQ-1"]);
  });

  test("records base files a scenario lacks", () => {
    const file = composeCorpusFile(
      { cli: "c", version: "v" },
      {
        a: {
          description: "a",
          tree: { x: "1", y: "2" },
          git: GIT,
          ownBlocking: [],
        },
        b: { description: "b", tree: { x: "1" }, git: GIT, ownBlocking: [] },
      },
    );
    // `y` differs by absence, so it is not shared.
    expect(file.base).toEqual({ x: "1" });
    const lacking = composeCorpusFile(
      { cli: "c", version: "v" },
      { a: { description: "a", tree: {}, git: GIT, ownBlocking: [] } },
    );
    expect(lacking.base).toEqual({});
    expect(composeCorpusFile({ cli: "c", version: "v" }, {}).base).toEqual({});
  });

  test("a base file removed in one scenario is listed as without", () => {
    const file = composeCorpusFile(
      { cli: "c", version: "v" },
      {
        a: { description: "a", tree: { x: "1" }, git: GIT, ownBlocking: [] },
        b: { description: "b", tree: { x: "1" }, git: GIT, ownBlocking: [] },
      },
    );
    const edited = {
      ...file,
      scenarios: {
        ...file.scenarios,
        b: { ...file.scenarios.b, without: ["x"] },
      },
    } as typeof file;
    expect(scenarioTree(edited, "b")).toEqual({});
  });
});

describe("serialization", () => {
  test("round trips and rejects another format", () => {
    const file = composeCorpusFile({ cli: "c", version: "v" }, {});
    expect(parseCorpusFile(serializeCorpusFile(file))).toEqual(file);
    expect(() => parseCorpusFile('{"format":99}')).toThrow(
      "unsupported corpus format 99",
    );
  });

  test("scenarioTree names a missing scenario", () => {
    const file = composeCorpusFile({ cli: "c", version: "v" }, {});
    expect(() => scenarioTree(file, "nope")).toThrow("no scenario nope");
  });
});

describe("git", () => {
  test("reports a failing command with its error", () => {
    const root = tempDir();
    expect(() => git(root, ["log"])).toThrow("git log failed");
  });
});

describe("restoreScenario", () => {
  const file = composeCorpusFile(
    { cli: "c", version: "v" },
    {
      history: {
        description: "history",
        tree: { "a.txt": "a2", "b.txt": "b", "c.txt": "c", "d.txt": "d" },
        git: {
          commits: [
            { branch: "main", files: ["a.txt"], contents: { "a.txt": "a1" } },
            { branch: "feature", files: ["b.txt"] },
            { branch: "main", files: [], merge: "feature" },
            { branch: "feature", files: ["c.txt"] },
          ],
          branch: "main",
          staged: ["d.txt"],
        },
        ownBlocking: [],
      },
      plain: {
        description: "plain",
        tree: { "a.txt": "a" },
        git: { commits: [], branch: "main", staged: [] },
        ownBlocking: [],
      },
    },
  );

  test("recreates the history, the index and the checked-out branch", () => {
    const root = tempDir();
    restoreScenario(file, "history", root);
    expect(git(root, ["symbolic-ref", "--short", "HEAD"]).trim()).toBe("main");
    expect(git(root, ["show", "main~1:a.txt"]).toString()).toBe("a1");
    expect(
      git(root, ["branch", "--list"])
        .split("\n")
        .map((l) => l.trim().replace("* ", ""))
        .filter(Boolean)
        .sort(),
    ).toEqual(["feature", "main"]);
    expect(git(root, ["ls-files"]).trim().split("\n")).toEqual([
      "a.txt",
      "b.txt",
      "d.txt",
    ]);
    expect(git(root, ["diff", "--cached", "--name-only"]).trim()).toBe("d.txt");
    expect(git(root, ["status", "--porcelain"]).split("\n")).toContain(
      "?? c.txt",
    );
    expect(readFileSync(path.join(root, "a.txt"), "utf8")).toBe("a2");
  });

  test("a scenario without history stays untracked and checks out nothing", () => {
    const root = tempDir();
    restoreScenario(file, "plain", root);
    expect(existsSync(path.join(root, "a.txt"))).toBe(true);
    expect(git(root, ["status", "--porcelain"]).trim()).toBe("?? a.txt");
  });

  test("ends on a branch other than the last one committed to", () => {
    const root = tempDir();
    const ending = composeCorpusFile(
      { cli: "c", version: "v" },
      {
        s: {
          description: "s",
          tree: { "a.txt": "a", "b.txt": "b" },
          git: {
            commits: [
              { branch: "main", files: ["a.txt"] },
              { branch: "feature", files: ["b.txt"] },
            ],
            branch: "main",
            staged: [],
          },
          ownBlocking: [],
        },
      },
    );
    restoreScenario(ending, "s", root);
    expect(git(root, ["symbolic-ref", "--short", "HEAD"]).trim()).toBe("main");
  });
});
