import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "../helpers/isolated-env.js";

/**
 * A fresh consumer workspace driven only through the built `kibi` binary:
 * `git init`, `kibi init`, authored `.kb` documents, `kibi sync`, then public
 * JSON routes.
 */

/**
 * The CLI the consumer tests spawn: this checkout's build, or the one
 * `KIBI_CONSUMER_CLI` names (to run a suite against another build).
 */
export const KIBI_CLI =
  process.env.KIBI_CONSUMER_CLI !== undefined &&
  process.env.KIBI_CONSUMER_CLI !== ""
    ? path.resolve(process.env.KIBI_CONSUMER_CLI)
    : path.resolve(import.meta.dir, "../../bin/kibi");

export type Json = Record<string, unknown>;

/** Exit status and both output streams of one CLI run. */
export type CliRun = Readonly<{
  status: number | null;
  stdout: string;
  stderr: string;
}>;

/** What runs the CLI in a workspace: the built source unless `cli` is given. */
export type ConsumerWorkspaceOptions = Readonly<{
  /** An installed `kibi` binary to run instead of the built source. */
  cli?: string;
  /** Variables every CLI run gets (a `PATH` without the source `kibi`, say). */
  env?: NodeJS.ProcessEnv;
}>;

export type ConsumerWorkspace = Readonly<{
  root: string;
  write(relativePath: string, content: string): void;
  read(relativePath: string): string;
  /** `git add .kb`: put authored documents inside the source boundary. */
  stage(): void;
  sync(): void;
  /**
   * The JSON a CLI route printed. `env` adds variables for this run only
   * (the sandbox still drops host Kibi identity variables).
   */
  json(args: readonly string[], input?: Json, env?: NodeJS.ProcessEnv): Json;
  /** Raw stdout of a `kibi` command that prints text. */
  text(args: readonly string[]): string;
  /** Run the CLI without throwing on a non-zero exit. */
  kibi(
    args: readonly string[],
    options?: Readonly<{ input?: Json; env?: NodeJS.ProcessEnv }>,
  ): CliRun;
  /** Run git with a fixed identity and without the hooks `kibi init` installs. */
  git(...args: string[]): string;
  /**
   * A copy of the whole layout (the repository, and for a member layout its
   * monorepo parent) under a fresh directory named like the original, with
   * the same environment: what a replay writes never reaches this one.
   */
  copy(): ConsumerWorkspace;
  cleanup(): void;
}>;

/** How a workspace is laid out and run. */
export type WorkspaceOptions = Readonly<{
  /**
   * Environment overrides for every CLI and Git run of the workspace (for
   * example `localeEnv("unset")`); a per-call `env` is applied on top.
   */
  env?: NodeJS.ProcessEnv;
  /**
   * `root` (default): Kibi is run from the repository root. `member`: the
   * repository is an npm-workspaces monorepo, Kibi is installed in the member
   * folder `packages/app` (not at the root), and every `kibi` command is run
   * from that folder. The knowledge base is still the repository's: `kibi
   * init` anchors `.kb` at the Git worktree root wherever it is run, so
   * `root` is the repository root and member-relative commands find it.
   */
  layout?: "root" | "member";
}>;

function run(
  root: string,
  command: string,
  args: readonly string[],
  input?: string,
  env?: NodeJS.ProcessEnv,
) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 120_000,
    ...(env === undefined ? {} : { env }),
  });
}

/**
 * `base` with `extra` on top; undefined when neither is given. A variable set
 * to `undefined` stays in the result, so it overrides the host value in the
 * sandbox spread and the child runs without it.
 */
function mergeEnv(
  base: NodeJS.ProcessEnv | undefined,
  extra: NodeJS.ProcessEnv | undefined,
): NodeJS.ProcessEnv | undefined {
  if (base === undefined) return extra;
  return extra === undefined ? base : { ...base, ...extra };
}

const GIT_CONFIG = [
  "-c",
  "user.email=consumer@example.com",
  "-c",
  "user.name=Kibi Consumer",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "advice.detachedHead=false",
] as const;

/**
 * Turn Git's automatic maintenance off in a fixture repository. It detaches
 * and keeps writing under `.git/objects`, so a copy of the repository can lose
 * a file halfway. The repository's own configuration holds for every git
 * process in it, those Kibi runs included.
 */
function withoutGitMaintenance(root: string, env?: NodeJS.ProcessEnv): void {
  run(root, "git", ["config", "maintenance.auto", "false"], undefined, env);
  run(root, "git", ["config", "gc.auto", "0"], undefined, env);
}

export function createConsumerWorkspace(
  prefix: string,
  options: WorkspaceOptions = {},
): ConsumerWorkspace {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), prefix)));
  run(root, "git", ["init", "-q", "-b", "main"], undefined, options.env);
  withoutGitMaintenance(root, options.env);
  let cwd = root;
  if (options.layout === "member") {
    cwd = path.join(root, "packages", "app");
    mkdirSync(path.join(cwd, "node_modules", ".bin"), { recursive: true });
    writeFileSync(
      path.join(root, "package.json"),
      `${JSON.stringify({ name: "monorepo", private: true, workspaces: ["packages/*"] }, null, 2)}\n`,
    );
    writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
    writeFileSync(
      path.join(cwd, "package.json"),
      `${JSON.stringify({ name: "app", private: true, devDependencies: { "@getkibi/cli": "*" } }, null, 2)}\n`,
    );
    // Kibi is installed in the member, not in the repository root.
    symlinkSync(KIBI_CLI, path.join(cwd, "node_modules", ".bin", "kibi"));
  }
  run(cwd, "node", [KIBI_CLI, "init"], undefined, options.env);
  return consumerWorkspaceAt(root, { ...options, cwd });
}

/**
 * The workspace API over a directory that already holds a repository, such as
 * one restored from the upgrade corpus: nothing is initialised, and cleanup
 * removes the directory. `cwd` is the directory the `kibi` commands are run
 * from when it is not the root (a member folder of a monorepo).
 */
export function consumerWorkspaceAt(
  root: string,
  options: WorkspaceOptions &
    ConsumerWorkspaceOptions &
    Readonly<{ cwd?: string }> = {},
): ConsumerWorkspace {
  const cwd = options.cwd ?? root;
  const baseEnv = options.env;
  // A restored repository was not created here: configure it too.
  if (existsSync(path.join(root, ".git"))) withoutGitMaintenance(root, baseEnv);
  // The CLI under test: the built source, or an installed `kibi` binary.
  const [cliCommand, ...cliPrefix] =
    options.cli === undefined ? ["node", KIBI_CLI] : [options.cli];
  // `kibi sync` reads the Git-tracked source boundary.
  const stage = () => {
    run(root, "git", ["add", ".kb"], undefined, baseEnv);
  };
  const kibi: ConsumerWorkspace["kibi"] = (args, callOptions = {}) => {
    const env = mergeEnv(baseEnv, callOptions.env);
    const result = spawnSync(
      cliCommand as string,
      [...cliPrefix, ...args, ...(callOptions.input ? ["--input", "-"] : [])],
      {
        cwd,
        encoding: "utf8",
        input: callOptions.input
          ? `${JSON.stringify(callOptions.input)}\n`
          : "",
        timeout: 120_000,
        ...(env === undefined ? {} : { env }),
      },
    );
    if (result.error) throw result.error;
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  };
  const self: ConsumerWorkspace = {
    root,
    write(relativePath, content) {
      const target = path.join(root, relativePath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    read(relativePath) {
      return readFileSync(path.join(root, relativePath), "utf8");
    },
    stage,
    sync() {
      stage();
      run(
        cwd,
        cliCommand as string,
        [...cliPrefix, "sync"],
        undefined,
        baseEnv,
      );
    },
    text(args) {
      return run(
        cwd,
        cliCommand as string,
        [...cliPrefix, ...args],
        undefined,
        baseEnv,
      );
    },
    json(args, input, env) {
      // check exits non-zero when it reports violations; the JSON is still
      // the result.
      try {
        const stdout = run(
          cwd,
          cliCommand as string,
          [...cliPrefix, ...args, ...(input ? ["--input", "-"] : [])],
          input ? `${JSON.stringify(input)}\n` : undefined,
          mergeEnv(baseEnv, env),
        );
        return JSON.parse(stdout) as Json;
      } catch (error) {
        const stdout = (error as { stdout?: unknown }).stdout;
        if (typeof stdout === "string" && stdout.trim().startsWith("{")) {
          return JSON.parse(stdout) as Json;
        }
        throw error;
      }
    },
    kibi,
    git(...args) {
      return run(
        root,
        "git",
        [...GIT_CONFIG, ...args],
        undefined,
        baseEnv,
      ).trim();
    },
    copy() {
      // The copy keeps the original's directory name (random suffix aside),
      // so a replay runs under the same awkward spelling of the path.
      const named = path.basename(root).slice(0, -6);
      const copied = realpathSync(mkdtempSync(path.join(os.tmpdir(), named)));
      cpSync(root, copied, { recursive: true, verbatimSymlinks: true });
      return consumerWorkspaceAt(copied, {
        ...options,
        cwd: path.join(copied, path.relative(root, cwd)),
      });
    },
    cleanup() {
      // Stop this checkout's engine (a no-op when none runs) before its
      // workspace disappears.
      try {
        kibi(["engine", "stop"]);
      } catch {
        // Cleanup is best effort; the temp tree is removed regardless.
      }
      rmSync(root, { recursive: true, force: true });
    },
  };
  return self;
}

/** `kibi check --format json` violations for the given rules. */
export function checkViolations(
  workspace: ConsumerWorkspace,
  rules: string,
): Array<{ rule: string; entityId: string; description: string }> {
  const result = workspace.json([
    "check",
    "--format",
    "json",
    "--rules",
    rules,
  ]);
  const structured = result.structuredContent as Json;
  return structured.violations as Array<{
    rule: string;
    entityId: string;
    description: string;
  }>;
}

/**
 * Advisory rule findings for the given rule. `kibi check` reports advisory
 * rules as non-blocking qualityDiagnostics (id `rule.<rule>`), never as
 * violations.
 */
export function checkAdvisories(
  workspace: ConsumerWorkspace,
  rule: string,
): Array<{ entityId: string; message: string }> {
  const result = workspace.json(["check", "--format", "json", "--rules", rule]);
  const structured = result.structuredContent as Json;
  return (
    structured.qualityDiagnostics as Array<{
      id: string;
      entityId: string;
      message: string;
    }>
  ).filter((diagnostic) => diagnostic.id === `rule.${rule}`);
}

export type CoverageRow = Json & {
  id: string;
  proofGaps: string[];
  proofStages: Record<string, Json>;
};

/** `kibi coverage --format json` requirement rows by id. */
export function coverageRows(
  workspace: ConsumerWorkspace,
): Map<string, CoverageRow> {
  const result = workspace.json([
    "coverage",
    "--format",
    "json",
    "--include-passing",
  ]);
  const find = (value: unknown): CoverageRow[] | undefined => {
    if (value === null || typeof value !== "object") return undefined;
    const record = value as Json;
    if (Array.isArray(record.rows)) return record.rows as CoverageRow[];
    for (const nested of Object.values(record)) {
      const rows = find(nested);
      if (rows) return rows;
    }
    return undefined;
  };
  return new Map((find(result) ?? []).map((row) => [row.id, row]));
}

/**
 * How a `.kb` document's file name relates to its id. Kibi reads every
 * `.md` under the lane directory, so the stem is the author's choice; the
 * conventional name is the id (`id`).
 */
export type StemStyle = "id" | "lowercase" | "slug" | "nested";

export const STEM_STYLES: readonly StemStyle[] = [
  "id",
  "lowercase",
  "slug",
  "nested",
];

/**
 * Where a document with this id lives under `.kb/<lane>/`: `id` is
 * `<ID>.md`, `lowercase` the lowercased id, `slug` a name that shares
 * nothing with the id, and `nested` the id under a sub-folder.
 */
export function stemPath(
  lane: string,
  id: string,
  style: StemStyle = "id",
): string {
  switch (style) {
    case "id":
      return `.kb/${lane}/${id}.md`;
    case "lowercase":
      return `.kb/${lane}/${id.toLowerCase()}.md`;
    case "slug":
      return `.kb/${lane}/${id.replace(/^[A-Za-z]+-/, "").toLowerCase()}-notes.md`;
    case "nested":
      return `.kb/${lane}/team/${lane}-group/${id}.md`;
  }
}

/** Write one authored `.kb` document under the chosen file-name style. */
export function writeKbDocument(
  workspace: ConsumerWorkspace,
  lane: string,
  id: string,
  content: string,
  style: StemStyle = "id",
): string {
  const relativePath = stemPath(lane, id, style);
  workspace.write(relativePath, content);
  return relativePath;
}

/** How the process locale is set for one CLI run. */
export type LocaleMode = "unset" | "c" | "utf8";

export const LOCALE_MODES: readonly LocaleMode[] = ["unset", "c", "utf8"];

/**
 * Environment overrides that pin the locale: `unset` removes every locale
 * variable, `c` sets LC_ALL=C, `utf8` sets LC_ALL=C.UTF-8. Pass it as the
 * `env` of `json` or `kibi`.
 */
export function localeEnv(mode: LocaleMode): NodeJS.ProcessEnv {
  const cleared: NodeJS.ProcessEnv = {
    LANG: undefined,
    LANGUAGE: undefined,
    LC_ALL: undefined,
    LC_CTYPE: undefined,
    LC_COLLATE: undefined,
    LC_MESSAGES: undefined,
  };
  if (mode === "unset") return cleared;
  return { ...cleared, LC_ALL: mode === "c" ? "C" : "C.UTF-8" };
}

/** Front-matter document for a `.kb` entity. */
export function doc(frontMatter: string, body = ""): string {
  return `---\n${frontMatter.trim()}\n---\n${body}\n`;
}

export const QUOTA_SUBJECT = doc(
  `
id: FACT-QUOTA-SUBJECT
title: Client call quota
type: fact
status: active
fact_kind: subject
subject_key: client.call_quota
`,
  "The number of calls a client may still make in the current quota window of the gateway; it is not the account's billing plan.",
);

export function quotaValueFact(
  id: string,
  title: string,
  operator: string,
  value: number,
  claim?: { key: string; text: string },
): string {
  return doc(`
id: ${id}
title: ${title}
type: fact
status: active
fact_kind: property_value
subject_key: client.call_quota
property_key: remaining
operator: ${operator}
value_type: int
value_int: ${value}
${claim ? `claim_key: ${claim.key}\nclaim_text: ${claim.text}` : ""}
`);
}

type AdvisorProposition = {
  claim_key: string;
  claim_text: string;
  role: string;
  status: string;
  span: { start: number; end: number };
  /** Subject keys an unmodeled claim is about (written only when set). */
  subjects?: readonly string[];
};

/** The semantic advisor's clause ledger and inventory contract for prose. */
export function adviseProse(
  workspace: ConsumerWorkspace,
  prose: string,
): { contract: Json; propositions: AdvisorProposition[] } {
  const receipt = (
    workspace.json(["semantic-advisor"], { text: prose }).data as Json
  ).receipt as Json;
  return {
    contract: receipt.inventory_contract as Json,
    propositions: receipt.propositions as AdvisorProposition[],
  };
}

/** Front matter carrying a requirement's proposition ledger. */
export function semanticFrontMatter(
  prose: string,
  contract: Json,
  entries: readonly AdvisorProposition[],
): string {
  const inventory = entries
    .map(
      (p) => `  - claim_key: ${p.claim_key}
    claim_text: ${p.claim_text}
    role: ${p.role}
    status: ${p.status}
    span: {start: ${p.span.start}, end: ${p.span.end}}${p.subjects === undefined ? "" : `\n    subjects: [${p.subjects.join(", ")}]`}`,
    )
    .join("\n");
  return `semantic_text: ${prose}
semantic_inventory_version: ${contract.version}
semantic_source_field: ${contract.source_field}
semantic_source_hash: ${contract.source_hash}
semantic_inventory:
${inventory}
logic_claims: [${entries.map((p) => p.claim_key).join(", ")}]`;
}

/**
 * Author a current requirement whose single clause is grounded by one
 * client.call_quota.remaining property fact, as a consumer would after
 * running the semantic advisor.
 */
export function authorQuotaRequirement(
  workspace: ConsumerWorkspace,
  spec: Readonly<{
    id: string;
    title: string;
    prose: string;
    factId: string;
    operator: string;
    value: number;
  }>,
): void {
  const { contract, propositions } = adviseProse(workspace, spec.prose);
  if (propositions.length !== 1) {
    throw new Error(
      `expected one proposition for ${spec.id}, got ${propositions.length}`,
    );
  }
  const [claim] = propositions as [AdvisorProposition];
  workspace.write(
    `.kb/facts/${spec.factId}.md`,
    quotaValueFact(spec.factId, spec.title, spec.operator, spec.value, {
      key: claim.claim_key,
      text: claim.claim_text,
    }),
  );
  workspace.write(
    `.kb/requirements/${spec.id}.md`,
    doc(
      `
id: ${spec.id}
title: ${spec.title}
type: req
status: open
priority: must
${semanticFrontMatter(spec.prose, contract, [{ ...claim, status: "modeled" }])}
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: ${spec.factId}
`,
      spec.prose,
    ),
  );
}
