import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  excludeInstall,
  installInto,
  matrixCellFromEnv,
  pathWithoutKibi,
} from "../helpers/install-matrix.js";
import { isolatedCliSandboxEnv } from "../helpers/isolated-env.js";
import {
  type CorpusFileContent,
  git,
  parseCorpusFile,
  restoreScenario,
} from "../helpers/upgrade-corpus.js";
import {
  type CliRun,
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  consumerWorkspaceAt,
} from "./workspace.js";

/**
 * Upgrade corpus: knowledge bases that released Kibi CLIs wrote (see
 * `packages/cli/tests/fixtures/upgrade-corpus` and the README's Development
 * section for how they are built), each run through the commands an operator
 * runs after installing the current CLI: `kibi migrate --yes`, `kibi sync`,
 * `kibi check` and `kibi doctor`.
 *
 * For every fixture:
 *
 * - `kibi migrate --yes` succeeds, or refuses with the exact command that
 *   unblocks it, and that command works;
 * - `kibi sync` succeeds afterwards, and no command prints a stack trace;
 * - the blocking `kibi check` findings are the ones the CLI that wrote the
 *   fixture already reported, plus the documented upgrade findings listed in
 *   `expected-upgrade-findings.json`, no more and no fewer;
 * - `kibi doctor` passes its storage, schema and branch-store checks (checks
 *   that depend on the machine, such as hooks and update notices, are not
 *   judged);
 * - a second `kibi migrate --yes` changes nothing;
 * - `kibi hooks install` installs the Git hooks, a real `git commit` of the
 *   upgraded knowledge base runs through the installed pre-commit hook and is
 *   accepted, or refused with the findings listed under `<file>/<scenario>:commit`
 *   in `expected-upgrade-findings.json`, and the whole of `kibi doctor` passes
 *   afterwards;
 * - requirements the old CLI would write after the upgrade (copies of the
 *   fixture's own requirement files under new ids, staged) never leave
 *   `kibi sync` in a state `kibi migrate` cannot fix, and migrate leaves the
 *   content sync already accepted byte for byte.
 */

const CORPUS = path.resolve(import.meta.dir, "../fixtures/upgrade-corpus");

/**
 * `<file>/<scenario>` -> findings `kibi check` reports only after the upgrade;
 * `<file>/<scenario>:commit` -> findings that refuse the commit of the upgraded
 * knowledge base.
 */
type Expected = Record<string, Array<{ finding: string; reason: string }>>;

const expected = JSON.parse(
  readFileSync(path.join(CORPUS, "expected-upgrade-findings.json"), "utf8"),
) as Expected;

const corpusFiles = readdirSync(CORPUS)
  .filter((name) => /^\d+\.\d+\.\d+\.json$/.test(name))
  .sort();

/** Doctor checks about the upgrade; the rest describe the machine. */
const UPGRADE_CHECKS = [
  ".kb/ directory",
  ".kb/ manifest",
  "Canonical storage",
  "Branch store",
  "Fresh-clone setup",
];

/** Doctor checks about the machine or the network, not about the install. */
const MACHINE_CHECKS = ["Kibi updates", "OpenCode plugin", "Engine daemon"];

const STACK_TRACE = /\n\s+at .+\(.+:\d+:\d+\)|Unhandled|Uncaught|TypeError:/;

const cell = matrixCellFromEnv();

/** `PATH` for a case: the installed CLI only, or the built source's `kibi`. */
const casePath = cell
  ? pathWithoutKibi()
  : `${path.dirname(KIBI_CLI)}${path.delimiter}${process.env.PATH ?? ""}`;

let workspaces: ConsumerWorkspace[] = [];

afterEach(() => {
  for (const workspace of workspaces) workspace.cleanup();
  workspaces = [];
});

function open(content: CorpusFileContent, scenario: string): ConsumerWorkspace {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-upgrade-corpus-")),
  );
  const installed = cell ? installInto(cell, root) : undefined;
  if (installed) {
    expect(
      installed.problems,
      `install warnings of ${cell?.manager} (${cell?.layout})`,
    ).toEqual([]);
  }
  restoreScenario(content, scenario, root);
  if (installed) {
    // The install's own files stay out of the case's status; its manifests
    // join the history without disturbing what the scenario left staged.
    excludeInstall(root);
    git(root, ["add", "-f", "--", ...installed.tracked]);
    git(root, [
      "commit",
      "-q",
      "-o",
      "-m",
      "install kibi",
      "--",
      ...installed.tracked,
    ]);
  }
  const workspace = consumerWorkspaceAt(root, {
    ...(installed ? { cli: installed.kibi } : {}),
    env: { PATH: casePath },
  });
  workspaces.push(workspace);
  return workspace;
}

/** Fail with the whole output of a command that must succeed. */
function succeeds(label: string, run: CliRun): CliRun {
  expect(run.status, `${label}\n${run.stdout}\n${run.stderr}`).toBe(0);
  expect(`${run.stdout}\n${run.stderr}`, label).not.toMatch(STACK_TRACE);
  return run;
}

/**
 * `kibi migrate --yes`. A fixture on the legacy branch-storage layout is
 * refused with the command that moves its store; that is a documented
 * operator step, so it is followed (preview, then apply with its approval
 * hash) and migrate runs again.
 */
function migrate(ws: ConsumerWorkspace): CliRun {
  const first = ws.kibi(["migrate", "--yes"]);
  if (first.status === 0) return succeeds("kibi migrate --yes", first);
  const named = /kibi branch migrate --from (\S+) --to (\S+) --apply/.exec(
    `${first.stdout}\n${first.stderr}`,
  );
  expect(
    named,
    `unexplained refusal\n${first.stdout}\n${first.stderr}`,
  ).not.toBe(null);
  const [, from, to] = named as RegExpExecArray;
  const preview = succeeds(
    "kibi branch migrate preview",
    ws.kibi(["branch", "migrate", "--from", from, "--to", to]),
  );
  const hash = /Approval hash: ([0-9a-f]{64})/.exec(preview.stdout)?.[1];
  expect(hash, preview.stdout).toBeDefined();
  succeeds(
    "kibi branch migrate --apply",
    ws.kibi([
      "branch",
      "migrate",
      "--from",
      from,
      "--to",
      to,
      "--apply",
      "--approval-hash",
      hash as string,
    ]),
  );
  return succeeds(
    "kibi migrate --yes (after the branch store moved)",
    ws.kibi(["migrate", "--yes"]),
  );
}

function stagedBlocking(ws: ConsumerWorkspace): string[] {
  const run = ws.kibi(["check", "--staged", "--format", "json"]);
  expect(`${run.stdout}\n${run.stderr}`, "kibi check --staged").not.toMatch(
    STACK_TRACE,
  );
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as Json;
  const violations = (
    (structured.violations as Array<{ rule: string; entityId: string }>) ?? []
  ).map((violation) => `${violation.rule} ${violation.entityId}`);
  const diagnostics = (
    (structured.qualityDiagnostics as Array<{
      id: string;
      entityId?: string;
      blocking?: boolean;
    }>) ?? []
  )
    .filter((entry) => entry.blocking === true)
    .map((entry) =>
      entry.entityId ? `${entry.id} ${entry.entityId}` : entry.id,
    );
  return [...violations, ...diagnostics];
}

function blocking(ws: ConsumerWorkspace): string[] {
  const run = ws.kibi(["check", "--format", "json"]);
  expect(`${run.stdout}\n${run.stderr}`, "kibi check").not.toMatch(STACK_TRACE);
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as Json;
  return (
    structured.violations as Array<{ rule: string; entityId: string }>
  ).map((violation) => `${violation.rule} ${violation.entityId}`);
}

/** `git commit` with the hooks the CLI installed and no override of them. */
function commitThroughHook(ws: ConsumerWorkspace): CliRun {
  const add = spawnSync("git", ["add", "-A"], {
    cwd: ws.root,
    encoding: "utf8",
  });
  expect(add.status, add.stderr).toBe(0);
  const commit = spawnSync(
    "git",
    [
      "-c",
      "user.name=Corpus",
      "-c",
      "user.email=corpus@example.com",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "upgrade the knowledge base",
    ],
    {
      cwd: ws.root,
      encoding: "utf8",
      env: isolatedCliSandboxEnv({ PATH: casePath }),
      timeout: 240_000,
    },
  );
  return {
    status: commit.status,
    stdout: commit.stdout,
    stderr: commit.stderr,
  };
}

/** Requirement files as they are on disk now, tracked or not. */
function requirementFiles(ws: ConsumerWorkspace): string[] {
  const directory = path.join(ws.root, ".kb", "requirements");
  try {
    return readdirSync(directory)
      .filter((name) => name.endsWith(".md"))
      .map((name) => `.kb/requirements/${name}`);
  } catch {
    return [];
  }
}

/**
 * The same requirement an old CLI would write later: the fixture's own file
 * under a new id, so the bytes are the old CLI's. Only requirements that
 * state no grounded claim are copied.
 */
function arrive(ws: ConsumerWorkspace): string[] {
  const arrived: string[] = [];
  for (const file of requirementFiles(ws)) {
    const source = ws.read(file);
    // A grounded requirement's links live in the relationship files, which a
    // copy would not carry.
    if (/status: modeled/.test(source)) continue;
    const id = /^id: (.+)$/m.exec(source)?.[1]?.trim();
    if (id === undefined) continue;
    const copy = `.kb/requirements/${id}-arrived.md`;
    writeFileSync(
      path.join(ws.root, copy),
      source.replace(/^id: .+$/m, `id: ${id}-arrived`),
    );
    arrived.push(copy);
  }
  ws.git("add", ".kb/requirements");
  return arrived;
}

for (const fileName of corpusFiles) {
  const content = parseCorpusFile(
    readFileSync(path.join(CORPUS, fileName), "utf8"),
  );
  describe(`knowledge bases written by ${content.cli}`, () => {
    for (const [name, scenario] of Object.entries(content.scenarios)) {
      test(`${name}: ${scenario.description}`, () => {
        const ws = open(content, name);
        const key = `${fileName.replace(/\.json$/, "")}/${name}`;

        succeeds("kibi migrate --yes", migrate(ws));
        succeeds("kibi sync", ws.kibi(["sync"]));

        // Findings the upgrade introduced: not what the writing CLI reported.
        const found = blocking(ws);
        const introduced = found.filter(
          (finding) => !scenario.ownBlocking.includes(finding),
        );
        expect(
          introduced.sort(),
          `upgrade findings of ${key}; list the expected ones in expected-upgrade-findings.json`,
        ).toEqual((expected[key] ?? []).map((entry) => entry.finding).sort());

        const doctor = succeeds(
          "kibi doctor",
          ws.kibi(["doctor", "--format", "json"]),
        );
        const checks = (JSON.parse(doctor.stdout) as Json).checks as Array<{
          name: string;
          passed: boolean;
          message: string;
        }>;
        for (const check of checks.filter((entry) =>
          UPGRADE_CHECKS.includes(entry.name),
        )) {
          expect(check.passed, `${check.name}: ${check.message}`).toBe(true);
        }

        // Nothing is left to migrate, and a second run writes nothing.
        const before = ws.git("status", "--porcelain");
        const again = succeeds(
          "kibi migrate --yes again",
          ws.kibi(["migrate", "--yes"]),
        );
        expect(again.stdout).toContain("No migration needed");
        expect(ws.git("status", "--porcelain")).toBe(before);

        // The commit an operator makes next, through the hook `kibi hooks
        // install` writes.
        succeeds("kibi hooks install", ws.kibi(["hooks", "install"]));
        const commit = commitThroughHook(ws);
        const commitOutput = `${commit.stdout}\n${commit.stderr}`;
        expect(commitOutput, "git commit").not.toMatch(STACK_TRACE);
        expect(commitOutput, "the hook finds the CLI").not.toContain(
          "cannot locate the kibi CLI",
        );
        const refusing = (expected[`${key}:commit`] ?? []).map(
          (entry) => entry.finding,
        );
        if (refusing.length === 0) {
          expect(commit.status, `git commit\n${commitOutput}`).toBe(0);
        } else {
          expect(commit.status, `git commit\n${commitOutput}`).not.toBe(0);
          for (const finding of refusing) {
            const [rule, entityId] = finding.split(" ");
            expect(commitOutput, finding).toContain(rule as string);
            expect(commitOutput, finding).toContain(entityId as string);
          }
          expect(
            stagedBlocking(ws).sort(),
            `staged blocking findings of ${key}:commit`,
          ).toEqual([...refusing].sort());
        }

        // Every doctor check passes once the hooks are in; only the checks
        // about the machine and the network are not judged.
        const full = succeeds(
          "kibi doctor",
          ws.kibi(["doctor", "--format", "json"]),
        );
        const failed = (
          (JSON.parse(full.stdout) as Json).checks as Array<{
            name: string;
            passed: boolean;
            message: string;
          }>
        ).filter(
          (check) => !check.passed && !MACHINE_CHECKS.includes(check.name),
        );
        expect(
          failed.map((check) => `${check.name}: ${check.message}`),
          "kibi doctor after the hooks are installed",
        ).toEqual([]);

        // Requirements an old CLI writes after the upgrade.
        const accepted = new Map(
          requirementFiles(ws).map((file) => [file, ws.read(file)]),
        );
        const arrived = arrive(ws);
        const sync = ws.kibi(["sync"]);
        if (sync.status !== 0) {
          // sync may demand what an old CLI never wrote; migrate must then
          // say so and fix it, never leave a dead end.
          expect(sync.stderr, "refusal names the fix").toContain(
            "kibi migrate",
          );
          succeeds(
            "kibi migrate --yes after arrivals",
            ws.kibi(["migrate", "--yes"]),
          );
          succeeds("kibi sync after arrivals", ws.kibi(["sync"]));
        }
        for (const [file, text] of accepted) {
          expect(ws.read(file), `${file} is content sync accepted`).toBe(text);
        }
      }, 240_000);
    }
  });
}
