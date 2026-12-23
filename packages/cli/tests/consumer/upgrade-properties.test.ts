import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import * as fc from "fast-check";
import {
  type ConsumerWorkspace,
  consumerWorkspaceAt,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Counterexample search over the states an upgrade meets. A state fixes, per
 * requirement, whether it states an inventory contract, none, or one the
 * advisor no longer reproduces; how Git holds the file; whether the first
 * compilation baseline covers it; and, for the store as a whole, the sync
 * cache, another branch's store, the storage layout and the pending-source
 * receipts. Each state is built as a real workspace and run through the
 * commands an operator runs after installing the current CLI.
 *
 * Invariants, for every state:
 *
 * 1. `kibi migrate --yes` does not fail.
 * 2. Afterwards `kibi sync` succeeds, or every requirement it refuses or quarantines is named
 *    in what migrate printed (a manual-fix item): no silent dead end.
 * 3. A second `kibi migrate --yes` plans nothing.
 * 4. Requirement files that `kibi sync` accepted before the upgrade keep
 *    their bytes (checked on the current layout, where no schema step
 *    rewrites authored files).
 *
 * The default seed and run count keep the suite reproducible and short.
 * `KIBI_PROPERTY_RUNS` and `KIBI_PROPERTY_SEED` widen the search; fast-check
 * prints the seed and the shrunk state when a property fails.
 */

type Inventory = "contract" | "none" | "drifted";
type GitState = "committed" | "staged" | "untracked" | "edited";
type CacheState = "kept" | "absent" | "failure";

type RequirementState = Readonly<{
  inventory: Inventory;
  git: GitState;
  /** Joined the first compilation (committed and synced before the rest). */
  baseline: boolean;
}>;

type UpgradeState = Readonly<{
  legacy: boolean;
  requirements: readonly RequirementState[];
  cache: CacheState;
  otherBranch: boolean;
  strayReceipts: boolean;
}>;

const requirementState: fc.Arbitrary<RequirementState> = fc.record({
  inventory: fc.constantFrom<Inventory>("contract", "none", "drifted"),
  git: fc.constantFrom<GitState>("committed", "staged", "untracked", "edited"),
  baseline: fc.boolean(),
});

const upgradeState: fc.Arbitrary<UpgradeState> = fc.record({
  legacy: fc.boolean(),
  requirements: fc.array(requirementState, { minLength: 1, maxLength: 3 }),
  cache: fc.constantFrom<CacheState>("kept", "absent", "failure"),
  otherBranch: fc.boolean(),
  strayReceipts: fc.boolean(),
});

const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");

const PROSE = [
  "Exports must include a header row.",
  "The service must log every request.",
  "Sessions must time out within 30 minutes.",
];

const CONTEXT =
  "## Context\n\nFinance tooling parses what the service produces and rejects files that deviate, so this behaviour is part of the contract with that team.";

const CONTRACT_KEYS =
  /^(semantic_inventory_version|semantic_source_field|semantic_source_hash|logic_claims):.*\n|^semantic_inventory:\n(?:[ -].*\n)*/gm;

const workspaces: ConsumerWorkspace[] = [];
const directories: string[] = [];

function cleanup(): void {
  for (const workspace of workspaces.splice(0)) workspace.cleanup();
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
}

afterEach(cleanup);

const id = (index: number) => `REQ-prop-${index}`;
const requirementPath = (index: number) => `.kb/requirements/${id(index)}.md`;
const legacyPath = (index: number) =>
  `documentation/requirements/${id(index)}.md`;

function legacyConfig(): string {
  return `${JSON.stringify(
    {
      schemaVersion: 4,
      paths: {
        requirements: "documentation/requirements",
        symbols: "documentation/symbols.yaml",
      },
    },
    null,
    2,
  )}\n`;
}

/** The front matter a requirement of this state has, per the CLI that wrote it. */
function contractFile(
  ws: ConsumerWorkspace,
  index: number,
  inventory: Inventory,
): string {
  const title = `Requirement ${index}`;
  const result = ws.json(["upsert"], {
    type: "req",
    id: id(index),
    properties: { title, status: "open", priority: "should" },
    document: { body: `${PROSE[index] as string}\n\n${CONTEXT}\n` },
  });
  expect(result.status, JSON.stringify(result)).toBe("success");
  let text = ws.read(requirementPath(index));
  if (inventory === "none") text = text.replace(CONTRACT_KEYS, "");
  if (inventory === "drifted") {
    // The advisor now reads two propositions where the ledger has one.
    text = text.replaceAll(
      PROSE[index] as string,
      `${PROSE[index]} The system must also keep an audit trail of every change.`,
    );
  }
  return text;
}

function receipt(
  ws: ConsumerWorkspace,
  file: string,
  bytes: string,
  name = file,
) {
  ws.write(
    `.kb/recovery/pending-sources/${sha(name)}.json`,
    `${JSON.stringify({ version: 1, path: file, afterHash: sha(bytes), branch: "main" })}\n`,
  );
}

function branchStores(ws: ConsumerWorkspace): string[] {
  const directory = path.join(ws.root, ".kb", "branches");
  return existsSync(directory)
    ? readdirSync(directory).map((name) => path.join(directory, name))
    : [];
}

function mainCache(ws: ConsumerWorkspace): string | undefined {
  return branchStores(ws)
    .map((store) => path.join(store, "sync-cache.json"))
    .find(
      (file) =>
        existsSync(file) &&
        existsSync(path.join(path.dirname(file), "branch.json")) &&
        JSON.parse(
          readFileSync(path.join(path.dirname(file), "branch.json"), "utf8"),
        ).branch === "main",
    );
}

/** Build the workspace a state describes. */
function materialize(state: UpgradeState): ConsumerWorkspace {
  if (state.legacy) return materializeLegacy(state);
  const ws = createConsumerWorkspace("kibi-upgrade-property-");
  workspaces.push(ws);
  // Requirements are authored in a separate workspace, so this one holds
  // only what the state places in it.
  const author = createConsumerWorkspace("kibi-upgrade-author-");
  workspaces.push(author);
  const files = state.requirements.map((requirement, index) =>
    contractFile(author, index, requirement.inventory),
  );
  const baseline = state.requirements
    .map((requirement, index) => ({ requirement, index }))
    .filter(
      ({ requirement }) =>
        requirement.baseline && requirement.git === "committed",
    );
  const place = (index: number) =>
    ws.write(requirementPath(index), files[index] as string);

  // First compilation: the baseline requirements, committed and synced.
  for (const { index } of baseline) place(index);
  ws.git("add", "-A");
  ws.git("commit", "-q", "--allow-empty", "-m", "baseline");
  ws.kibi(["sync"]);
  if (state.otherBranch) {
    ws.git("checkout", "-q", "-b", "other");
    ws.kibi(["sync"]);
    ws.git("checkout", "-q", "main");
  }

  // Everything else arrives after the baseline.
  state.requirements.forEach((requirement, index) => {
    if (baseline.some((entry) => entry.index === index)) return;
    place(index);
    if (requirement.git === "committed") {
      ws.git("add", requirementPath(index));
      ws.git("commit", "-q", "-m", `add ${id(index)}`);
    } else if (requirement.git === "staged") {
      ws.git("add", requirementPath(index));
    }
  });

  // The sync cache the store holds.
  const cache = mainCache(ws);
  if (state.cache === "absent" && cache !== undefined) rmSync(cache);
  if (state.cache === "failure" && cache !== undefined) {
    const parsed = JSON.parse(readFileSync(cache, "utf8"));
    parsed.extractionFailures = Object.fromEntries(
      state.requirements.map((_, index) => [
        requirementPath(index),
        {
          hash: sha(files[index] as string),
          message: "could not extract",
          baseline: index % 2 === 0,
        },
      ]),
    );
    writeFileSync(cache, `${JSON.stringify(parsed, null, 2)}\n`);
  }

  // Receipts: only untracked sources carry one.
  const receipts = path.join(ws.root, ".kb", "recovery", "pending-sources");
  rmSync(receipts, { recursive: true, force: true });
  state.requirements.forEach((requirement, index) => {
    if (requirement.git !== "untracked" && requirement.git !== "edited") return;
    receipt(ws, requirementPath(index), files[index] as string);
    if (state.strayReceipts) {
      receipt(
        ws,
        requirementPath(index),
        `${files[index]}\nolder bytes`,
        legacyPath(index),
      );
    }
    if (requirement.git === "edited") {
      ws.write(requirementPath(index), `${files[index]}\nAn edit by hand.\n`);
    }
  });
  return ws;
}

/**
 * The storage layout of the first releases: entities under documentation/
 * with a `.kb/config.json`, one receipt per untracked file under the legacy
 * path's name. No store exists yet, so cache and branch dimensions do not
 * apply.
 */
function materializeLegacy(state: UpgradeState): ConsumerWorkspace {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-upgrade-legacy-")),
  );
  directories.push(root);
  const source = createConsumerWorkspace("kibi-upgrade-property-source-");
  workspaces.push(source);
  const files = state.requirements.map((requirement, index) =>
    contractFile(source, index, requirement.inventory),
  );
  const ws = consumerWorkspaceAt(root);
  workspaces.push(ws);
  ws.git("init", "-q", "-b", "main");
  ws.write(".kb/config.json", legacyConfig());
  ws.write(".gitignore", ".kb/\n");
  state.requirements.forEach((requirement, index) => {
    ws.write(legacyPath(index), files[index] as string);
    if (requirement.git === "committed" || requirement.git === "staged") {
      ws.git("add", "-f", legacyPath(index));
      if (requirement.git === "committed")
        ws.git("commit", "-q", "-m", id(index));
    } else {
      receipt(ws, legacyPath(index), files[index] as string);
      if (requirement.git === "edited") {
        ws.write(legacyPath(index), `${files[index]}\nAn edit by hand.\n`);
      }
    }
  });
  if (state.requirements.every((entry) => entry.git !== "committed")) {
    ws.git("commit", "-q", "--allow-empty", "-m", "initial");
  }
  return ws;
}

/** Whether a sync refused, or quarantined a source and left it out. */
const refusedSync = (result: {
  status: number | null;
  stdout: string;
  stderr: string;
}): boolean =>
  result.status !== 0 ||
  /source\(s\) quarantined/.test(`${result.stdout}\n${result.stderr}`);

/** Requirement ids a refusal names. */
const named = (output: string): string[] => [
  ...new Set(output.match(/REQ-prop-\d/g) ?? []),
];

function snapshot(ws: ConsumerWorkspace): Map<string, string> {
  const directory = path.join(ws.root, ".kb", "requirements");
  const files = new Map<string, string>();
  if (!existsSync(directory)) return files;
  for (const name of readdirSync(directory)) {
    files.set(name, readFileSync(path.join(directory, name), "utf8"));
  }
  return files;
}

function runs(): number {
  const parsed = Number(process.env.KIBI_PROPERTY_RUNS);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 8;
}

function seed(): number {
  const parsed = Number(process.env.KIBI_PROPERTY_SEED);
  return Number.isInteger(parsed) ? parsed : 20_261_214;
}

/** Check the invariants on one state; returns what failed, or nothing. */
function violations(state: UpgradeState): string[] {
  const ws = materialize(state);
  const found: string[] = [];
  const before = snapshot(ws);

  // What sync accepts before the upgrade, judged on a copy.
  const copyRoot = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-upgrade-copy-")),
  );
  directories.push(copyRoot);
  cpSync(ws.root, copyRoot, { recursive: true });
  const copy = consumerWorkspaceAt(copyRoot);
  workspaces.push(copy);
  const preSync = copy.kibi(["sync"]);
  const refusedBefore = new Set(
    !refusedSync(preSync) ? [] : named(`${preSync.stdout}\n${preSync.stderr}`),
  );

  const migrate = ws.kibi(["migrate", "--yes"]);
  const printed = `${migrate.stdout}\n${migrate.stderr}`;
  if (migrate.status !== 0) {
    found.push(
      `migrate --yes exited ${migrate.status}: ${printed.slice(0, 600)}`,
    );
    return found;
  }

  const sync = ws.kibi(["sync"]);
  if (refusedSync(sync)) {
    const refused = named(`${sync.stdout}\n${sync.stderr}`);
    // A file the state edited outside Kibi is the user's edit, not the
    // upgrade's: sync's own drift refusal names its fix (stage it or write it
    // through Kibi). Drift on any other file is a dead end migrate left.
    const editedByHand = new Set(
      state.requirements.flatMap((requirement, index) =>
        requirement.git === "edited" ? [id(index)] : [],
      ),
    );
    const driftNamesFix = (requirement: string) =>
      editedByHand.has(requirement) &&
      sync.stderr.includes(
        `Pending source hash drift blocks sync for ${requirementPath(Number(requirement.slice("REQ-prop-".length)))}`,
      ) &&
      sync.stderr.includes("git add");
    const silent = refused.filter(
      (requirement) =>
        !printed.includes(requirement) && !driftNamesFix(requirement),
    );
    if (refused.length === 0 || silent.length > 0) {
      found.push(
        `sync refused after migrate with no manual-fix item for ${silent.join(", ") || "(no requirement named)"}: ${sync.stderr.slice(0, 600)}`,
      );
    }
  }

  const again = ws.kibi(["migrate", "--yes"]);
  const planned = `${again.stdout}\n${again.stderr}`;
  if (again.status !== 0 || !/No migration needed/.test(planned)) {
    if (!refusedSync(sync)) {
      found.push(`second migrate planned work: ${planned.slice(0, 600)}`);
    }
  }

  if (!state.legacy) {
    const after = snapshot(ws);
    for (const [name, text] of before) {
      const requirement = /REQ-prop-\d/.exec(name)?.[0] ?? name;
      if (refusedBefore.has(requirement) || refusedSync(preSync)) continue;
      if (after.get(name) !== text) {
        found.push(
          `${name} was accepted by sync before the upgrade and its bytes changed`,
        );
      }
    }
  }
  return found;
}

describe("upgrade states", () => {
  test("migrate leaves sync no silent dead end, plans nothing twice and keeps accepted bytes", () => {
    fc.assert(
      fc.property(upgradeState, (state) => {
        try {
          const found = violations(state);
          if (process.env.KIBI_PROPERTY_LOG === "1") {
            console.error(
              `state ${JSON.stringify(state)} -> ${JSON.stringify(found)}`,
            );
          }
          expect(found, JSON.stringify(state)).toEqual([]);
        } finally {
          cleanup();
        }
      }),
      { numRuns: runs(), seed: seed(), verbose: 1 },
    );
  }, 3_600_000);
});
