/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk
*/

import {
  type Dirent,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import * as path from "node:path";
import {
  FOREIGN_STORE_LOCK_REASON_PREFIX,
  STORE_LOCK_TAKEOVER_VISIBLE_MS,
  classifyStoreLockHolder,
  readStoreLockOwner,
  readStoreLockTakeover,
} from "../prolog/store-lock.js";
import {
  branchStoreManifestMatches,
  branchStorePath,
  legacyBranchStorePath,
} from "./branch-store-locator.js";
import { ENTITY_LANES, KB_ROOT } from "./kb-paths.js";

/** Stale-reason code of a branch store that was never compiled. */
export const BRANCH_STORE_NOT_COMPILED = "branch_store_not_compiled";
/** The kb_check rule that reports it. */
export const BRANCH_STORE_NOT_COMPILED_RULE = "branch-store-not-compiled";

export type BranchStoreState =
  | "healthy"
  | "missing"
  | "incomplete"
  | "unreadable";

export type BranchStoreInspection = Readonly<{
  state: BranchStoreState;
  path: string;
  errorCode?: string;
  detail?: string;
  recoveryRequired: boolean;
}>;

/**
 * Performs only filesystem checks. It deliberately never starts the engine or
 * attaches Prolog, so callers can still explain a broken branch store.
 */
export function inspectBranchStore(
  workspaceRoot: string,
  branch: string,
): BranchStoreInspection {
  const storePath = branchStorePath(workspaceRoot, branch);
  if (!existsSync(storePath)) {
    const legacyPath = legacyBranchStorePath(workspaceRoot, branch);
    if (existsSync(legacyPath)) {
      return {
        state: "incomplete",
        path: legacyPath,
        errorCode: "legacy_branch_store",
        detail:
          "A literal branch-named store exists; preview and apply the explicit migration before writes.",
        recoveryRequired: true,
      };
    }
    return {
      state: "missing",
      path: storePath,
      errorCode: "branch_store_missing",
      detail: "The branch-local KB directory does not exist.",
      recoveryRequired: false,
    };
  }
  try {
    if (!statSync(storePath).isDirectory()) {
      return {
        state: "unreadable",
        path: storePath,
        errorCode: "branch_store_not_directory",
        detail: "The branch-local KB path is not a directory.",
        recoveryRequired: true,
      };
    }
    if (!branchStoreManifestMatches(storePath, branch)) {
      return {
        state: "unreadable",
        path: storePath,
        errorCode: "branch_store_manifest_mismatch",
        detail:
          "The hashed branch store is missing a valid manifest for the exact Git branch.",
        recoveryRequired: true,
      };
    }
    const markerPath = path.join(storePath, "storage.json");
    const rdfPath = path.join(storePath, "rdf");
    const currentPath = path.join(storePath, "CURRENT");
    const legacyPath = path.join(storePath, "kb.rdf");
    if (existsSync(markerPath)) {
      if (!existsSync(rdfPath) || !statSync(rdfPath).isDirectory()) {
        return {
          state: "incomplete",
          path: storePath,
          errorCode: "branch_store_missing_rdf",
          detail: "The journaled store has no rdf generation directory.",
          recoveryRequired: true,
        };
      }
      if (!existsSync(currentPath)) {
        return {
          state: "incomplete",
          path: storePath,
          errorCode: "sync_metadata_missing",
          detail: "The journaled store has no CURRENT generation pointer.",
          recoveryRequired: true,
        };
      }
      const current = readFileSync(currentPath, "utf8").trim();
      if (!/^generation-[^:\s]+:\d+$/.test(current)) {
        return {
          state: "unreadable",
          path: storePath,
          errorCode: "branch_store_invalid_current",
          detail: "The journaled store CURRENT pointer is malformed.",
          recoveryRequired: true,
        };
      }
      return { state: "healthy", path: storePath, recoveryRequired: false };
    }
    if (existsSync(legacyPath)) {
      const legacy = readFileSync(legacyPath).toString();
      if (!/<rdf:RDF(?:\s|>)/.test(legacy)) {
        return {
          state: "unreadable",
          path: storePath,
          errorCode: "branch_store_invalid_legacy_rdf",
          detail: "The legacy kb.rdf file is not RDF/XML.",
          recoveryRequired: true,
        };
      }
      return { state: "healthy", path: storePath, recoveryRequired: false };
    }
    return {
      state: "missing",
      path: storePath,
      errorCode: "sync_metadata_missing",
      detail: "The branch KB has neither journal metadata nor legacy RDF.",
      recoveryRequired: false,
    };
  } catch (error) {
    return {
      state: "unreadable",
      path: storePath,
      errorCode: "branch_store_unreadable",
      detail: error instanceof Error ? error.message : String(error),
      recoveryRequired: true,
    };
  }
}

/**
 * Surface a stale branch-store lock journal: the recorded holder is
 * provably dead (crashed engine, killed prove run). The next attach will
 * auto-heal; the reason exists so operators see the state before it bites.
 */
export function storeLockJournalReason(
  storePath: string,
): Record<string, unknown> | null {
  const journal = readStoreLockOwner(storePath);
  if (journal === null) return null;
  const owner = journal.owner;
  // Same boot-id-aware classification as the janitor and the attach
  // takeover, so all three surfaces reach the same verdict on a journal.
  if (classifyStoreLockHolder(owner) !== "dead") return null;
  return {
    code: "store_lock_stale",
    path: journal.journalPath,
    entityIds: [],
    detail: `Branch store lock journal records holder pid ${owner.pid} for ${owner.workspaceRoot ?? "unknown"}, which is no longer running.`,
    remediation: {
      command_argv: ["kibi", "engine", "janitor", "--apply"],
      applyRequired: false,
    },
  };
}

/**
 * An informational notice that this branch store's lock was taken over from
 * a dead holder. The takeover itself is safe and automatic; it is reported
 * because it means an engine or prove run crashed or was killed while it
 * held the store, which nothing else shows once the new holder rewrites the
 * ownership journal. Visible for STORE_LOCK_TAKEOVER_VISIBLE_MS.
 */
export function storeLockTakeoverReason(
  storePath: string,
  now: Date = new Date(),
): Record<string, unknown> | null {
  const record = readStoreLockTakeover(storePath);
  if (record === null) return null;
  const age = now.getTime() - Date.parse(record.at);
  if (age < 0 || age > STORE_LOCK_TAKEOVER_VISIBLE_MS) return null;
  return {
    code: "store_lock_taken_over",
    path: record.path,
    entityIds: [],
    blocking: false,
    brokenPid: record.brokenPid,
    reason: record.reason,
    at: record.at,
    detail: `Kibi broke a stale branch-store lock at ${record.at} (${record.reason || "holder no longer running"}) and reattached. Nothing needs repair; ${
      record.reason.startsWith(FOREIGN_STORE_LOCK_REASON_PREFIX)
        ? "the lock files were copied with the .kb directory (for example by cp -a) while another workspace's engine held its own store."
        : "a holder that died while it held the store usually means an engine or kibi prove run crashed or was killed."
    }`,
  };
}

/** Store-root record of the last duplicate-triple repair (see kb.pl). */
const STORE_REPAIR_FILE = ".kibi-store-repair.json";

/** Store-root record of a repair whose snapshot is not yet written. */
const STORE_REPAIR_PENDING_FILE = ".kibi-store-repair.pending.json";

/**
 * How long a duplicate-triple repair stays visible in kb_status and kibi
 * doctor. The repair runs inside whichever engine attached the store first,
 * usually a detached one whose stderr nobody reads.
 */
const STORE_REPAIR_VISIBLE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The notice that the engine gave up rewriting a repaired snapshot, shown for
 * as long as the pending record says so.
 */
function storeRepairUnwrittenReason(
  storePath: string,
): Record<string, unknown> | null {
  const pendingPath = path.join(storePath, STORE_REPAIR_PENDING_FILE);
  let record: Record<string, unknown>;
  // rationale: an empty catch body leaves no record, which reads the same.
  // Stryker disable BlockStatement
  try {
    record = JSON.parse(String(readFileSync(pendingPath))) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
  // Stryker restore BlockStatement
  if (record?.gaveUp !== true) return null;
  const { at, attempts } = record;
  return {
    code: "branch_store_repair_unwritten",
    path: pendingPath,
    entityIds: [],
    blocking: false,
    at,
    attempts,
    detail: `Kibi repaired this branch store in memory and in its journal, but gave up rewriting the snapshot at ${at} after ${attempts} attempts. Answers are correct. Check the free space and permissions of ${storePath}, then delete ${pendingPath} to try again.`,
  };
}

/**
 * An informational notice that the engine repaired this branch store on
 * attach: its snapshot held some triples twice (an earlier release wrote it
 * while SWI-Prolog's rdf_db still held unreclaimed reindexed triples), and
 * the engine kept one copy of each and rewrote the snapshot, or the notice that
 * it gave up writing that snapshot.
 */
export function storeRepairReason(
  storePath: string,
  now: Date = new Date(),
): Record<string, unknown> | null {
  const unwritten = storeRepairUnwrittenReason(storePath);
  if (unwritten !== null) return unwritten;
  const recordPath = path.join(storePath, STORE_REPAIR_FILE);
  let record: Record<string, unknown>;
  try {
    record = JSON.parse(String(readFileSync(recordPath))) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
  const at = record.at;
  if (typeof at !== "string") return null;
  const age = now.getTime() - Date.parse(at);
  if (Number.isNaN(age) || age < 0 || age > STORE_REPAIR_VISIBLE_MS)
    return null;
  const count = (value: unknown): number =>
    Number.isFinite(value) ? (value as number) : 0;
  const duplicatedTriples = count(record.duplicatedTriples);
  const removedCopies = count(record.removedCopies);
  return {
    code: "branch_store_repaired",
    path: recordPath,
    entityIds: [],
    blocking: false,
    at,
    duplicatedTriples,
    removedCopies,
    loadedTriples: count(record.loadedTriples),
    detail: `Kibi repaired this branch store at ${at}: its snapshot held ${duplicatedTriples} triple(s) twice, so the engine removed ${removedCopies} duplicate copies and rewrote the snapshot. Nothing needs repair now; answers given from this store before the repair could show superseded or doubled values.`,
  };
}

export function branchStoreReason(
  inspection: BranchStoreInspection,
): Record<string, unknown> | null {
  if (inspection.state === "healthy") return null;
  return {
    code: inspection.errorCode ?? `branch_store_${inspection.state}`,
    path: inspection.path,
    entityIds: [],
    detail: inspection.detail ?? "Branch store requires attention.",
    remediation: inspection.recoveryRequired
      ? { command_argv: ["kibi", "branch", "recover"], applyRequired: true }
      : { command_argv: ["kibi", "branch", "ensure"], applyRequired: false },
  };
}

/** Directories under .kb/ that hold authored, Git-tracked entity sources. */
const AUTHORED_SOURCE_DIRECTORIES: ReadonlyArray<
  readonly [directory: string, extension: string]
> = [
  ...ENTITY_LANES.map((lane) => [lane, ".md"] as const),
  ["adrs", ".md"],
  ["relationships", ".yaml"],
];

function countFiles(directory: string, extension: string): number {
  let count = 0;
  let entries: Dirent[];
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      count += countFiles(path.join(directory, entry.name), extension);
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      count += 1;
    }
  }
  return count;
}

/**
 * The number of authored source files under `.kb/`: entity Markdown in the
 * entity lanes plus relationship shards. Filesystem only, like
 * inspectBranchStore, so a status read never compiles anything.
 */
export function countAuthoredKbSources(workspaceRoot: string): number {
  const kbRoot = path.join(workspaceRoot, KB_ROOT);
  return AUTHORED_SOURCE_DIRECTORIES.reduce(
    (total, [directory, extension]) =>
      total + countFiles(path.join(kbRoot, directory), extension),
    0,
  );
}

export type BranchStoreCompilation = Readonly<{
  /** True once a sync (or any write) has committed into the store. */
  compiled: boolean;
  /** The journal CURRENT pointer (`generation-<id>:<sequence>`), if any. */
  generation: string | null;
}>;

/**
 * Whether the branch store holds a compilation. A missing store holds none;
 * a journaled store whose CURRENT sequence is still 0 and whose journal holds
 * no graph data was created (by `kibi branch ensure` or by an engine
 * attaching to a new branch) but nothing was ever committed into it, so it is
 * empty. A legacy kb.rdf store counts as compiled.
 */
export function branchStoreCompilation(
  inspection: BranchStoreInspection,
): BranchStoreCompilation {
  if (inspection.state === "missing") {
    return { compiled: false, generation: null };
  }
  const currentPath = path.join(inspection.path, "CURRENT");
  let current = "";
  try {
    current = readFileSync(currentPath, "utf8").trim();
  } catch {
    // No readable CURRENT pointer.
  }
  if (current === "") {
    // A healthy store without CURRENT is a legacy kb.rdf store.
    return { compiled: inspection.state === "healthy", generation: null };
  }
  const sequence = Number(current.split(":").at(-1));
  return {
    compiled:
      (Number.isFinite(sequence) && sequence > 0) ||
      journalHoldsGraphData(inspection.path),
    generation: current,
  };
}

/**
 * Whether the journal directory holds persisted graph data. An empty store
 * has only `rdf/lock`; a store migrated from a legacy kb.rdf holds the
 * imported graph under a fresh `generation-…:0` pointer, so it is compiled
 * although its sequence is still 0.
 */
function journalHoldsGraphData(storePath: string): boolean {
  try {
    return readdirSync(path.join(storePath, "rdf")).some(
      (entry) => entry !== "lock" && !entry.startsWith("."),
    );
  } catch {
    // No journal directory.
  }
  return false;
}

/**
 * The single blocking reason for a branch whose store was never compiled
 * while `.kb/` holds authored sources: Kibi stores are per branch and never
 * copied, so a fresh branch (no post-checkout hook) starts empty. Every
 * check against that store would report each authored relationship as
 * missing; the one fix is `kibi sync`.
 */
export function uncompiledBranchStoreReason(
  workspaceRoot: string,
  inspection: BranchStoreInspection,
  branch: string,
): Record<string, unknown> | null {
  if (inspection.state !== "healthy" && inspection.state !== "missing") {
    return null;
  }
  const compilation = branchStoreCompilation(inspection);
  if (compilation.compiled) return null;
  const authoredSources = countAuthoredKbSources(workspaceRoot);
  if (authoredSources === 0) return null;
  const storeState =
    inspection.state === "missing"
      ? "does not exist yet"
      : // A healthy store without CURRENT is a compiled legacy store, so an
        // empty one always has a generation.
        `is empty (${compilation.generation}: nothing compiled)`;
  return {
    code: BRANCH_STORE_NOT_COMPILED,
    path: inspection.path,
    entityIds: [],
    detail: `The KB store for branch ${branch} ${storeState}, while .kb/ holds ${authoredSources} authored source file(s). Kibi compiles one store per branch and never copies another branch's, so every query and check reads an empty KB until this branch is compiled.`,
    remediation: { command_argv: ["kibi", "sync"], applyRequired: false },
    blocking: true,
    authoredSources,
    ...(compilation.generation !== null
      ? { generation: compilation.generation }
      : {}),
  };
}
