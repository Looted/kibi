import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import * as fc from "fast-check";
import {
  SYNC_COMPILER_FINGERPRINT,
  semanticBoundaryEnforced,
  toCacheKey,
} from "../../src/commands/sync/cache.js";
import { syncInventoryDemand } from "../../src/commands/sync/inventory-demand.js";
import {
  applyInventoryRederivation,
  planInventoryRederivation,
} from "../../src/operations/migration/inventory-rederive.js";
import {
  branchStorePath,
  expectedBranchStoreManifest,
} from "../../src/utils/branch-store-locator.js";

/**
 * Properties of the rule `kibi sync` applies to a requirement that states no
 * proposition inventory, and of what `kibi migrate` derives from it. The
 * end-to-end counterpart, which builds real workspaces, is
 * tests/consumer/upgrade-properties.test.ts.
 *
 * The default seed keeps the suite reproducible; `KIBI_PROPERTY_SEED` and
 * `KIBI_PROPERTY_RUNS` widen the search.
 */

function runs(fallback: number): number {
  const parsed = Number(process.env.KIBI_PROPERTY_RUNS);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function params(fallback: number): fc.Parameters<unknown> {
  const parsed = Number(process.env.KIBI_PROPERTY_SEED);
  return {
    numRuns: runs(fallback),
    seed: Number.isInteger(parsed) ? parsed : 20_261_214,
  };
}

const created: string[] = [];

// The proof workflow sets KIBI_BRANCH for its own checkout; these temp
// repositories attach by their own Git branch.
const hostBranch = process.env.KIBI_BRANCH;

beforeEach(() => {
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});

afterEach(() => {
  if (hostBranch !== undefined) process.env.KIBI_BRANCH = hostBranch;
  for (const directory of created.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function tempDir(prefix: string): string {
  const directory = realpathSync(mkdtempSync(path.join(os.tmpdir(), prefix)));
  created.push(directory);
  return directory;
}

function git(root: string, ...args: string[]): string {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Property",
      "-c",
      "user.email=property@example.com",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  );
}

describe("semanticBoundaryEnforced", () => {
  const failure = fc.record(
    {
      hash: fc.constant("h"),
      message: fc.constant("m"),
      semanticContract: fc.boolean(),
      baseline: fc.boolean(),
      semanticHash: fc.constantFrom("a", "b"),
    },
    { requiredKeys: ["hash", "message"] },
  );
  const facts = fc.record({
    advertisedContract: fc.boolean(),
    cached: fc.boolean(),
    inBaseline: fc.boolean(),
    previousFailure: fc.option(failure, { nil: undefined }),
    previousContract: fc.constantFrom(true, false, undefined),
    previousSemanticHash: fc.constantFrom("a", "b", undefined),
    sourceHash: fc.constantFrom("a", "b"),
  });

  test("a stated contract is always enforced, and a source sync accepted keeps its treatment", () => {
    fc.assert(
      fc.property(facts, (given) => {
        const enforced = semanticBoundaryEnforced(given as never);
        if (given.advertisedContract) return enforced === true;
        if (given.previousFailure !== undefined) return true;
        // Compiled before, with the prose it has now and no contract: not
        // demanded, whatever the baseline says.
        if (
          given.cached &&
          given.previousContract !== true &&
          (given.previousSemanticHash === undefined ||
            given.previousSemanticHash === given.sourceHash)
        ) {
          return enforced === false;
        }
        // Never compiled and outside the baseline: new authoring.
        if (
          !given.cached &&
          !given.inBaseline &&
          given.previousFailure === undefined
        ) {
          return enforced === true;
        }
        // A contract once stated, or prose that moved since: demanded.
        if (
          given.previousContract === true ||
          (given.previousSemanticHash !== undefined &&
            given.previousSemanticHash !== given.sourceHash)
        ) {
          return enforced === true;
        }
        return enforced === false;
      }),
      params(500),
    );
  });

  test("a failed source is judged by what it last compiled with", () => {
    fc.assert(
      fc.property(facts, failure, (given, previousFailure) => {
        const enforced = semanticBoundaryEnforced({
          ...given,
          advertisedContract: false,
          previousFailure,
        } as never);
        const keeps =
          previousFailure.semanticContract !== true &&
          (previousFailure.semanticHash === undefined
            ? previousFailure.baseline === true
            : previousFailure.semanticHash === given.sourceHash);
        return enforced === !keeps;
      }),
      params(500),
    );
  });
});

describe("syncInventoryDemand reads the cache the way sync's rule needs", () => {
  type CacheModel = Readonly<{
    fingerprint: "current" | "other";
    cachedHere: boolean;
    cachedElsewhere: boolean;
    contract: boolean | undefined;
    semanticHash: "same" | "other" | undefined;
    failure: "none" | "baseline" | "compiled-same" | "compiled-other";
    otherBranchSynced: boolean;
    gitState: "committed" | "staged-new";
  }>;

  const model: fc.Arbitrary<CacheModel> = fc.record({
    fingerprint: fc.constantFrom("current", "other"),
    cachedHere: fc.boolean(),
    cachedElsewhere: fc.boolean(),
    contract: fc.constantFrom(true, false, undefined),
    semanticHash: fc.constantFrom("same", "other", undefined),
    failure: fc.constantFrom(
      "none",
      "baseline",
      "compiled-same",
      "compiled-other",
    ),
    otherBranchSynced: fc.boolean(),
    gitState: fc.constantFrom("committed", "staged-new"),
  } as never) as never;

  const FILE = ".kb/requirements/REQ-demand.md";
  const SOURCE_HASH = "feedface";

  /** What the rule says, written from the documented behavior. */
  function expected(given: CacheModel): boolean {
    const cacheLive = given.fingerprint === "current";
    const hashes = cacheLive && (given.cachedHere || given.cachedElsewhere);
    const cached = cacheLive && given.cachedHere;
    // sync reads a recorded failure only for a source it has not compiled.
    const failureRecorded =
      cacheLive && !given.cachedHere && given.failure !== "none";
    if (failureRecorded) {
      const keeps =
        given.failure === "baseline" || given.failure === "compiled-same";
      return !keeps;
    }
    const inBaseline = hashes
      ? false
      : given.otherBranchSynced
        ? given.gitState !== "staged-new"
        : true;
    const semanticHash = cacheLive
      ? given.semanticHash === "same"
        ? SOURCE_HASH
        : given.semanticHash === "other"
          ? "0ther"
          : undefined
      : undefined;
    const contract = cacheLive ? given.contract : undefined;
    return (
      (!cached && !inBaseline) ||
      contract === true ||
      (semanticHash !== undefined && semanticHash !== SOURCE_HASH)
    );
  }

  function build(given: CacheModel): string {
    const root = tempDir("kibi-demand-");
    git(root, "init", "-q", "-b", "main");
    mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
    writeFileSync(path.join(root, FILE), "---\nid: REQ-demand\n---\nBody.\n");
    writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-other.md"),
      "x\n",
    );
    git(root, "add", ".kb/requirements/REQ-other.md");
    if (given.gitState === "committed") git(root, "add", FILE);
    git(root, "commit", "-q", "-m", "base");
    if (given.gitState === "staged-new") git(root, "add", FILE);

    const key = toCacheKey(root, path.join(root, FILE));
    const otherKey = toCacheKey(
      root,
      path.join(root, ".kb", "requirements", "REQ-other.md"),
    );
    const cache = {
      version: 2,
      hashes: {
        ...(given.cachedHere ? { [key]: "h" } : {}),
        ...(given.cachedElsewhere ? { [otherKey]: "h" } : {}),
      },
      seenAt: {},
      semanticHashes:
        given.semanticHash === undefined
          ? {}
          : { [key]: given.semanticHash === "same" ? SOURCE_HASH : "0ther" },
      semanticContracts:
        given.contract === undefined ? {} : { [key]: given.contract },
      compilerFingerprint:
        given.fingerprint === "current" ? SYNC_COMPILER_FINGERPRINT : "other",
      extractionFailures:
        given.failure === "none"
          ? {}
          : {
              [key]: {
                hash: "h",
                message: "m",
                ...(given.failure === "baseline" ? { baseline: true } : {}),
                ...(given.failure === "compiled-same"
                  ? { semanticHash: SOURCE_HASH }
                  : {}),
                ...(given.failure === "compiled-other"
                  ? { semanticHash: "0ther" }
                  : {}),
              },
            },
    };
    const live = branchStorePath(root, "main");
    mkdirSync(live, { recursive: true });
    writeFileSync(
      path.join(live, "branch.json"),
      JSON.stringify(expectedBranchStoreManifest("main")),
    );
    writeFileSync(path.join(live, "sync-cache.json"), JSON.stringify(cache));
    if (given.otherBranchSynced) {
      const other = branchStorePath(root, "other");
      mkdirSync(other, { recursive: true });
      writeFileSync(
        path.join(other, "sync-cache.json"),
        JSON.stringify({ hashes: { [otherKey]: "h" } }),
      );
    }
    return root;
  }

  test("agrees with the rule for every cache state", () => {
    fc.assert(
      fc.property(model, (given) => {
        const root = build(given);
        const demanded = syncInventoryDemand(root)(FILE, SOURCE_HASH);
        rmSync(root, { recursive: true, force: true });
        return demanded === expected(given);
      }),
      params(60),
    );
  });
});

describe("planInventoryRederivation", () => {
  type Inventory = "contract" | "none" | "drifted";
  type Entry = Readonly<{ inventory: Inventory; demanded: boolean }>;

  const PROSE = [
    "Exports must include a header row.",
    "The service must log every request.",
    "Sessions must time out within 30 minutes.",
  ];

  function front(index: number, extra = ""): string {
    return `---\nid: REQ-plan-${index}\ntitle: Plan ${index}\ntype: req\nstatus: open\nsemantic_text: ${PROSE[index]}\n${extra}---\n${PROSE[index]}\n`;
  }

  const entries = fc.array(
    fc.record({
      inventory: fc.constantFrom<Inventory>("contract", "none", "drifted"),
      demanded: fc.boolean(),
    }),
    { minLength: 1, maxLength: 3 },
  );

  const requirementFile = (index: number) =>
    `.kb/requirements/REQ-plan-${index}.md`;

  /**
   * Record in the live branch store's sync cache which requirement files an
   * earlier sync compiled; the rest are new authoring.
   */
  function writeCache(root: string, compiled: readonly number[]): void {
    const hashes: Record<string, string> = {
      [toCacheKey(root, path.join(root, ".kb/requirements/REQ-compiled.md"))]:
        "h",
    };
    for (const index of compiled) {
      hashes[toCacheKey(root, path.join(root, requirementFile(index)))] = "h";
    }
    const live = branchStorePath(root, "main");
    mkdirSync(live, { recursive: true });
    writeFileSync(
      path.join(live, "branch.json"),
      JSON.stringify(expectedBranchStoreManifest("main")),
    );
    writeFileSync(
      path.join(live, "sync-cache.json"),
      JSON.stringify({
        version: 2,
        hashes,
        seenAt: {},
        semanticHashes: {},
        semanticContracts: {},
        compilerFingerprint: SYNC_COMPILER_FINGERPRINT,
      }),
    );
  }

  /**
   * A workspace of requirement files in the given states, in a repository
   * whose sync cache and HEAD hold exactly the requirements that are not
   * demanded.
   */
  function workspace(given: readonly Entry[]): string {
    const root = tempDir("kibi-plan-");
    git(root, "init", "-q", "-b", "main");
    git(root, "commit", "-q", "--allow-empty", "-m", "base");
    mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
    writeCache(root, []);
    given.forEach((entry, index) => {
      const file = path.join(root, requirementFile(index));
      writeFileSync(file, front(index));
      if (entry.inventory === "none") return;
      // A contract exactly as migrate derives it for a demanded requirement.
      const [plan] = planInventoryRederivation(root, `REQ-plan-${index}`);
      applyInventoryRederivation(
        root,
        `REQ-plan-${index}`,
        (plan as { contractHash: string }).contractHash,
      );
      if (entry.inventory === "drifted") {
        // The advisor now reads two propositions where the ledger has one.
        writeFileSync(
          file,
          readFileSync(file, "utf8").replaceAll(
            PROSE[index] as string,
            `${PROSE[index]} The system must also keep an audit trail of every change.`,
          ),
        );
      }
    });
    writeCache(
      root,
      given.flatMap((entry, index) => (entry.demanded ? [] : [index])),
    );
    // What sync already accepts is committed work; a requirement HEAD lacks
    // is demanded by the commit gate whatever the store compiled.
    const committed = given.flatMap((entry, index) =>
      entry.demanded ? [] : [requirementFile(index)],
    );
    if (committed.length > 0) {
      git(root, "add", ...committed);
      git(root, "commit", "-q", "-m", "accepted");
    }
    return root;
  }

  const read = (root: string, index: number) =>
    readFileSync(
      path.join(root, `.kb/requirements/REQ-plan-${index}.md`),
      "utf8",
    );

  test("plans exactly what sync demands, and leaves what it accepts byte for byte", () => {
    fc.assert(
      fc.property(entries, (given) => {
        const root = workspace(given);
        const before = given.map((_, index) => read(root, index));
        const plans = planInventoryRederivation(root);
        const planned = new Set(plans.map((plan) => plan.requirementId));
        given.forEach((entry, index) => {
          const wanted =
            entry.inventory === "drifted" ||
            (entry.inventory === "none" && entry.demanded);
          expect(planned.has(`REQ-plan-${index}`), JSON.stringify(entry)).toBe(
            wanted,
          );
        });
        // Planning reads only.
        given.forEach((_, index) =>
          expect(read(root, index)).toBe(before[index]),
        );

        // Applying every safe plan touches those files only, and what is left
        // is a manual item with its reasons.
        for (const plan of plans.filter((candidate) => candidate.safe)) {
          applyInventoryRederivation(
            root,
            plan.requirementId,
            plan.contractHash,
          );
        }
        given.forEach((_, index) => {
          if (!planned.has(`REQ-plan-${index}`)) {
            expect(read(root, index)).toBe(before[index]);
          }
        });
        const rest = planInventoryRederivation(root);
        for (const plan of rest) {
          expect(plan.safe).toBe(false);
          expect(plan.reasons.length).toBeGreaterThan(0);
        }
        // A derived requirement is never planned twice.
        for (const plan of plans.filter((candidate) => candidate.safe)) {
          expect(
            rest.some((other) => other.requirementId === plan.requirementId),
          ).toBe(false);
        }
        rmSync(root, { recursive: true, force: true });
      }),
      params(25),
    );
  }, 60_000);
});
