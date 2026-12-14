import { afterEach, describe, expect, test } from "bun:test";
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
  type CorpusFileContent,
  parseCorpusFile,
  restoreScenario,
} from "../helpers/upgrade-corpus.js";
import {
  type CliRun,
  type ConsumerWorkspace,
  type Json,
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
 * - requirements the old CLI would write after the upgrade (copies of the
 *   fixture's own requirement files under new ids, staged) never leave
 *   `kibi sync` in a state `kibi migrate` cannot fix, and migrate leaves the
 *   content sync already accepted byte for byte.
 */

const CORPUS = path.resolve(import.meta.dir, "../fixtures/upgrade-corpus");

/** `<file>/<scenario>` -> findings `kibi check` reports only after the upgrade. */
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

const STACK_TRACE = /\n\s+at .+\(.+:\d+:\d+\)|Unhandled|Uncaught|TypeError:/;

let workspaces: ConsumerWorkspace[] = [];

afterEach(() => {
  for (const workspace of workspaces) workspace.cleanup();
  workspaces = [];
});

function open(content: CorpusFileContent, scenario: string): ConsumerWorkspace {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-upgrade-corpus-")),
  );
  restoreScenario(content, scenario, root);
  const workspace = consumerWorkspaceAt(root);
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

function blocking(ws: ConsumerWorkspace): string[] {
  const run = ws.kibi(["check", "--format", "json"]);
  expect(`${run.stdout}\n${run.stderr}`, "kibi check").not.toMatch(STACK_TRACE);
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as Json;
  return (
    structured.violations as Array<{ rule: string; entityId: string }>
  ).map((violation) => `${violation.rule} ${violation.entityId}`);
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
