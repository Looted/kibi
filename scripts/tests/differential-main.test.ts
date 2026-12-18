import { afterAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import {
  type MainDeps,
  parseArguments,
  runDifferential,
} from "../differential/main";
import type { CliResult, Scenario } from "../differential/types";

const MANIFEST = JSON.stringify({
  release: "2026.12.3",
  packages: {
    "@getkibi/cli": "2.48.0",
    "@getkibi/mcp": "3.32.0",
    "@getkibi/codex": "2.16.3",
  },
});

function scenario(id: string, extra: Partial<Scenario> = {}): Scenario {
  return {
    id,
    findings: [1],
    summary: `${id} works`,
    expect: { includes: ["fixed"] },
    async run(context) {
      context.observe(
        "out",
        context.side.name === "baseline" ? BASELINE_TEXT : CANDIDATE_TEXT,
      );
    },
    ...extra,
  };
}
afterAll(() =>
  rmSync("/tmp/differential-main-test", { recursive: true, force: true }),
);

let BASELINE_TEXT = "fixed";
let CANDIDATE_TEXT = "fixed";

function setup(
  argv: string[],
  options: {
    scenarios?: Scenario[];
    changesets?: Record<string, string>;
    /** Package directory to its package.json name and CHANGELOG.md. */
    packages?: Record<string, { name?: string; changelog?: string }>;
    broken?: boolean;
  } = {},
) {
  const scenarios = options.scenarios ?? [
    scenario("one"),
    scenario("two", { candidateOnly: true }),
  ];
  const logs: string[] = [];
  const written: Record<string, string> = {};
  const ok: CliResult = {
    code: 0,
    signal: null,
    stdout: "",
    stderr: "",
    timedOut: false,
  };
  const deps: MainDeps = {
    argv,
    repoRoot: "/repo",
    cacheRoot: "/cache",
    tmpRoot: "/tmp/differential-main-test",
    sources: {
      env: {},
      readFile: () => `[${MANIFEST}]`,
      npmLatest: async (name) =>
        ({
          "@getkibi/cli": "2.48.0",
          "@getkibi/mcp": "3.32.0",
          "@getkibi/codex": "2.16.3",
        })[name] ?? "",
    },
    sideDeps: {
      spawn: async () => ok,
      exists: () => true,
      mkdir: () => undefined,
      writeFile: () => undefined,
      readFile: (file) =>
        file.endsWith("release.json") ? MANIFEST : '{"version":"1.0.0"}',
      env: {},
    },
    scenarioDeps: {
      spawn: async () => ok,
      tmpRoot: "/tmp/differential-main-test",
      baseEnv: {},
      node: "node",
    },
    listDirectory: (directory) =>
      directory.endsWith("/packages")
        ? Object.keys(options.packages ?? {})
        : directory.endsWith(".changeset")
          ? ["README.md", ...Object.keys(options.changesets ?? {}), "notes.txt"]
          : scenarios
              .map((entry) => `${entry.id}.scenario.ts`)
              .concat(options.broken ? ["broken.scenario.ts"] : [])
              .concat("helper.ts"),
    readFile: (file) => {
      const pkg = /\/packages\/([^/]+)\/(package\.json|CHANGELOG\.md)$/.exec(
        file,
      );
      if (pkg) {
        const entry = options.packages?.[pkg[1] as string];
        if (pkg[2] === "package.json" && entry?.name !== undefined)
          return JSON.stringify({ name: entry.name });
        if (pkg[2] === "CHANGELOG.md" && entry?.changelog !== undefined)
          return entry.changelog;
        throw new Error(`ENOENT ${file}`);
      }
      return options.changesets?.[file.split("/").pop() as string] ?? "";
    },
    writeFile: (file, text) => {
      written[file] = text;
    },
    importModule: async (file) => {
      const id = (file.split("/").pop() ?? "").replace(".scenario.ts", "");
      return {
        default:
          scenarios.find((entry) => entry.id === id) ??
          ({ id: "Bad" } as unknown as Scenario),
      };
    },
    log: (line) => void logs.push(line),
  };
  return { deps, logs, written };
}

describe("parseArguments", () => {
  test("reads every option", () => {
    expect(
      parseArguments([
        "--list",
        "--cache-key",
        "--only",
        "a, b",
        "--out",
        "/o",
        "--concurrency",
        "2",
      ]),
    ).toEqual({
      list: true,
      cacheKey: true,
      only: ["a", "b"],
      out: "/o",
      concurrency: 2,
    });
    expect(parseArguments([])).toEqual({
      list: false,
      cacheKey: false,
      only: undefined,
      out: undefined,
      concurrency: 4,
    });
  });

  test("rejects unknown and incomplete options", () => {
    expect(() => parseArguments(["--nope"])).toThrow("unknown argument --nope");
    expect(() => parseArguments(["--only"])).toThrow("--only needs a value");
    expect(() => parseArguments(["--concurrency", "0"])).toThrow(
      "positive integer",
    );
  });
});

describe("runDifferential", () => {
  test("lists scenarios", async () => {
    const { deps, logs } = setup(["--list"]);
    expect(await runDifferential(deps)).toBe(0);
    expect(logs).toEqual([
      "one\tfindings 1\tone works",
      "two\tfindings 1\ttwo works",
    ]);
  });

  test("stops on a malformed corpus", async () => {
    const { deps, logs } = setup(["--list"], { broken: true });
    expect(await runDifferential(deps)).toBe(1);
    expect(logs[0]).toContain("corpus:");
  });

  test("prints the cache key of the last release", async () => {
    const { deps, logs } = setup(["--cache-key"]);
    expect(await runDifferential(deps)).toBe(0);
    expect(logs).toEqual(["kibi-differential-2026.12.3-2.48.0-3.32.0-2.16.3"]);
  });

  test("refuses unknown scenario ids in --only", async () => {
    const { deps, logs } = setup(["--only", "ghost"]);
    expect(await runDifferential(deps)).toBe(1);
    expect(logs).toEqual(["--only names unknown scenarios: ghost"]);
  });

  test("passes when both sides agree, and writes transcripts", async () => {
    BASELINE_TEXT = "fixed";
    CANDIDATE_TEXT = "fixed";
    const { deps, logs, written } = setup(["--out", "/out"]);
    expect(await runDifferential(deps)).toBe(0);
    expect(logs.at(-1)).toContain("2 scenarios agree with release 2026.12.3");
    expect(Object.keys(written).sort()).toEqual([
      "/out/baseline/one.txt",
      "/out/candidate/one.txt",
      "/out/candidate/two.txt",
    ]);
  });

  test("fails on an undeclared difference and passes when a changeset declares it", async () => {
    BASELINE_TEXT = "broken";
    CANDIDATE_TEXT = "fixed";
    const failing = setup([]);
    expect(await runDifferential(failing.deps)).toBe(1);
    expect(
      failing.logs.some((line) => line.startsWith("FAIL one: output differs")),
    ).toBe(true);
    expect(failing.logs.at(-1)).toBe("differential: 1 problem(s)");

    const declared = setup([], {
      changesets: { "a.md": "<!-- differential: one -->" },
    });
    expect(await runDifferential(declared.deps)).toBe(0);
  });

  test("a marker stays declared after the version step consumed its changeset", async () => {
    BASELINE_TEXT = "broken";
    CANDIDATE_TEXT = "fixed";
    const changelog = [
      "# kibi-cli",
      "",
      "## 2.49.0",
      "",
      "### Minor Changes",
      "",
      "- abc: **Fixed.** Text.\n  <!-- differential: one -->",
      "",
      "## 2.48.0",
      "",
      "- old: <!-- differential: two -->",
      "",
    ].join("\n");
    // The release PR: no pending changeset, the changelog carries the marker.
    const released = setup([], {
      packages: {
        cli: { name: "@getkibi/cli", changelog },
        nothing: {},
        nolog: { name: "@getkibi/nolog" },
      },
    });
    expect(await runDifferential(released.deps)).toBe(0);
    // The same run without the changelog is the reported failure.
    const lost = setup([], {
      packages: { cli: { name: "@getkibi/cli", changelog: "# kibi-cli\n" } },
    });
    expect(await runDifferential(lost.deps)).toBe(1);
    // A section the published release already has declares nothing.
    BASELINE_TEXT = "fixed";
    const old = setup([], {
      packages: { cli: { name: "@getkibi/cli", changelog } },
    });
    expect(await runDifferential(old.deps)).toBe(1);
    expect(old.logs.some((line) => line.includes("one: declared"))).toBe(true);
  });

  test("with --only, declarations for other known scenarios are not judged, unknown ones still are", async () => {
    BASELINE_TEXT = "fixed";
    CANDIDATE_TEXT = "fixed";
    const other = setup(["--only", "one"], {
      changesets: { "a.md": "<!-- differential: two -->" },
    });
    expect(await runDifferential(other.deps)).toBe(0);
    const unknown = setup(["--only", "one"], {
      changesets: { "a.md": "<!-- differential: ghost -->" },
    });
    expect(await runDifferential(unknown.deps)).toBe(1);
  });
});
