import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type CorpusCommit,
  type CorpusGit,
  captureTree,
  composeCorpusFile,
  git,
  serializeCorpusFile,
} from "./kb-corpus";

/**
 * Builds the per-release knowledge-base corpus: it installs a published Kibi
 * CLI, runs a fixed set of authoring recipes with it in temporary Git
 * repositories and writes the resulting trees to
 * `packages/cli/tests/fixtures/upgrade-corpus/<cli version>.json`.
 *
 *   bun scripts/build-kb-corpus.ts <version>... [--out <dir>] [--package <name>]
 *
 * `<version>` is a version of the npm package (`kibi-cli` up to 2.47.1,
 * `@getkibi/cli` after). Run it once per release, with the version that
 * release publishes, and commit the file it writes.
 */

export const DEFAULT_OUT = "packages/cli/tests/fixtures/upgrade-corpus";

type Json = Record<string, unknown>;

/** One authoring step of a recipe. */
export type Step =
  | Readonly<{ op: "write"; path: string; content: string }>
  | Readonly<{ op: "kibi"; args: readonly string[] }>
  | Readonly<{ op: "upsert"; input: Json }>
  /** `kibi model` for a clause, then each step of its apply plan through upsert. */
  | Readonly<{
      op: "model";
      input: Json;
      context: string;
      /** Relationships from the requirement, added to the plan's own. */
      links: readonly Json[];
    }>
  | Readonly<{ op: "branch"; name: string }>
  | Readonly<{ op: "checkout"; name: string }>
  | Readonly<{ op: "merge"; name: string }>
  /** Delete paths from the working tree, as a fresh clone lacks them. */
  | Readonly<{ op: "remove"; paths: readonly string[] }>
  | Readonly<{ op: "stage"; paths: readonly string[] }>
  | Readonly<{ op: "commit"; paths: readonly string[] }>;

export type Recipe = Readonly<{
  description: string;
  steps: readonly Step[];
}>;

const CONTEXT =
  "## Context\n\nFinance tooling parses what the service produces and rejects files that deviate, so this behaviour is part of the contract with that team.";

const prose = (id: string, title: string, text: string): Step => ({
  op: "upsert",
  input: {
    type: "req",
    id,
    properties: { title, status: "open", priority: "should" },
    document: { body: `${text}\n\n${CONTEXT}\n` },
  },
});

const grounded = (
  id: string,
  text: string,
  claim: Json,
  links: readonly Json[] = [],
): Step => ({
  op: "model",
  input: {
    mode: "requirement",
    type: "req",
    requirementId: id,
    text,
    ...claim,
  },
  context: `${text}\n\n${CONTEXT}\n`,
  links,
});

const RATE_LIMIT = grounded(
  "REQ-rate-limit",
  "The API must allow at most 100 requests per minute per key.",
  {
    subjectKey: "api.rate_limit",
    propertyKey: "requests_per_minute",
    operator: "lte",
    value: 100,
  },
);

/** A requirement, its scenario, its test and the code symbol that implements it. */
const CHAIN: readonly Step[] = [
  {
    op: "write",
    path: "src/export.ts",
    content:
      "export function exportCsv(rows: string[][]): string {\n  return rows.map((row) => row.join(',')).join('\\n');\n}\n",
  },
  {
    op: "write",
    path: "tests/export.test.ts",
    content: "import { test } from 'bun:test';\ntest('header', () => {});\n",
  },
  {
    op: "upsert",
    input: {
      type: "scenario",
      id: "SCEN-export-header",
      properties: {
        title: "An export starts with the header row",
        status: "active",
      },
      document: {
        body: "Given a table of two rows, when it is exported, then the first line lists the column names.\n",
      },
    },
  },
  grounded(
    "REQ-export-header",
    "Exports must include a header row.",
    {
      subjectKey: "export.file",
      propertyKey: "header_row_present",
      operator: "eq",
      value: true,
    },
    [{ type: "specified_by", to: "SCEN-export-header" }],
  ),
  {
    op: "upsert",
    input: {
      type: "test",
      id: "TEST-export-header",
      properties: {
        title: "Export header test",
        status: "passing",
        source: "tests/export.test.ts",
      },
      document: {
        body: "Exports a two-row table and asserts that the first line is the header.\n",
      },
      relationships: [
        {
          type: "validates",
          from: "TEST-export-header",
          to: "SCEN-export-header",
        },
      ],
    },
  },
  {
    op: "upsert",
    input: {
      type: "symbol",
      id: "SYM-export-csv",
      properties: {
        title: "exportCsv",
        status: "active",
        sourceFile: "src/export.ts",
      },
      relationships: [
        { type: "implements", from: "SYM-export-csv", to: "REQ-export-header" },
        {
          type: "covered_by",
          from: "SYM-export-csv",
          to: "TEST-export-header",
        },
      ],
    },
  },
];

const BASELINE: readonly Step[] = [
  ...CHAIN,
  RATE_LIMIT,
  { op: "kibi", args: ["sync"] },
  { op: "commit", paths: ["."] },
  { op: "kibi", args: ["sync"] },
];

const NEW_PROSE: readonly Step[] = [
  prose(
    "REQ-audit-log",
    "Every request is logged",
    "The service must log every request.",
  ),
];

const NEW_GROUNDED: readonly Step[] = [
  grounded("REQ-session-timeout", "Sessions must time out within 30 minutes.", {
    subjectKey: "user.session",
    propertyKey: "timeout_minutes",
    operator: "lte",
    value: 30,
  }),
];

/** Recipes for a CLI that writes through the `kibi upsert` and `kibi model` routes. */
export const ROUTE_RECIPES: Readonly<Record<string, Recipe>> = {
  "committed-clean": {
    description:
      "A requirement chain (scenario, test, symbol) and a grounded requirement, synced and committed.",
    steps: BASELINE,
  },
  "untracked-authored": {
    description:
      "Requirements the CLI wrote and nobody committed or synced: every Kibi file is untracked.",
    steps: [...CHAIN, RATE_LIMIT],
  },
  "staged-new": {
    description:
      "A committed, synced baseline, then new requirements written and staged but not yet synced.",
    steps: [
      ...BASELINE,
      ...NEW_PROSE,
      ...NEW_GROUNDED,
      { op: "stage", paths: [".kb"] },
    ],
  },
  "untracked-new": {
    description:
      "A committed, synced baseline, then new requirements the CLI wrote that stay untracked.",
    steps: [...BASELINE, ...NEW_PROSE, ...NEW_GROUNDED],
  },
  "edited-after-commit": {
    description:
      "A committed, synced baseline, then a requirement the CLI retitled after the commit.",
    steps: [
      ...BASELINE,
      {
        op: "upsert",
        input: {
          type: "req",
          id: "REQ-export-header",
          properties: {
            title: "Exports start with a header row",
            status: "open",
            priority: "should",
          },
        },
      },
    ],
  },
  "merged-from-branch": {
    description:
      "A synced baseline on main, then a second branch's new requirements merged into main without a sync.",
    steps: [
      ...BASELINE,
      { op: "branch", name: "feature" },
      ...NEW_PROSE,
      ...NEW_GROUNDED,
      { op: "commit", paths: ["."] },
      { op: "checkout", name: "main" },
      { op: "merge", name: "feature" },
    ],
  },
  "fresh-clone": {
    description:
      "Everything committed, as a fresh clone has it: no branch store, no sync cache, no receipts.",
    steps: [
      ...BASELINE,
      ...NEW_PROSE,
      ...NEW_GROUNDED,
      { op: "commit", paths: ["."] },
      { op: "remove", paths: [".kb/branches", ".kb/recovery"] },
    ],
  },
  "two-branches": {
    description:
      "A baseline on main and a second branch with its own requirement; both branch stores were synced.",
    steps: [
      ...BASELINE,
      { op: "branch", name: "feature" },
      ...NEW_GROUNDED,
      { op: "kibi", args: ["sync"] },
      { op: "commit", paths: ["."] },
      { op: "kibi", args: ["sync"] },
    ],
  },
};

const legacyRequirement = (id: string, text: string): Step => ({
  op: "write",
  path: `documentation/requirements/${id}.md`,
  content: `---\nid: ${id}\ntitle: ${text}\nstatus: open\ntype: req\n---\n${text}\n`,
});

/** Recipes for the first releases, which kept entities under `documentation/`. */
export const LEGACY_RECIPES: Readonly<Record<string, Recipe>> = {
  "legacy-committed": {
    description:
      "Entities in the legacy documentation/ lanes with .kb/config.json, synced and committed.",
    steps: [
      legacyRequirement("REQ-001", "Exports include a header row."),
      { op: "commit", paths: ["."] },
      { op: "kibi", args: ["sync"] },
    ],
  },
  "legacy-staged-new": {
    description:
      "A committed, synced legacy baseline and a new legacy requirement that is staged only.",
    steps: [
      legacyRequirement("REQ-001", "Exports include a header row."),
      { op: "commit", paths: ["."] },
      { op: "kibi", args: ["sync"] },
      legacyRequirement("REQ-002", "The service logs every request."),
      { op: "stage", paths: ["documentation"] },
    ],
  },
  "legacy-untracked": {
    description:
      "Entities in the legacy documentation/ lanes that were never committed.",
    steps: [legacyRequirement("REQ-001", "Exports include a header row.")],
  },
};

/** Where a published CLI is installed and how it is run. */
export type CliInstall = Readonly<{
  /** Executable that runs the CLI. */
  bin: string;
  /** Arguments that come before the command. */
  args: readonly string[];
}>;

export type Deps = Readonly<{
  /** Install `<package>@<version>` and say how to run it. */
  install(packageName: string, version: string, directory: string): CliInstall;
}>;

/** Version of the legacy releases: they write documentation/ lanes by hand. */
export const recipesFor = (
  version: string,
): Readonly<Record<string, Recipe>> =>
  version.startsWith("0.") ? LEGACY_RECIPES : ROUTE_RECIPES;

/**
 * Install a published CLI as it resolved on its release day: ranges in its
 * dependencies would otherwise pick up packages published later, which the
 * release was never tested with.
 */
export const npmInstall: Deps["install"] = (
  packageName,
  version,
  directory,
) => {
  const npm = (args: readonly string[]): string => {
    const result = spawnSync("npm", args, { cwd: directory, encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(`npm ${args.join(" ")}: ${result.stderr}`);
    }
    return result.stdout;
  };
  const times = JSON.parse(
    npm(["view", packageName, "time", "--json"]),
  ) as Record<string, string>;
  const published = times[version];
  if (published === undefined) {
    throw new Error(`${packageName}@${version} is not published`);
  }
  writeFileSync(path.join(directory, "package.json"), '{"private":true}\n');
  npm([
    "install",
    `${packageName}@${version}`,
    "--before",
    published,
    "--no-audit",
    "--no-fund",
  ]);
  return {
    bin: path.join(directory, "node_modules", ".bin", "kibi"),
    args: [],
  };
};

function cliEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("KIBI_")) Reflect.deleteProperty(env, key);
  }
  return {
    ...env,
    HOME: home,
    KIBI_TELEMETRY_INTERNAL: "1",
    KIBI_UPDATE_CHECK: "0",
    NO_COLOR: "1",
  };
}

type Run = Readonly<{ status: number | null; stdout: string; stderr: string }>;

class Authoring {
  readonly commits: CorpusCommit[] = [];

  constructor(
    readonly root: string,
    private readonly cli: CliInstall,
    private readonly env: NodeJS.ProcessEnv,
  ) {}

  kibi(args: readonly string[], input?: Json): Run {
    const result = spawnSync(
      this.cli.bin,
      [
        ...this.cli.args,
        ...args,
        ...(input === undefined ? [] : ["--input", "-"]),
      ],
      {
        cwd: this.root,
        encoding: "utf8",
        env: this.env,
        input: input === undefined ? "" : `${JSON.stringify(input)}\n`,
        timeout: 180_000,
      },
    );
    if (result.error) throw result.error;
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }

  /** A route call that must succeed; returns its parsed result. */
  route(command: string, input: Json): Json {
    const run = this.kibi([command], input);
    let parsed: Json;
    try {
      parsed = JSON.parse(run.stdout) as Json;
    } catch {
      throw new Error(
        `kibi ${command} printed no JSON (status ${run.status}): ${run.stderr}`,
      );
    }
    if (parsed.status !== "success") {
      throw new Error(`kibi ${command} refused: ${run.stdout}`);
    }
    return parsed;
  }

  branch(): string {
    return git(this.root, ["symbolic-ref", "--short", "HEAD"]).trim();
  }

  apply(step: Step): void {
    switch (step.op) {
      case "write": {
        const target = path.join(this.root, step.path);
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, step.content);
        return;
      }
      case "kibi": {
        const run = this.kibi(step.args);
        if (run.status !== 0) {
          throw new Error(`kibi ${step.args.join(" ")} failed: ${run.stderr}`);
        }
        return;
      }
      case "upsert":
        this.route("upsert", step.input);
        return;
      case "model": {
        const plan = (this.route("model", step.input).data as Json)
          .applyPlan as Json[];
        for (const entry of plan) {
          const linked =
            entry.type === "req"
              ? {
                  ...entry,
                  document: { body: step.context },
                  relationships: [
                    ...((entry.relationships as Json[] | undefined) ?? []),
                    ...step.links.map((link) => ({ ...link, from: entry.id })),
                  ],
                }
              : entry;
          this.route("upsert", linked);
        }
        return;
      }
      case "branch":
        git(this.root, ["checkout", "-q", "-b", step.name]);
        return;
      case "checkout":
        git(this.root, ["checkout", "-q", step.name]);
        return;
      case "merge":
        git(this.root, ["merge", "-q", "--no-edit", step.name]);
        this.commits.push({
          branch: this.branch(),
          files: [],
          merge: step.name,
        });
        return;
      case "remove":
        for (const removed of step.paths) {
          rmSync(path.join(this.root, removed), {
            recursive: true,
            force: true,
          });
        }
        return;
      case "stage":
        git(this.root, ["add", "--", ...step.paths]);
        return;
      case "commit": {
        git(this.root, ["add", "-A", "--", ...step.paths]);
        const files = git(this.root, ["diff", "--cached", "--name-only"])
          .split("\n")
          .filter((line) => line !== "");
        const branch = this.branch();
        git(this.root, ["commit", "-q", "-m", "corpus"]);
        const contents: Record<string, string> = {};
        for (const file of files) {
          contents[file] = readFileSync(path.join(this.root, file), "utf8");
        }
        this.commits.push({ branch, files, contents });
        return;
      }
    }
  }

  /** The Git state the recipe left, with commit contents kept only where they moved on. */
  gitState(): CorpusGit {
    const staged = git(this.root, ["diff", "--cached", "--name-only"])
      .split("\n")
      .filter((line) => line !== "");
    const commits = this.commits.map((commit) => {
      const moved: Record<string, string> = {};
      for (const [file, content] of Object.entries(commit.contents ?? {})) {
        const absolute = path.join(this.root, file);
        const current = existsSync(absolute)
          ? readFileSync(absolute, "utf8")
          : undefined;
        if (current !== content) moved[file] = content;
      }
      return {
        branch: commit.branch,
        files: commit.files,
        ...(commit.merge === undefined ? {} : { merge: commit.merge }),
        ...(Object.keys(moved).length > 0 ? { contents: moved } : {}),
      };
    });
    return { commits, branch: this.branch(), staged };
  }

  /** `rule entityId` of every blocking finding of `kibi check` on this CLI. */
  blocking(): string[] {
    const run = this.kibi(["check", "--format", "json"]);
    try {
      const result = JSON.parse(run.stdout) as {
        structuredContent?: {
          violations?: { rule: string; entityId: string }[];
        };
      };
      return (result.structuredContent?.violations ?? []).map(
        (violation) => `${violation.rule} ${violation.entityId}`,
      );
    } catch {
      return [];
    }
  }
}

/** Run one recipe in a fresh repository and capture what it left. */
export function runRecipe(
  cli: CliInstall,
  recipe: Recipe,
  scratch: string,
): {
  description: string;
  tree: Record<string, string>;
  git: CorpusGit;
  ownBlocking: string[];
} {
  const root = path.join(scratch, "work");
  mkdirSync(root);
  const home = path.join(scratch, "home");
  mkdirSync(home);
  git(root, ["init", "-q", "-b", "main"]);
  const authoring = new Authoring(root, cli, cliEnv(home));
  authoring.apply({ op: "kibi", args: ["init"] });
  for (const step of recipe.steps) authoring.apply(step);
  const ownBlocking = authoring.blocking();
  authoring.kibi(["engine", "stop"]);
  return {
    description: recipe.description,
    tree: captureTree(root),
    git: authoring.gitState(),
    ownBlocking,
  };
}

export type BuildOptions = Readonly<{
  version: string;
  packageName: string;
  out: string;
  deps: Deps;
}>;

/** Build the corpus file of one CLI version; returns its path. */
export function buildCorpusFile(options: BuildOptions): string {
  const scratch = mkdtempSync(path.join(os.tmpdir(), "kibi-corpus-"));
  try {
    const installDir = path.join(scratch, "cli");
    mkdirSync(installDir);
    const cli = options.deps.install(
      options.packageName,
      options.version,
      installDir,
    );
    const printed = spawnSync(cli.bin, [...cli.args, "--version"], {
      encoding: "utf8",
      env: cliEnv(scratch),
    });
    const full: Parameters<typeof composeCorpusFile>[1] = Object.fromEntries(
      Object.entries(recipesFor(options.version)).map(([name, recipe]) => {
        const dir = path.join(scratch, name);
        mkdirSync(dir);
        return [name, runRecipe(cli, recipe, dir)];
      }),
    );
    const content = composeCorpusFile(
      {
        cli: `${options.packageName}@${options.version}`,
        version: printed.stdout.trim(),
      },
      full,
    );
    mkdirSync(options.out, { recursive: true });
    const target = path.join(options.out, `${options.version}.json`);
    writeFileSync(target, serializeCorpusFile(content));
    return target;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The npm package that published a version: `kibi-cli` through 2.47.1. */
export function packageFor(version: string): string {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return major < 2 || (major === 2 && minor <= 47)
    ? "kibi-cli"
    : "@getkibi/cli";
}

export function runBuildCorpusCli(
  argv: readonly string[],
  deps: Deps = { install: npmInstall },
): string[] {
  const versions: string[] = [];
  let out = DEFAULT_OUT;
  let packageName: string | undefined;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index] as string;
    if (argument === "--out") out = argv[++index] ?? out;
    else if (argument === "--package") packageName = argv[++index];
    else versions.push(argument);
  }
  if (versions.length === 0) {
    throw new Error(
      "usage: bun scripts/build-kb-corpus.ts <version>... [--out <dir>] [--package <name>]",
    );
  }
  return versions.map((version) =>
    buildCorpusFile({
      version,
      packageName: packageName ?? packageFor(version),
      out,
      deps,
    }),
  );
}

/** Run the generator when this module is the entry point. */
export function runBuildCorpusIfMain(
  isMain: boolean = import.meta.main,
  argv: readonly string[] = process.argv.slice(2),
  deps: Deps & { log?: (line: string) => void } = {
    install: npmInstall,
    log: console.log,
  },
): string[] {
  if (!isMain) return [];
  const written = runBuildCorpusCli(argv, deps);
  for (const file of written) (deps.log ?? console.log)(`wrote ${file}`);
  return written;
}

runBuildCorpusIfMain();
