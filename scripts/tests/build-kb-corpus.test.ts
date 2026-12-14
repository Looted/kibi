import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DEFAULT_OUT,
  LEGACY_RECIPES,
  ROUTE_RECIPES,
  buildCorpusFile,
  npmInstall,
  packageFor,
  recipesFor,
  runBuildCorpusCli,
  runBuildCorpusIfMain,
  runRecipe,
} from "../build-kb-corpus";
import { parseCorpusFile, scenarioTree } from "../kb-corpus";

/**
 * A stand-in for a published CLI: it keeps entities as files, records a sync
 * cache per branch and answers the routes the recipes call. FAKE_* variables
 * switch its failure modes.
 */
const FAKE_KIBI = `
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const args = process.argv.slice(2);
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const stdin = () => JSON.parse(fs.readFileSync(0, "utf8"));
const lane = { req: "requirements", scenario: "scenarios", test: "tests", symbol: "symbols", fact: "facts" };
const [command] = args;
if (command === "--version") console.log("Kibi fake 1");
else if (command === "init") {
  write(".gitignore", ".kb/branches/*/rdf/\\n");
  write(".kb/schema/entities.pl", "schema\\n");
  write(".kb/branches/key/branch.json", "{}\\n");
  write(".kb/branches/key/rdf/lock", "x");
} else if (command === "upsert") {
  const input = stdin();
  if (process.env.FAKE_UPSERT_REFUSES) {
    console.log(JSON.stringify({ status: "error" }));
  } else {
    write(\`.kb/\${lane[input.type]}/\${input.id}.md\`, JSON.stringify(input) + "\\n");
    console.log(JSON.stringify({ status: "success" }));
  }
} else if (command === "model") {
  const input = stdin();
  const id = input.requirementId;
  console.log(JSON.stringify({ status: "success", data: { applyPlan: [
    { type: "fact", id: "FACT-" + id, properties: { title: "f", status: "active" } },
    { type: "req", id, properties: { title: "r", status: "open" }, relationships: [{ type: "constrains", from: id, to: "FACT-" + id }] },
  ] } }));
} else if (command === "sync") {
  if (process.env.FAKE_SYNC_FAILS) { console.error("sync refused"); process.exit(1); }
  const branch = spawnSync("git", ["symbolic-ref", "--short", "HEAD"], { encoding: "utf8" }).stdout.trim();
  write(".kb/branches/key-" + branch + "/sync-cache.json", "{}\\n");
} else if (command === "check") {
  if (process.env.FAKE_CHECK_TEXT) console.log("not json");
  else if (process.env.FAKE_CHECK_EMPTY) console.log("{}");
  else console.log(JSON.stringify({ structuredContent: { violations: [{ rule: "some-rule", entityId: "REQ-1" }] } }));
}
`;

const FAKE_NPM = `#!/bin/sh
echo "$*" >> "$FAKE_NPM_LOG"
if [ "$FAKE_NPM_FAILS" = "1" ]; then echo "boom" >&2; exit 1; fi
if [ "$1" = "view" ]; then
  echo '{"1.2.3": "2026-01-01T00:00:00.000Z"}'
  exit 0
fi
mkdir -p node_modules/.bin
echo '#!/bin/sh' > node_modules/.bin/kibi
chmod +x node_modules/.bin/kibi
`;

// The recipes spawn a stand-in CLI dozens of times.
setDefaultTimeout(120_000);

const created: string[] = [];
const savedEnv = { ...process.env };

function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "build-kb-corpus-test-"));
  created.push(dir);
  return dir;
}

function fakeCli() {
  const dir = tempDir();
  const script = path.join(dir, "fake-kibi.cjs");
  writeFileSync(script, FAKE_KIBI);
  return { bin: "node", args: [script] };
}

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in savedEnv)) Reflect.deleteProperty(process.env, key);
  }
  Object.assign(process.env, savedEnv);
  for (const dir of created.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

describe("recipes", () => {
  test("legacy releases get the hand-written recipes, later ones the route recipes", () => {
    expect(recipesFor("0.19.0")).toBe(LEGACY_RECIPES);
    expect(recipesFor("2.47.1")).toBe(ROUTE_RECIPES);
  });

  test("the package name follows where the version was published", () => {
    expect(packageFor("0.19.0")).toBe("kibi-cli");
    expect(packageFor("1.0.1")).toBe("kibi-cli");
    expect(packageFor("2.47.1")).toBe("kibi-cli");
    expect(packageFor("2.48.0")).toBe("@getkibi/cli");
    expect(packageFor("3.0.0")).toBe("@getkibi/cli");
  });

  test("every route recipe runs against a CLI that answers the routes", () => {
    const cli = fakeCli();
    for (const [name, recipe] of Object.entries(ROUTE_RECIPES)) {
      const result = runRecipe(cli, recipe, tempDir());
      expect(result.description, name).toBe(recipe.description);
      expect(result.ownBlocking).toEqual(["some-rule REQ-1"]);
      expect(Object.keys(result.tree)).not.toContain(
        ".kb/branches/key/rdf/lock",
      );
    }
  });

  test("every legacy recipe runs", () => {
    const cli = fakeCli();
    for (const recipe of Object.values(LEGACY_RECIPES)) {
      expect(() => runRecipe(cli, recipe, tempDir())).not.toThrow();
    }
  });

  test("records commits, merges, staged files and moved contents", () => {
    const cli = fakeCli();
    const result = runRecipe(
      cli,
      {
        description: "d",
        steps: [
          { op: "write", path: "a.txt", content: "one" },
          { op: "commit", paths: ["."] },
          { op: "branch", name: "feature" },
          { op: "write", path: "b.txt", content: "b" },
          { op: "commit", paths: ["."] },
          { op: "checkout", name: "main" },
          { op: "merge", name: "feature" },
          { op: "write", path: "a.txt", content: "two" },
          { op: "write", path: "c.txt", content: "c" },
          { op: "stage", paths: ["c.txt"] },
          { op: "remove", paths: ["b.txt"] },
        ],
      },
      tempDir(),
    );
    expect(result.git.branch).toBe("main");
    expect(result.git.staged).toEqual(["c.txt"]);
    const commits = result.git.commits;
    expect(commits.map((commit) => [commit.branch, commit.merge])).toEqual([
      ["main", undefined],
      ["feature", undefined],
      ["main", "feature"],
    ]);
    expect(commits[0]?.contents).toEqual({ "a.txt": "one" });
    // b.txt was removed after its commit, so the commit keeps its content.
    expect(commits[1]?.contents).toEqual({ "b.txt": "b" });
    expect(result.tree["b.txt"]).toBeUndefined();
  });

  test("a step that fails stops the recipe with the CLI's message", () => {
    const cli = fakeCli();
    process.env.FAKE_SYNC_FAILS = "1";
    expect(() =>
      runRecipe(cli, ROUTE_RECIPES["committed-clean"] as never, tempDir()),
    ).toThrow("kibi sync failed: sync refused");
    Reflect.deleteProperty(process.env, "FAKE_SYNC_FAILS");
    process.env.FAKE_UPSERT_REFUSES = "1";
    expect(() =>
      runRecipe(cli, ROUTE_RECIPES["committed-clean"] as never, tempDir()),
    ).toThrow("kibi upsert refused");
  });

  test("a check that prints no findings or no JSON records none", () => {
    const cli = fakeCli();
    const recipe = { description: "d", steps: [] };
    process.env.FAKE_CHECK_TEXT = "1";
    expect(runRecipe(cli, recipe, tempDir()).ownBlocking).toEqual([]);
    Reflect.deleteProperty(process.env, "FAKE_CHECK_TEXT");
    process.env.FAKE_CHECK_EMPTY = "1";
    expect(runRecipe(cli, recipe, tempDir()).ownBlocking).toEqual([]);
  });

  test("a route that prints no JSON is reported with its status", () => {
    expect(() =>
      runRecipe(
        {
          bin: "node",
          args: ["-e", "process.exit(process.argv[1] === 'init' ? 0 : 3)"],
        },
        { description: "d", steps: [{ op: "upsert", input: {} }] },
        tempDir(),
      ),
    ).toThrow("kibi upsert printed no JSON (status 3)");
  });

  test("a CLI that cannot be run is reported", () => {
    expect(() =>
      runRecipe(
        { bin: "/nonexistent/kibi", args: [] },
        { description: "d", steps: [] },
        tempDir(),
      ),
    ).toThrow();
  });
});

describe("buildCorpusFile", () => {
  test("writes one corpus file for the version", () => {
    const out = tempDir();
    const target = buildCorpusFile({
      version: "2.47.1",
      packageName: "kibi-cli",
      out: path.join(out, "nested"),
      deps: { install: () => fakeCli() },
    });
    expect(target).toBe(path.join(out, "nested", "2.47.1.json"));
    const file = parseCorpusFile(readFileSync(target, "utf8"));
    expect(file.cli).toBe("kibi-cli@2.47.1");
    expect(file.version).toBe("Kibi fake 1");
    expect(Object.keys(file.scenarios)).toEqual(Object.keys(ROUTE_RECIPES));
    expect(Object.keys(scenarioTree(file, "committed-clean"))).toContain(
      ".kb/requirements/REQ-export-header.md",
    );
  });
});

describe("runBuildCorpusCli", () => {
  const deps = { install: () => fakeCli() };

  test("builds each version into --out and picks the package by version", () => {
    const out = tempDir();
    const installs: string[] = [];
    const written = runBuildCorpusCli(
      ["0.19.0", "--out", out, "2.48.0", "--package", "custom"],
      {
        install: (packageName, version) => {
          installs.push(`${packageName}@${version}`);
          return fakeCli();
        },
      },
    );
    expect(installs).toEqual(["custom@0.19.0", "custom@2.48.0"]);
    expect(written.map((file) => path.basename(file))).toEqual([
      "0.19.0.json",
      "2.48.0.json",
    ]);
    expect(readdirSync(out).sort()).toEqual(["0.19.0.json", "2.48.0.json"]);
  });

  test("names the package by version without --package, and keeps --out without a value", () => {
    const seen: string[] = [];
    const cwd = process.cwd();
    const out = tempDir();
    process.chdir(out);
    try {
      runBuildCorpusCli(["2.47.1", "--out"], {
        install: (packageName) => {
          seen.push(packageName);
          return fakeCli();
        },
      });
      expect(seen).toEqual(["kibi-cli"]);
      expect(readdirSync(path.join(out, DEFAULT_OUT))).toEqual(["2.47.1.json"]);
    } finally {
      process.chdir(cwd);
    }
  });

  test("needs at least one version", () => {
    expect(() => runBuildCorpusCli([], deps)).toThrow("usage:");
  });
});

describe("runBuildCorpusIfMain", () => {
  test("does nothing when the module is imported", () => {
    expect(runBuildCorpusIfMain(false, [])).toEqual([]);
  });

  test("builds and reports each file when it is the entry point", () => {
    const out = tempDir();
    const lines: string[] = [];
    const written = runBuildCorpusIfMain(true, ["2.47.1", "--out", out], {
      install: () => fakeCli(),
      log: (line) => lines.push(line),
    });
    expect(written).toHaveLength(1);
    expect(lines).toEqual([`wrote ${path.join(out, "2.47.1.json")}`]);
  });
});

describe("npmInstall", () => {
  function fakeNpm(): { log: string } {
    const root = tempDir();
    const bin = path.join(root, "bin");
    mkdirSync(bin);
    writeFileSync(path.join(bin, "npm"), FAKE_NPM);
    chmodSync(path.join(bin, "npm"), 0o755);
    const log = path.join(root, "npm.log");
    writeFileSync(log, "");
    process.env.PATH = `${bin}:${savedEnv.PATH}`;
    process.env.FAKE_NPM_LOG = log;
    return { log };
  }

  test("installs the version as it resolved on its release day", () => {
    const { log } = fakeNpm();
    const dir = tempDir();
    const cli = npmInstall("kibi-cli", "1.2.3", dir);
    expect(cli).toEqual({
      bin: path.join(dir, "node_modules", ".bin", "kibi"),
      args: [],
    });
    expect(readFileSync(path.join(dir, "package.json"), "utf8")).toContain(
      "private",
    );
    expect(readFileSync(log, "utf8").trim().split("\n")).toEqual([
      "view kibi-cli time --json",
      "install kibi-cli@1.2.3 --before 2026-01-01T00:00:00.000Z --no-audit --no-fund",
    ]);
  });

  test("refuses a version npm does not list", () => {
    fakeNpm();
    expect(() => npmInstall("kibi-cli", "9.9.9", tempDir())).toThrow(
      "kibi-cli@9.9.9 is not published",
    );
  });

  test("reports an npm failure", () => {
    fakeNpm();
    process.env.FAKE_NPM_FAILS = "1";
    expect(() => npmInstall("kibi-cli", "1.2.3", tempDir())).toThrow("boom");
  });
});
