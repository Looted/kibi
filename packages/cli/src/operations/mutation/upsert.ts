import { createHash } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readKibiLevel } from "@getkibi/agent-core/kibi-level";
import {
  InputError,
  KbRejection,
  OperationError,
  prefixedFailure,
} from "../../cli-errors.js";
import { assertNoCredentialValue } from "../../credential-values.js";
import {
  DEFAULT_FIRMNESS,
  carriesFirmness,
  firmnessRef,
  isFirmness,
} from "../../decision-firmness.js";
import { readManifestWithCoordinateOverlay } from "../../extractors/manifest.js";
import { extractManifestSymbolRecords } from "../../extractors/manifest.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import { executeSearch } from "../../public/operations/discovery-executors.js";
import { assertCallHoldsNoSecret } from "../../public/operations/input-recovery.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import type { OperationResult } from "../../public/operations/types.js";
import { appendOnlyProofReceiptHistoryErrors } from "../../public/proof-receipt.js";
import {
  appendRelationship,
  computeShardPath,
} from "../../relationships/shards.js";
import { resolveBranchAttachment } from "../../utils/branch-resolver.js";
import { branchStorePath } from "../../utils/branch-store-locator.js";
import { canonicalFilesystemPath } from "../../utils/canonical-path.js";
import { entityIdStyleWarnings } from "../../utils/entity-id-style.js";
import {
  noteStoreWrites,
  transactionStoreWrites,
} from "../../utils/store-writes.js";
import { analyzeSemanticAdvisorInput } from "../semantic-advisor/analyze-prose.js";
import {
  assertLogicalGroundingClaimKeys,
  assertSemanticInventoryBoundary,
} from "../semantic-advisor/ingestion-boundary.js";
import {
  statesClaims,
  underInventoryBoundary,
} from "../semantic-advisor/shared.js";
import {
  type SemanticAdvisorReceipt,
  type SemanticAdvisorReceiptSummary,
  semanticAdvisorReceiptSummary,
} from "../semantic-advisor/types.js";
import {
  carrySupersededAssumptions,
  droppedStopgapNote,
  exceptionFootingAction,
  exceptionFootingInput,
  noteActions,
  stopgapNote,
} from "./assumptions.js";
import { closingWordNote } from "./closing-words.js";
import {
  entityContextWarnings,
  upsertDocumentBody,
} from "./context-warning.js";
import {
  buildUpsertBatchCommitGoal,
  buildUpsertCommitGoal,
  parseUpsertChangeKinds,
  upsertFailure,
} from "./contradictions.js";
import {
  type DerivedFieldReport,
  derivedFieldReport,
  inheritStoredIdentity,
  withDerivedFactFields,
  withoutDerivedContract,
} from "./derived-fields.js";
import { assertFirmDecisionUnchanged } from "./firm-decision-guard.js";
import { inventoryCommitWarnings } from "./inventory-commit-warning.js";
import { assertRequiredEvidenceFitsLevel } from "./level-evidence-guard.js";
import {
  withReplacedValueType,
  withStoredOmittedProperties,
} from "./omitted-properties.js";
import { resolveUpsertOrigin } from "./origin.js";
import {
  planRecoveryNotes,
  settlePendingPlanApplyJournals,
  withPlanRecoveryNotes,
} from "./plan-apply-journal.js";
import { assertPredicateArgumentVocabulary } from "./predicate-vocabulary-guard.js";
import { qualityWarnings } from "./quality-warnings.js";
import { quantityWarnings } from "./quantity-warnings.js";
import { reasonNotes } from "./reason-note.js";
import { assertReasonFieldsPlaced } from "./reason-placement.js";
import {
  existingRelationships,
  validateLiveRelationshipTargets,
  validateRelationshipSources,
  validateStrictLanePairing,
  validateSupersedesSourceHistory,
} from "./relationships.js";
import {
  type ServerInventoryEntry,
  assertStoredRequirementBoundary,
  withClaimSpans,
  withServerSemanticInventory,
  withStoredRequirementSemantics,
} from "./requirement-semantics.js";
import { MutationRollbackFailureError, MutationSaga } from "./saga.js";
import {
  siblingRequirements,
  siblingStepsText,
} from "./sibling-requirements.js";
import {
  readFileTimes,
  restoreFileTimes,
  writePendingSourceReceipt,
  writeSourceForUpsert,
} from "./source-authoring.js";
import {
  type StoredEntityLookup,
  storedEntityLookup,
} from "./stored-entity.js";
import { subjectLayerWarnings } from "./subject-warnings.js";
import { assertSupersededReasons } from "./supersede-reason.js";
import {
  type SymbolCompilerLockHandle,
  acquireSymbolCompilerLock,
  releaseSymbolCompilerLock,
} from "./symbol-compiler-lock.js";
import {
  SYMBOL_GRANULARITY_VIOLATION,
  validateSymbolGranularity,
} from "./symbol-granularity.js";
import { refreshSymbolCoordinatesForManifest } from "./symbol-refresh.js";
import type {
  RelationshipInput,
  StagedUpsertState,
  UpsertInput,
  UpsertPayload,
  ValidatedUpsert,
} from "./types.js";
import {
  type UncompiledAuthoredSource,
  assertAuthoredWriteCompiles,
  authoredEntityLookup,
  readUncompiledAuthoredSource,
} from "./uncompiled-source.js";
import {
  assertKeyShapes,
  isPartialSemanticInventory,
  malformedKeyFields,
  validateUpsertInput,
} from "./validation.js";
import {
  scenarioCoverageWarnings,
  symbolCoverageWarnings,
} from "./warnings.js";
import {
  type WorkspaceMutationLockHandle,
  acquireWorkspaceMutationLock,
  reclaimDeadSourceLockPolicy,
  releaseWorkspaceMutationLock,
} from "./workspace-mutation-lock.js";

function isBatchRequest(input: UpsertInput): boolean {
  return (
    input.plannedFacts !== undefined || input.removeRelationships !== undefined
  );
}

function requireProlog(context: OperationContext) {
  if (context.prolog === undefined) {
    throw new Error("Upsert operation requires a Prolog runtime");
  }
  return context.prolog;
}

function receiptRecords(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  return value.filter(
    (receipt): receipt is Readonly<Record<string, unknown>> =>
      receipt !== null &&
      typeof receipt === "object" &&
      !Array.isArray(receipt),
  );
}

function parseChangeKind(
  value: string | undefined,
): "created" | "updated" | null {
  const normalized = value?.trim().replace(/^['"]|['"]$/g, "");
  return normalized === "created" || normalized === "updated"
    ? normalized
    : null;
}

/**
 * The claim_key a written fact carries, derived from claim_text at
 * validation when the payload did not supply it, echoed so the writer
 * knows the grounding key without a kb_query.
 */
export function storedClaimKey(
  entity: Readonly<Record<string, unknown>>,
): { claimKey: string } | Record<string, never> {
  return entity.type === "fact" && typeof entity.claim_key === "string"
    ? { claimKey: entity.claim_key }
    : {};
}

/** The written result's semantic advisor receipt, omitted for a non-requirement. */
/**
 * A committed write reports the advisor's verdict, not its per-clause
 * analysis: the write already passed the inventory boundary, and the full
 * receipt is what kb_model mode analyze and kb_validate_upsert return.
 */
function advisorReceipt(
  receipt: SemanticAdvisorReceipt | null,
): { semanticAdvisor: SemanticAdvisorReceiptSummary } | Record<string, never> {
  return receipt === null
    ? {}
    : { semanticAdvisor: semanticAdvisorReceiptSummary(receipt) };
}

function fileHash(pathname: string): string | null {
  if (!existsSync(pathname)) return null;
  return createHash("sha256").update(readFileSync(pathname)).digest("hex");
}

/** A workspace file's path relative to the root, with forward slashes. */
function workspacePath(workspaceRoot: string, absolute: string): string {
  return path.relative(workspaceRoot, absolute).split(path.sep).join("/");
}

function textHash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function assertRelationshipShardContained(
  workspaceRoot: string,
  shardPath: string,
): void {
  const root = path.resolve(workspaceRoot);
  const relationshipRoot = path.resolve(root, ".kb", "relationships");
  const absolute = path.resolve(shardPath);
  if (!absolute.startsWith(`${relationshipRoot}${path.sep}`)) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `Relationship shard escapes the canonical workspace lane: ${shardPath}`,
    );
  }
  // The shard lies inside the lane, so it can never be the root itself.
  const realRoot = canonicalFilesystemPath(root);
  const real = canonicalFilesystemPath(absolute);
  if (!real.startsWith(`${realRoot}${path.sep}`)) {
    throw new OperationError(
      "SOURCE_PATH_INVALID",
      `Relationship shard follows a symlink outside the workspace: ${shardPath}`,
    );
  }
}

function restoreRelationshipShard(
  shardPath: string,
  before: string | null,
  expectedAfterHash: string | null,
  beforeTimes: ReturnType<typeof readFileTimes> = null,
): void {
  // Compare before restore: a concurrent writer may have replaced the shard
  // after our append. Never clobber newer bytes; the next check/sync reports
  // any canonical source path that needs reconciliation.
  if (expectedAfterHash !== null) {
    let currentHash: string | null = null;
    try {
      currentHash = fileHash(shardPath);
    } catch {
      // An unreadable shard does not hold the bytes this write published.
    }
    if (currentHash !== expectedAfterHash) {
      console.warn(
        `Skipped relationship shard rollback for ${path.relative(process.cwd(), shardPath)}: shard changed after the Kibi write.`,
      );
      return;
    }
  }
  if (before === null) {
    try {
      unlinkSync(shardPath);
    } catch {
      // The file may already be absent after an interrupted atomic replace.
    }
    return;
  }
  writeFileSync(shardPath, before);
  // Freshness compares file times with the compiled snapshot; a restored
  // shard with a new time would read as a newer source after a refusal.
  restoreFileTimes(shardPath, beforeTimes);
}

/** Test fields the stored receipts were recorded against. */
const RECEIPT_BOUND_FIELDS = [
  "verification_scope",
  "verification_perspective",
] as const;

/**
 * Check a test write against the stored proof receipt history, which is
 * append-only. An update that omits `proof_receipts` keeps the stored history
 * (an update keeps every property it leaves out): the stored receipts are
 * returned for the write to carry, with the verification scope and
 * perspective they were recorded against. Undefined when there is nothing to
 * carry.
 */
export async function validateAppendOnlyProofReceipts(
  entity: Readonly<Record<string, unknown>>,
  context: OperationContext,
  staged?: StagedUpsertState,
): Promise<Readonly<Record<string, unknown>> | undefined> {
  if (entity.type !== "test") return undefined;
  // An earlier plan step that writes the same test is the history this
  // write must extend.
  const planned = staged?.entities.get(String(entity.id));
  const existing =
    planned !== undefined
      ? planned.type === "test"
        ? planned
        : undefined
      : (
          await loadEntities(requireProlog(context), {
            id: String(entity.id),
            type: "test",
          })
        )[0];
  const previous = receiptRecords(existing?.proof_receipts);
  if (!previous || previous.length === 0) return undefined;
  if (entity.proof_receipts === undefined) {
    // The receipts bind the test's verification scope, so it travels too.
    const stored = existing as Readonly<Record<string, unknown>>;
    return {
      proof_receipts: previous,
      ...Object.fromEntries(
        RECEIPT_BOUND_FIELDS.filter(
          (field) => entity[field] === undefined && stored[field] !== undefined,
        ).map((field) => [field, stored[field]]),
      ),
    };
  }
  const next = receiptRecords(entity.proof_receipts);
  const errors = appendOnlyProofReceiptHistoryErrors(previous, next);
  if (errors.length > 0) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: ${errors.join("; ")}`,
    );
  }
  return undefined;
}

export async function effectiveRelationships(
  input: UpsertInput,
  entity: Readonly<Record<string, unknown>>,
  relationships: readonly RelationshipInput[],
  context: OperationContext,
  staged?: StagedUpsertState,
  lookup?: StoredEntityLookup,
): Promise<readonly RelationshipInput[]> {
  const prolog = requireProlog(context);
  // Relationships an earlier plan step adds from this entity will exist when
  // this upsert runs.
  const plannedOwn =
    staged?.relationships.filter(
      (relationship) => relationship.from === input.id,
    ) ?? [];
  const resolved = lookup ?? storedEntityLookup(prolog, input.id, input.type);
  const exists = await resolved.exists();
  if (!exists && plannedOwn.length === 0) return relationships;
  try {
    const current = exists
      ? (
          resolved.relationships ??
          (await existingRelationships(prolog, String(entity.id)))
        )
          // An upsert owns only relationships whose source is the upserted
          // entity. Incoming relationships must not be copied into its
          // validation or canonical source projection.
          .filter((relationship) => relationship.from === input.id)
      : [];
    const merged = new Map<string, RelationshipInput>();
    for (const relationship of [...current, ...plannedOwn, ...relationships]) {
      const key = `${String(relationship.type)}\u0000${String(relationship.from)}\u0000${String(relationship.to)}`;
      // The explicit input wins so any supplied metadata is retained.
      merged.set(key, relationship);
    }
    return [...merged.values()];
  } catch (error) {
    if (error instanceof Error) return relationships;
    throw error;
  }
}

/**
 * Re-extract one complete canonical symbol entity from the authored manifest
 * plus the freshly published generated coordinate artifact. Source-first
 * commits must match exactly what the next sync would compile, instead of
 * hand-merging generated fields into the caller's partial payload.
 */
function reextractCanonicalSymbolEntity(
  symbolId: string,
  authoredRelativePath: string,
  workspaceRoot: string,
): Record<string, unknown> | null {
  const absoluteManifest = path.resolve(workspaceRoot, authoredRelativePath);
  let records: ReturnType<typeof readManifestWithCoordinateOverlay>;
  try {
    records = readManifestWithCoordinateOverlay(absoluteManifest);
  } catch (error) {
    throw new Error(
      `Canonical symbol manifest ${authoredRelativePath} could not be compiled after coordinate refresh: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const mine = records.find((candidate) => candidate.id === symbolId);
  if (mine === undefined) return null;
  const [result] = extractManifestSymbolRecords([mine], absoluteManifest);
  if (result === undefined) return null;
  return {
    ...(result.entity as unknown as Record<string, unknown>),
    ...(result.sourceFile === undefined
      ? {}
      : { sourceFile: result.sourceFile }),
  };
}

export type UpsertValidationOptions = Readonly<{
  /** Skip the append-only receipt check (kibi proof prune only). */
  readonly allowReceiptsPrune?: boolean;
  /**
   * What earlier steps of the same plan will have written when this upsert
   * runs. Entities and relationships they create count as present.
   */
  readonly staged?: StagedUpsertState;
}>;

/**
 * The semantic advisor result an upsert reports; no receipt for an entity
 * whose ledger ingestion does not check.
 */
export type UpsertSemanticAnalysis = Readonly<{
  readonly receipt: SemanticAdvisorReceipt | null;
  readonly warnings: readonly string[];
}>;

/**
 * The semantic advisor analyses requirement prose, and the prose of an ADR
 * that carries a ledger: its propositions, claim keys and inventory contract
 * describe those. Any other entity has no
 * prose inventory, so analysing its title (the fallback prose) would report
 * claim keys nothing declares, for example a fact whose claim_key derives
 * from claim_text. Its upsert carries no receipt.
 */
export function analyzeUpsertSemantics(
  payload: UpsertInput & {
    readonly relationships: readonly RelationshipInput[];
  },
): UpsertSemanticAnalysis {
  if (!underInventoryBoundary(payload.type, payload.properties ?? {}))
    return { receipt: null, warnings: [] };
  const semantic = analyzeSemanticAdvisorInput({ payload });
  assertSemanticInventoryBoundary(
    payload,
    payload.relationships,
    semantic.receipt,
  );
  // The advisor's warnings guide a requirement towards the logic checks; an
  // ADR states no requirement to make checkable.
  return payload.type === "adr" ? { ...semantic, warnings: [] } : semantic;
}

export type UpsertValidation = Readonly<{
  readonly validated: ValidatedUpsert;
  /**
   * The authored file the write merges into although the store does not
   * hold the entity; absent for an ordinary create or update.
   */
  readonly uncompiledSource?: UncompiledAuthoredSource;
  /** The upsert's relationships merged with the entity's existing ones. */
  readonly relationships: readonly RelationshipInput[];
  readonly semantic: UpsertSemanticAnalysis;
  /** The inventory contract the server filled in for a requirement sent without one. */
  readonly inventoryApplied?: readonly ServerInventoryEntry[];
  /** The values Kibi filled in or replaced because it computes them itself. */
  readonly derivedFields?: readonly DerivedFieldReport[];
}>;

/**
 * Whether a requirement write sends semantic_inventory entries in the
 * partial shape ({claim_key, status, subjects}), so Kibi derives the rest of
 * the inventory from the prose. The payload is the one without the contract
 * fields (withoutDerivedContract strips them before), so only the entries
 * decide.
 */
function sendsPartialInventory(payload: UpsertInput): boolean {
  if (!statesClaims(payload.type)) return false;
  return isPartialSemanticInventory(payload.properties?.semantic_inventory);
}

/**
 * Schema validation of a write as sent. Partial inventory entries are not
 * yet entity fields: the rest of the write is validated, and the entity is
 * validated whole once Kibi has filled the inventory in.
 */
function validateSent(
  input: UpsertInput,
  now: Date,
  partialInventory: boolean,
  sent: UpsertInput = input,
  stored?: Readonly<Record<string, unknown>> | null,
): ValidatedUpsert {
  const carried = carriedProperties(input, sent, stored);
  if (!partialInventory) return validateUpsertInput(input, now, carried);
  const { semantic_inventory: _entries, ...properties } =
    input.properties ?? {};
  return validateUpsertInput({ ...input, properties }, now, carried);
}

/** The properties that name files and are judged only when they change. */
const PATH_PROPERTIES = ["sourceFile", "proof_contract", "proof_bindings"];

/** Whether the payload sends a path the validation judges: a symbol's file, a test's proof files. */
function namesPaths(payload: UpsertInput): boolean {
  const properties = payload.properties ?? {};
  return payload.type === "symbol"
    ? properties.sourceFile !== undefined
    : properties.proof_contract !== undefined ||
        properties.proof_bindings !== undefined;
}

/**
 * The properties `input` has that the call as `sent` did not send, and the
 * path properties it sent with the value the entity already stores: a write
 * that projects the stored entity (a proof receipt, a prune) sends its stored
 * paths back as they are, and they are carried, not judged.
 */
function carriedProperties(
  input: UpsertInput,
  sent: UpsertInput,
  stored?: Readonly<Record<string, unknown>> | null,
): ReadonlySet<string> {
  const unchanged = (key: string) =>
    PATH_PROPERTIES.includes(key) &&
    stored !== undefined &&
    stored !== null &&
    // rationale: asked only for a key the write sent, so its properties exist.
    // Stryker disable next-line OptionalChaining
    isDeepStrictEqual(sent.properties?.[key], stored[key]);
  return new Set(
    Object.keys(input.properties ?? {}).filter(
      (key) => sent.properties?.[key] === undefined || unchanged(key),
    ),
  );
}

/**
 * The complete validation an upsert passes before its first write: schema,
 * append-only proof receipts, relationship sources, symbol granularity,
 * strict-lane pairing, live relationship targets, supersedes direction,
 * proposition-complete ingestion, logical grounding claim keys and predicate
 * argument vocabulary. executeUpsert runs it for every write, and
 * kb_apply_plan runs it for every plan step before the plan's first write,
 * passing the earlier steps' writes as `staged`.
 */
export async function validateUpsertForCommit(
  sentPayload: UpsertInput,
  context: OperationContext,
  options: UpsertValidationOptions = {},
): Promise<UpsertValidation> {
  // A plan's steps reach the store only through here.
  assertNoCredentialValue(sentPayload);
  const prolog = requireProlog(context);
  const staged = options.staged;
  // Values Kibi computes from the entity are never judged as sent: the
  // inventory contract fields are derived from the prose, fact keys
  // (`claim_key`, `canonical_key`) from their inputs, and an update inherits
  // the stored title and status it leaves out.
  const withoutContract = withoutDerivedContract(sentPayload);
  const derivedFact = withDerivedFactFields(withoutContract.input);
  let lookup = storedEntityLookup(prolog, sentPayload.id, sentPayload.type);
  const inherited = await inheritStoredIdentity(
    derivedFact.input,
    context,
    lookup,
    staged,
  );
  const spanned = await withClaimSpans(
    inherited.input,
    async () => staged?.entities.get(sentPayload.id) ?? (await lookup.entity()),
  );
  const payload = spanned.input;
  // The payload must be valid on its own before the store is read.
  const partialInventory = sendsPartialInventory(payload);
  // A path the payload sends as the entity stores it is not judged again, so
  // the store is read first when the payload names one.
  const storedPaths = namesPaths(payload)
    ? (staged?.entities.get(payload.id) ?? (await lookup.entity()))
    : undefined;
  const checked = validateSent(
    payload,
    context.clock(),
    partialInventory,
    payload,
    storedPaths,
  );
  validateRelationshipSources(payload.id, checked.relationships);
  if (malformedKeyFields(payload.properties).length > 0) {
    assertKeyShapes(
      payload.properties,
      staged?.entities.get(payload.id) ?? (await lookup.entity()),
    );
  }
  // A payload that names its source file is judged on the payload and that
  // file alone, before the store is read. The stored symbol can only add a
  // granularity reason, so a refusal stands when the payload sets one itself;
  // when it leaves the reason out, the stored symbol is consulted below.
  let judgeStored = false;
  try {
    await validateSymbolGranularity(
      checked.entity,
      checked.relationships,
      context,
    );
  } catch (error) {
    if (
      !(
        error instanceof InputError &&
        error.code === SYMBOL_GRANULARITY_VIOLATION &&
        checked.entity.granularity_reason === undefined
      )
    )
      throw error;
    judgeStored = true;
  }
  // One read of the entity this upsert replaces, shared by the ledger merge
  // and the stored origin below.
  // An entity missing from the store whose authored file exists (one sync
  // could not extract, or one written since the last sync) is an update of
  // that file, not a create: the writer merges into it. Judge the write
  // against the file's own state so every stored-state check applies.
  const uncompiledSource =
    staged?.entities.has(payload.id) === true || (await lookup.exists())
      ? null
      : await readUncompiledAuthoredSource(context, payload);
  if (uncompiledSource !== null)
    lookup = authoredEntityLookup(uncompiledSource);
  // An update keeps what it leaves out (sourceFile, role and reason of a
  // stored symbol): judge the symbol as it will be stored, so a coarse link is
  // refused here rather than later by the staged gate.
  if (checked.entity.sourceFile === undefined || judgeStored)
    await validateSymbolGranularity(
      checked.entity,
      checked.relationships,
      context,
      async () => staged?.entities.get(payload.id) ?? (await lookup.entity()),
    );
  const withSemantics = await withStoredRequirementSemantics(
    payload,
    prolog,
    staged,
    lookup,
  );
  // A typed value of another type than the stored one brings its value_type.
  const retyped = await withReplacedValueType(withSemantics, lookup, staged);
  // An uncompiled file is judged as the writer will patch it (below), so only
  // a compiled entity lends its omitted properties to the stored write.
  let input =
    uncompiledSource === null
      ? await withStoredOmittedProperties(retyped.input, lookup, staged)
      : retyped.input;
  let validated =
    input === payload
      ? checked
      : validateSent(
          input,
          context.clock(),
          partialInventory,
          payload,
          storedPaths,
        );
  if (uncompiledSource !== null)
    lookup = {
      ...lookup,
      relationships: assertAuthoredWriteCompiles(
        uncompiledSource,
        input,
        validated.entity,
      ),
    };
  if (options.allowReceiptsPrune !== true) {
    const kept = await validateAppendOnlyProofReceipts(
      validated.entity,
      context,
      staged,
    );
    if (kept !== undefined) {
      input = {
        ...input,
        properties: { ...input.properties, ...kept },
      };
      validated = validateSent(
        input,
        context.clock(),
        partialInventory,
        payload,
        storedPaths,
      );
    }
  }
  const relationships = await effectiveRelationships(
    input,
    validated.entity,
    validated.relationships,
    context,
    staged,
    lookup,
  );
  await validateStrictLanePairing(prolog, validated.relationships, staged);
  await validateLiveRelationshipTargets(
    prolog,
    validated.entity,
    validated.relationships,
    staged,
  );
  await validateSupersedesSourceHistory(
    prolog,
    validated.entity,
    validated.relationships,
    context.workspaceRoot,
    undefined,
    staged,
  );
  const boundary = async (candidate: UpsertInput) => {
    const analysis = analyzeUpsertSemantics({ ...candidate, relationships });
    await assertStoredRequirementBoundary(
      candidate,
      relationships,
      prolog,
      staged,
      lookup,
    );
    return analysis;
  };
  let semantic!: UpsertSemanticAnalysis;
  let inventoryApplied: readonly ServerInventoryEntry[] | undefined;
  let refusal: KbRejection | undefined;
  try {
    semantic = await boundary(input);
  } catch (error) {
    // A requirement the boundary refuses because it was sent without its
    // inventory contract gets the one the advisor derives for its prose, and
    // is judged again as if it had been sent: a write the boundary accepts
    // (legacy prose kept as it was) is never filled in, and a contract sent
    // in any part is judged exactly as sent.
    // The store reads behind the boundary are cached, so any other refusal
    // recurs unchanged when the filled-in write is judged again, and a write
    // the server does not fill is refused again as is; these checks only
    // spare that work.
    if (
      // rationale: cached store reads make the retry refuse the same way.
      // Stryker disable next-line ConditionalExpression,LogicalOperator
      !(error instanceof KbRejection) ||
      // rationale: cached store reads make the retry refuse the same way.
      // Stryker disable next-line ConditionalExpression
      error.code !== "INCOMPLETE_PROPOSITIONS"
    )
      throw error;
    refusal = error;
  }
  // Partial entries are never a ledger on their own: they are completed from
  // the prose even when the boundary let them through (a title with no claim
  // of its own over a stored semantic_text).
  if (refusal !== undefined || partialInventory) {
    const server = await withServerSemanticInventory(
      payload,
      input,
      relationships,
      prolog,
      staged,
      lookup,
    );
    if (server.applied !== undefined) {
      input = server.input;
      validated = validateUpsertInput(
        input,
        context.clock(),
        carriedProperties(input, payload, storedPaths),
      );
      semantic = await boundary(input);
      inventoryApplied = server.applied;
    } else if (refusal !== undefined) {
      // rationale: an unfilled write is refused again as is when re-judged.
      throw refusal;
    }
  }
  // Partial entries Kibi did not complete are judged as the entity they are.
  if (partialInventory && inventoryApplied === undefined)
    validated = validateUpsertInput(
      input,
      context.clock(),
      carriedProperties(input, payload, storedPaths),
    );
  await assertLogicalGroundingClaimKeys(
    prolog,
    { ...input, relationships },
    relationships,
    staged,
  );
  await assertPredicateArgumentVocabulary(prolog, validated.entity, staged);
  await assertFirmDecisionUnchanged(payload, context.workspaceRoot, lookup);
  await assertRequiredEvidenceFitsLevel(
    payload,
    context.workspaceRoot,
    readKibiLevel(context.workspaceRoot).level,
    lookup,
  );
  // The origin the write records is added last: none of the checks above
  // reads it, and a rejected payload never pays for the stored-origin read.
  const recorded = await resolveUpsertOrigin(
    input,
    prolog,
    context.clock(),
    staged,
    lookup,
  );
  const decided = await resolveUpsertFirmness(recorded, staged, lookup);
  const derivedFields = [
    ...derivedFact.derived,
    ...[...spanned.filled, ...retyped.filled].map((field) => ({
      field,
      action: "filled" as const,
    })),
    ...derivedFieldReport(
      withoutContract.sent,
      input.properties ?? {},
      inherited.filled,
      inventoryApplied !== undefined,
    ),
  ];
  return {
    validated:
      decided === input
        ? validated
        : validateUpsertInput(
            decided,
            context.clock(),
            carriedProperties(decided, payload, storedPaths),
          ),
    relationships,
    semantic,
    ...(inventoryApplied !== undefined ? { inventoryApplied } : {}),
    ...(derivedFields.length > 0 ? { derivedFields } : {}),
    ...(uncompiledSource !== null ? { uncompiledSource } : {}),
  };
}

/** The refusal of a firm decision that names no human words. */
export const FIRM_REF_ISSUE = {
  rule: "firm_origin_ref_missing",
  field: "properties.origin.ref",
} as const;

/**
 * The firmness a requirement or ADR write records. An update that omits
 * `firmness` keeps the stored value, so the compiled entity matches the
 * authored front matter. A decision left firm must name the human words it
 * rests on, so an agent cannot promote its own choice: it is judged as it
 * will be written, with the origin this write records and the stored
 * `approval_ref` when the write omits one. kb_check enforces the same rule on
 * authored sources.
 */
async function resolveUpsertFirmness(
  input: UpsertInput,
  staged: StagedUpsertState | undefined,
  lookup: StoredEntityLookup,
): Promise<UpsertInput> {
  if (!carriesFirmness(input.type)) return input;
  const properties = input.properties as Record<string, unknown>;
  if (properties.firmness !== undefined && properties.firmness !== "firm")
    return input;
  const stored =
    properties.firmness === undefined || properties.approval_ref === undefined
      ? (staged?.entities.get(input.id) ?? (await lookup.entity()) ?? undefined)
      : undefined;
  const firmness = properties.firmness ?? stored?.firmness;
  if (!isFirmness(firmness) || firmness === DEFAULT_FIRMNESS) return input;
  if (
    firmness === "firm" &&
    firmnessRef({
      type: input.type,
      origin: properties.origin,
      approval_ref: properties.approval_ref ?? stored?.approval_ref,
    }) === undefined
  ) {
    throw new KbRejection(
      "ENTITY_VALIDATION_FAILED",
      `Entity validation failed: firmness: firm needs origin.ref${input.type === "req" ? " (or approval_ref)" : ""} pointing at the human words that state the rule; use firmness: default for a delegated or agent choice`,
      [FIRM_REF_ISSUE],
    );
  }
  return properties.firmness === firmness
    ? input
    : ({
        ...input,
        properties: { ...input.properties, firmness },
      } as UpsertInput);
}

export type UpsertExecutionOptions = Readonly<{
  /**
   * Internal escape hatch for proof-receipt ingest: when provided, the
   * authored document is written with exactly these bytes instead of the
   * canonical re-render. Receipt appends must not canonicalize unrelated
   * frontmatter — a mid-campaign reformat would change the workspace
   * snapshot hash and make every later `kibi prove` integration refuse.
   */
  readonly sourceDocumentOverride?: string;
  /**
   * Internal escape hatch for `kibi proof prune`: the prune maintenance
   * command deliberately shrinks a test's receipt history to its newest
   * entries. Everything else keeps the append-only invariant fail-closed.
   */
  readonly allowReceiptsPrune?: boolean;
  /**
   * Prepare source and validation, then return the commit payload without
   * talking to Prolog. Proof ingest batches those payloads into one
   * transaction.
   */
  readonly deferCompiledCommit?: boolean;
}>;

/**
 * Whether a source-first upsert publishes an authored document, and the
 * stored entity it updates (undefined for a create). Null when the write
 * touches no document: no filesystem, a compiled-only runtime, or an
 * existing entity whose runtime source (mcp://, test://, etc.) has no
 * tracked document and the caller names none. A new entity always gets a
 * document in a filesystem-capable runtime: writeSourceForUpsert emits the
 * typed DOCUMENT_PATH_REQUIRED request when configuration has zero or
 * multiple writable targets, rather than silently creating compiled-only
 * state. The write and its dry run share this decision.
 */
export async function sourceWriteScope(
  input: UpsertInput,
  context: OperationContext,
): Promise<{
  readonly existing: Readonly<Record<string, unknown>> | undefined;
} | null> {
  if (
    context.fs === undefined ||
    context.sourceFirst === false ||
    context.prolog === undefined
  )
    return null;
  const existing = (
    await loadEntities(context.prolog, { id: input.id, type: input.type })
  )[0];
  const existingSource =
    typeof existing?.source === "string" ? existing.source : undefined;
  if (
    input.document !== undefined ||
    existingSource?.match(/\.(?:md|mdx|ya?ml|json)$/i) ||
    existing === undefined
  )
    return { existing };
  return null;
}

/**
 * A dry run is the former kb_validate_upsert preflight on the kb_upsert
 * surface: the same validation and semantic advisor receipt, no KB or
 * workspace write, and both write effects reported as skipped.
 */
async function dryRunUpsert(
  input: UpsertInput,
  context: OperationContext,
): Promise<OperationResult<UpsertPayload>> {
  const { dryRun: _dryRun, ...payload } = input;
  const { executeValidateUpsert } = await import("./validate-upsert.js");
  const result = await executeValidateUpsert(payload, context);
  return {
    content: result.content,
    structuredContent: {
      ...result.structuredContent,
      dryRun: true,
      skippedEffects: ["kb-write", "workspace-write"],
    } as unknown as UpsertPayload,
  };
}

/** A dry run of a write Kibi refuses before validation: the preview that says so. */
export function refusedDryRun(
  error: KbRejection,
): OperationResult<UpsertPayload> {
  return {
    content: [
      {
        type: "text",
        text: `kb_validate_upsert: payload is invalid. ${error.message}`,
      },
    ],
    structuredContent: {
      valid: false,
      errors: [error.message],
      warnings: [],
      semanticAdvisor: null,
      normalizedPreview: null,
      errorCode: error.code,
      rejection: { code: error.code, issues: error.issues },
      dryRun: true,
      skippedEffects: ["kb-write", "workspace-write"],
    } as unknown as UpsertPayload,
  };
}

/**
 * The requirements kb_search puts closest to a statement, best first. More
 * than are shown, since the write itself and replaced rules are left out.
 */
async function similarRequirements(
  statement: string,
  context: OperationContext,
): Promise<string[]> {
  const found = await executeSearch(
    { query: statement, type: "req", limit: 8, answer: false },
    context,
  );
  return (found.structuredContent?.results ?? []).map((row) =>
    String((row as { entity?: { id?: unknown } }).entity?.id ?? ""),
  );
}

export async function executeUpsert(
  requested: UpsertInput,
  context: OperationContext,
  options: UpsertExecutionOptions = {},
): Promise<OperationResult<UpsertPayload>> {
  // What a superseded requirement rests on stays with the one that replaces
  // it, so the write is completed before it is validated or previewed.
  let carried: Awaited<ReturnType<typeof carrySupersededAssumptions>>;
  try {
    // Before anything reads the payload, so no later answer repeats a secret.
    assertCallHoldsNoSecret(
      "kb_upsert",
      requested as unknown as Record<string, unknown>,
    );
    // A reason sent inside properties is a placement error, not a missing one.
    assertReasonFieldsPlaced(requested as unknown as Record<string, unknown>);
    // The reason of what it replaces is carried or dropped first: the
    // assumptions below are completed from the same superseded records.
    const reasonNotes =
      context.prolog === undefined
        ? undefined
        : await assertSupersededReasons(requested, {
            prolog: context.prolog,
            workspaceRoot: context.workspaceRoot,
          });
    carried = await carrySupersededAssumptions(requested, context.prolog);
    if (reasonNotes !== undefined)
      carried = { ...carried, notes: [...reasonNotes, ...carried.notes] };
  } catch (error) {
    if (requested.dryRun === true && error instanceof KbRejection)
      return refusedDryRun(error);
    throw error;
  }
  const input = carried.input;
  if (input.dryRun === true) return dryRunUpsert(input, context);
  // plannedFacts and removeRelationships make the write one atomic batch.
  const batchModule = isBatchRequest(input)
    ? await import("./batch-upsert.js")
    : undefined;
  batchModule?.assertBatchPayload(input);
  const branchAttachment =
    context.branchAttachment ?? resolveBranchAttachment(context.workspaceRoot);
  if ("error" in branchAttachment) {
    throw new Error(`Unable to resolve KB branch: ${branchAttachment.error}`);
  }
  if (
    branchAttachment.migrationRequired &&
    (context.branchAttachment !== undefined || context.fs !== undefined)
  ) {
    throw new KbRejection(
      "LEGACY_BRANCH_STORAGE",
      `Upsert blocked: KB is attached through legacy branch storage (${branchAttachment.gitBranch} -> ${branchAttachment.kbBranch}). Run 'kibi branch migrate --from ${branchAttachment.kbBranch} --to ${branchAttachment.gitBranch}' to preview it, then add '--apply --approval-hash <hash>' first.`,
    );
  }
  const prolog = requireProlog(context);
  // Declared compensation list for the multi-surface mutation. Steps register
  // as they succeed (authored source -> relationship shards -> coordinates);
  // a failure rolls them back in reverse under the symbol compiler lock, and
  // the compiled commit marks the point of no return.
  const saga = new MutationSaga();
  let sourceWrite: Awaited<ReturnType<typeof writeSourceForUpsert>> = null;
  let commitEntity: Readonly<Record<string, unknown>> | undefined;
  // The entity before this write, when the source-first scope read it.
  let priorEntity: Readonly<Record<string, unknown>> | undefined;
  let priorEntityRead = false;
  let relationshipCount = 0;
  let changeKind: "created" | "updated" | null = null;
  let semanticAdvisor: SemanticAdvisorReceipt | null = null;
  let compilerLock: SymbolCompilerLockHandle | undefined;
  let sourceMutationLock: WorkspaceMutationLockHandle | undefined;
  let operationFailure: { readonly error: unknown } | undefined;
  const relationshipShardBefore = new Map<string, string | null>();
  const relationshipShardBeforeTimes = new Map<
    string,
    ReturnType<typeof readFileTimes>
  >();
  const relationshipShardAfterHash = new Map<string, string | null>();
  let planRecoveryWarnings: string[] = [];
  const holdsSymbolCompilerLock =
    input.type === "symbol" &&
    context.fs !== undefined &&
    context.sourceFirst !== false;
  const holdsSourceMutationLock =
    context.fs !== undefined &&
    context.sourceFirst !== false &&
    context.sourceMutationLockHeld !== true;
  try {
    if (holdsSourceMutationLock) {
      sourceMutationLock = await acquireWorkspaceMutationLock(
        context.workspaceRoot,
        reclaimDeadSourceLockPolicy(context.workspaceRoot),
      );
      // An interrupted kb_apply_plan left a journal: complete or roll it back
      // before this write reads or changes the files the journal guards.
      planRecoveryWarnings = planRecoveryNotes(
        await settlePendingPlanApplyJournals(
          { ...context, branchAttachment },
          { prolog: async () => prolog },
        ),
      );
      if (sourceMutationLock.reclaimed?.length) {
        const pids = sourceMutationLock.reclaimed.map((r) => r.pid).join(", ");
        planRecoveryWarnings.push(
          `Reclaimed stale source-authoring lock from dead pid(s): ${pids}.`,
        );
      }
    }
    if (holdsSymbolCompilerLock) {
      // Symbol source publication, coordinate refresh, canonical
      // re-extraction, and the RDF commit form one read-modify-write cycle.
      // Serialize the whole cycle so concurrent full refreshes or sibling
      // upserts cannot lose updates.
      compilerLock = await acquireSymbolCompilerLock(context.workspaceRoot);
    }
    // The planned facts are validated in order, each against the store plus
    // the facts before it, and staged under the payload's own validation.
    const facts =
      (await batchModule?.stagePlannedFacts(input, context)) ?? null;
    const {
      validated,
      relationships,
      semantic,
      uncompiledSource,
      inventoryApplied,
      derivedFields,
    } = await validateUpsertForCommit(input, context, {
      allowReceiptsPrune: options.allowReceiptsPrune === true,
      ...(facts === null ? {} : { staged: facts.staged }),
    });
    // What Kibi computed for the payload and for each planned fact.
    const reportedFields = [
      ...(derivedFields ?? []),
      ...(facts?.derived ?? []),
    ];
    const addedRelationships = [
      ...validated.relationships,
      ...(facts?.steps ?? []).flatMap((step) => step.relationships),
    ];
    const plannedRemoval =
      (await batchModule?.planBatchRemovals(
        input,
        context,
        addedRelationships,
      )) ?? null;
    if (batchModule !== undefined) {
      // One contradiction preview over the facts, the payload and the
      // removals together, before the first write: a conflict between them
      // refuses the batch with nothing written.
      await batchModule.previewBatchContradictions(
        prolog,
        input,
        validated.entity,
        validated.relationships,
        facts,
        plannedRemoval,
      );
    }
    relationshipCount = validated.relationships.length;
    semanticAdvisor = semantic.receipt;
    const sourceScope = await sourceWriteScope(input, context);
    // Which requires_property links a requirement write adds is known only
    // before the write, so its quantity warnings are read now.
    const requirementQuantityWarnings =
      input.type === "req"
        ? quantityWarnings({
            type: input.type,
            id: input.id,
            entity: validated.entity,
            relationships: validated.relationships,
            workspaceRoot: context.workspaceRoot,
          })
        : undefined;
    // The planned facts are published ahead of the payload; each step
    // registers its own rollback, so a later refusal restores every file.
    const factEntities: Record<string, unknown>[] = [];
    const factReceipts: NonNullable<UpsertPayload["sourceWrites"]>[number][] =
      [];
    for (const step of facts?.steps ?? []) {
      const scope = await sourceWriteScope(step.input, context);
      let entity: Record<string, unknown> = { ...step.entity };
      if (scope !== null) {
        const written = await writeSourceForUpsert(
          step.input,
          step.entity,
          scope.existing,
          context,
        );
        if (written !== null) {
          saga.add({
            name: "authored-source",
            rollback: () => written.rollback(),
            onError: "capture",
          });
          entity = { ...step.entity, source: written.receipt.path };
          factReceipts.push(written.receipt);
        }
      }
      factEntities.push(entity);
    }
    if (sourceScope !== null) {
      priorEntity = sourceScope.existing;
      priorEntityRead = true;
      sourceWrite = await writeSourceForUpsert(
        input,
        validated.entity,
        sourceScope.existing,
        context,
        options.sourceDocumentOverride,
      );
      if (sourceWrite !== null) {
        const sourceStep = sourceWrite;
        saga.add({
          name: "authored-source",
          rollback: () => sourceStep.rollback(),
          onError: "capture",
        });
        // The authored path is the entity's canonical identity. Runtime
        // transport provenance (mcp://...) must never survive a source-first
        // write or a later delete/sync cycle.
        commitEntity = {
          ...validated.entity,
          source: sourceWrite.receipt.path,
        };
      }
    }

    // Relationship shards are canonical source artifacts. Patch them before
    // the compiled transaction so a failed commit can restore exact bytes and
    // a successful commit never leaves a compiled-only relationship behind.
    if (context.fs !== undefined) {
      // Register the rollback before appending so a failure on any shard (for
      // example the second write of a multi-shard batch) unwinds the shards
      // that were already appended.
      saga.add({
        // rationale: a swallow-policy step's name never surfaces.
        // Stryker disable next-line StringLiteral
        name: "relationship-shards",
        rollback: () => {
          for (const [shardPath, before] of relationshipShardBefore) {
            restoreRelationshipShard(
              shardPath,
              before,
              relationshipShardAfterHash.get(shardPath) ?? null,
              relationshipShardBeforeTimes.get(shardPath) ?? null,
            );
          }
        },
      });
      const shardOwners = [
        { id: input.id, relationships: validated.relationships },
        ...(facts?.steps ?? []).map((step) => ({
          id: step.input.id,
          relationships: step.relationships,
        })),
      ];
      for (const { id: ownerId, relationships: owned } of shardOwners)
        for (const relationship of owned) {
          const type =
            typeof relationship.type === "string" ? relationship.type : "";
          const from =
            typeof relationship.from === "string" ? relationship.from : ownerId;
          const to = typeof relationship.to === "string" ? relationship.to : "";
          if (!type || !from || !to) continue;
          const shardPath = computeShardPath(
            path.join(context.workspaceRoot, ".kb"),
            from,
          );
          assertRelationshipShardContained(context.workspaceRoot, shardPath);
          if (!relationshipShardBefore.has(shardPath)) {
            relationshipShardBefore.set(
              shardPath,
              existsSync(shardPath) ? readFileSync(shardPath).toString() : null,
            );
            relationshipShardBeforeTimes.set(
              shardPath,
              readFileTimes(shardPath),
            );
          }
          appendRelationship(path.join(context.workspaceRoot, ".kb"), {
            type,
            from,
            to,
            created_at: context.clock().toISOString(),
            created_by: "kibi/upsert",
            source: "mcp://kibi/upsert",
          });
          relationshipShardAfterHash.set(shardPath, fileHash(shardPath));
        }
    }

    // The removals patch the relationship shards and the authored documents
    // that declare the edges, read again now that this write's own files are
    // published. They register their rollback like every other file.
    let removalFiles:
      | Awaited<
          ReturnType<
            typeof import("./delete.js").publishRelationshipRemovalFiles
          >
        >
      | undefined;
    let retractions: RelationshipInput[] = [];
    if (plannedRemoval !== null) {
      // A removal is planned only by a batch: the module is already loaded.
      const batch = await import("./batch-upsert.js");
      const current =
        context.fs === undefined
          ? plannedRemoval
          : ((await batch.planBatchRemovals(
              input,
              context,
              addedRelationships,
            )) ?? plannedRemoval);
      retractions = batch.retractedEdges(current);
      if (context.fs !== undefined) {
        const { publishRelationshipRemovalFiles } = await import("./delete.js");
        const published = await publishRelationshipRemovalFiles(
          current,
          context,
        );
        removalFiles = published;
        saga.add({
          name: "relationship-removal",
          rollback: () => published.rollback(),
          onError: "capture",
        });
      }
    }

    // Coordinates are generated compiler state owned by
    // `.kb/symbol-coordinates.yaml`. Refresh the target's generated record
    // from current extraction (we hold the symbol compiler lock), then commit
    // the complete canonical entity the next sync would compile. Failures
    // abort before the RDF transaction so source and shard rollbacks keep all
    // surfaces consistent; stale coordinates are never reused as a fallback.
    // A symbol Kibi cannot place in its source file is linked to no code:
    // say so at write time, not only in a later sync's output.
    const coordinateWarnings: string[] = [];
    if (
      input.type === "symbol" &&
      context.fs !== undefined &&
      context.sourceFirst !== false &&
      sourceWrite !== null
    ) {
      const refresh = await refreshSymbolCoordinatesForManifest(
        input.id,
        path.resolve(context.workspaceRoot, sourceWrite.receipt.path),
        context,
      );
      const coordinatePublication = refresh.publication;
      if (coordinatePublication !== undefined) {
        saga.add({
          name: "symbol-coordinates",
          rollback: () => coordinatePublication.rollback(),
          onError: "capture",
        });
      }
      const canonical = reextractCanonicalSymbolEntity(
        input.id,
        sourceWrite.receipt.path,
        context.workspaceRoot,
      );
      // A pending symbol waits for its declaration, so dropping the span it
      // had before the declaration went away is what the write intends.
      if (
        !refresh.found ||
        (refresh.outcome === "removed" && canonical?.status !== "pending")
      ) {
        throw new Error(
          `Coordinate refresh could not find ${input.id} in the authored symbol manifest`,
        );
      }
      if (canonical === null) {
        throw new Error(
          `Canonical symbol manifest ${sourceWrite.receipt.path} no longer contains ${input.id} after coordinate refresh`,
        );
      }
      if (refresh.unplaced !== undefined)
        coordinateWarnings.push(
          `${input.id} has no symbol coordinates: ${refresh.unplaced}. ${
            canonical.status === "pending"
              ? "It is pending, so kibi check --staged blocks a commit that holds it. Write the declaration it names, then run kibi sync --refresh-symbol-coordinates, which makes it active."
              : "Until Kibi places it, its link is not checked against the code (impact review, coverage and proofs do not see it there). Use the name the extractor gives the declaration, install the plugins and grammar packs kibi doctor names, or add symbol_role and granularity_reason for a file-level link."
          }`,
        );
      // The authored path is the entity's canonical identity. Runtime
      // transport provenance (mcp://...) must never survive a source-first
      // write or a later delete/sync cycle.
      commitEntity = {
        ...canonical,
        source: sourceWrite.receipt.path,
      };
    }

    const payloadEntry = {
      entity: commitEntity ?? validated.entity,
      relationships: validated.relationships,
      skipContradictionCheck: input._skipContradictionCheck === true,
    };
    const factEntries = (facts?.steps ?? []).map((step, index) => ({
      entity: factEntities[index] ?? step.entity,
      relationships: step.relationships,
      skipContradictionCheck: false,
    }));
    // Noted before any commit, a deferred one too, so the next sync compiles
    // these again even if their files go back to what it compiled last. The
    // note is settled when the write is over, so a sync that runs first leaves
    // it for the next one.
    const settleStoreWrites = noteStoreWrites(
      branchStorePath(context.workspaceRoot, branchAttachment.kbBranch),
      transactionStoreWrites([...factEntries, payloadEntry], retractions),
    );

    if (options.deferCompiledCommit === true) {
      let deferredState:
        | "prepared"
        | "rolling_back"
        | "rolled_back"
        | "committed" = "prepared";
      let rollbackPromise:
        | Promise<Awaited<ReturnType<typeof saga.rollback>>>
        | undefined;
      const deferredCommit: NonNullable<UpsertPayload["deferredCommit"]> = {
        entity: commitEntity ?? validated.entity,
        relationships: validated.relationships,
        skipContradictionCheck: input._skipContradictionCheck === true,
        get state() {
          return deferredState;
        },
        finalize: () => {
          if (deferredState !== "prepared") {
            throw new Error(
              `Cannot finalize deferred upsert ${input.id} from state ${deferredState}`,
            );
          }
          deferredState = "committed";
          settleStoreWrites();
        },
        rollback: () => {
          if (deferredState === "committed") {
            return Promise.reject(
              new Error(
                `Cannot roll back deferred upsert ${input.id} after its compiled commit`,
              ),
            );
          }
          if (deferredState === "rolled_back") return Promise.resolve([]);
          if (rollbackPromise !== undefined) return rollbackPromise;
          deferredState = "rolling_back";
          // Its batch failed or never ran; one recompile puts the store right.
          settleStoreWrites();
          rollbackPromise = saga.rollback().then((failures) => {
            deferredState = "rolled_back";
            return failures;
          });
          return rollbackPromise;
        },
      };
      return {
        content: [
          {
            type: "text",
            text: `Prepared ${input.id} for a batched proof commit.`,
          },
        ],
        structuredContent: {
          created: 0,
          updated: 0,
          relationships_created: validated.relationships.length,
          warnings: [...planRecoveryWarnings, ...semantic.warnings],
          ...advisorReceipt(semantic.receipt),
          ...storedClaimKey(commitEntity ?? validated.entity),
          deferredCommit,
          ...(sourceWrite ? { sourceWrites: [sourceWrite.receipt] } : {}),
        },
      };
    }
    // A batch commits its facts, the payload and the retracted edges in one
    // store transaction that checks contradictions once, after all of them.
    let written: Awaited<ReturnType<typeof prolog.query>>;
    try {
      written = await prolog.query(
        batchModule === undefined
          ? buildUpsertCommitGoal(payloadEntry)
          : buildUpsertBatchCommitGoal(
              [...factEntries, payloadEntry],
              retractions,
            ),
      );
    } finally {
      settleStoreWrites();
    }
    if (!written.success) {
      throw upsertFailure(input.id, written.error, written.errorRecord);
    }
    saga.markCommitted();
    // The combined commit is the sole mutation boundary. Invalidate reads only
    // after Prolog reports success so a failed/rolled-back commit does not
    // disturb callers' view of the current snapshot.
    prolog.invalidateCache?.();
    // How many planned facts the batch created (its last kind is the payload's).
    let factsCreated = 0;
    if (batchModule !== undefined) {
      const batchKinds = parseUpsertChangeKinds(
        written.bindings,
        (facts?.steps.length ?? 0) + 1,
      );
      changeKind = batchKinds[batchKinds.length - 1] ?? null;
      factsCreated = batchKinds
        .slice(0, -1)
        .filter((kind) => kind === "created").length;
    } else changeKind = parseChangeKind(written.bindings.ChangeKind);
    if (changeKind === null) {
      throw new Error(
        `Upsert commit completed without a created/updated result for ${input.id}`,
      );
    }
    const coverage = [
      ...(await scenarioCoverageWarnings(
        prolog,
        validated.relationships,
        input.type,
        input.id,
      )),
      ...(await symbolCoverageWarnings(
        prolog,
        validated.relationships,
        input.type,
        input.id,
      )),
    ];
    const created = changeKind === "created" ? 1 : 0;
    const idStyleWarnings =
      created === 1
        ? entityIdStyleWarnings({
            id: input.id,
            sourcePath:
              sourceWrite?.receipt.path ??
              (typeof validated.entity.source === "string"
                ? validated.entity.source
                : undefined),
          })
        : [];
    const shardWarnings: string[] = [];
    const relationshipSourceWrites: Array<{
      path: string;
      mode: "write";
      beforeHash: string | null;
      afterHash: string;
      created: boolean;
    }> = [];
    for (const [shardPath, before] of relationshipShardBefore) {
      const afterHash = fileHash(shardPath);
      const beforeHash = before === null ? null : textHash(before);
      const expectedAfterHash =
        relationshipShardAfterHash.get(shardPath) ?? null;
      if (afterHash === null) {
        if (expectedAfterHash !== null) {
          const relative = workspacePath(context.workspaceRoot, shardPath);
          shardWarnings.push(
            `Relationship shard vanished after write: ${relative}`,
          );
        }
        continue;
      }
      if (afterHash === beforeHash) continue;
      const relative = workspacePath(context.workspaceRoot, shardPath);
      writePendingSourceReceipt(context.workspaceRoot, relative, afterHash);
      relationshipSourceWrites.push({
        path: relative,
        mode: "write",
        beforeHash,
        afterHash,
        created: before === null,
      });
    }
    // The files the removals changed are bound to pending-source receipts
    // like every other published source.
    for (const write of removalFiles?.sourceWrites ?? []) {
      if (write.afterHash !== null)
        writePendingSourceReceipt(
          context.workspaceRoot,
          write.path,
          write.afterHash,
        );
      relationshipSourceWrites.push({
        path: write.path,
        mode: "write",
        beforeHash: write.beforeHash,
        afterHash: write.afterHash as string,
        created: false,
      });
    }
    const writtenEntity = commitEntity ?? validated.entity;
    const subjectWarnings = await subjectLayerWarnings(
      input,
      writtenEntity,
      upsertDocumentBody(input, writtenEntity, context.workspaceRoot, {
        writtenPath: sourceWrite?.receipt.path,
      }),
      context.prolog,
      context.workspaceRoot,
    );
    const requirementReasonNotes =
      priorEntityRead || created === 1
        ? await reasonNotes({
            type: input.type,
            id: input.id,
            before: created === 1 ? undefined : priorEntity,
            after: writtenEntity,
            supersededIds: validated.relationships
              .filter((r) => r.type === "supersedes")
              .map((r) => r.to)
              .filter((t): t is string => typeof t === "string"),
            prolog: requireProlog(context),
            workspaceRoot: context.workspaceRoot,
          })
        : [];
    const quality = await qualityWarnings({
      type: input.type,
      id: input.id,
      before: created === 1 ? undefined : (priorEntity ?? writtenEntity),
      after: writtenEntity,
      body: input.document?.body,
      relationships: input.relationships ?? [],
      prolog: requireProlog(context),
      similar: (statement) => similarRequirements(statement, context),
    });
    // What the requirement rests on: carried over, left out, or recorded only
    // in its reason. Also in nextActions, for clients that drop warnings.
    const assumptionNotes = [
      ...carried.notes,
      ...(input.type === "req"
        ? [
            stopgapNote(
              input.id,
              created === 1 ? undefined : (priorEntity ?? writtenEntity),
              writtenEntity,
            ),
            droppedStopgapNote(
              input.id,
              created === 1 ? undefined : (priorEntity ?? writtenEntity),
              writtenEntity,
            ),
            closingWordNote(
              input.id,
              created === 1 ? undefined : (priorEntity ?? writtenEntity),
              writtenEntity,
            ),
          ].filter((note): note is string => note !== undefined)
        : []),
    ];
    const exceptionFooting =
      input.type === "req"
        ? exceptionFootingAction(
            exceptionFootingInput(
              input,
              created === 1,
              priorEntity,
              writtenEntity,
              upsertDocumentBody(input, writtenEntity, context.workspaceRoot, {
                writtenPath: sourceWrite?.receipt.path,
              }),
            ),
          )
        : undefined;
    const assumptionActions = [
      ...noteActions(assumptionNotes),
      ...(exceptionFooting === undefined ? [] : [exceptionFooting]),
    ];
    const siblings = siblingRequirements({
      type: input.type,
      id: input.id,
      entity: writtenEntity,
      before: created === 1 ? null : (priorEntity ?? writtenEntity),
      workspaceRoot: context.workspaceRoot,
    });
    const factsUpdated = (facts?.steps.length ?? 0) - factsCreated;
    const payload: UpsertPayload = {
      created: created + factsCreated,
      updated: (changeKind === "updated" ? 1 : 0) + factsUpdated,
      relationships_created:
        validated.relationships.length +
        (facts?.steps.reduce(
          (sum, step) => sum + step.relationships.length,
          0,
        ) ?? 0),
      warnings: [
        ...siblings.warnings,
        ...planRecoveryWarnings,
        ...(uncompiledSource !== undefined
          ? [
              `${input.id} was not in the compiled KB; this write updated its authored file ${uncompiledSource.path}${uncompiledSource.extractionError === null ? "" : `, which kibi sync could not compile before (${uncompiledSource.extractionError})`}. Run kibi sync to recompile it.`,
            ]
          : []),
        ...semantic.warnings,
        ...coverage,
        ...idStyleWarnings,
        ...entityContextWarnings(
          input,
          commitEntity ?? validated.entity,
          context.workspaceRoot,
          { writtenPath: sourceWrite?.receipt.path },
        ),
        ...inventoryCommitWarnings(
          input.type,
          context.workspaceRoot,
          sourceWrite?.receipt.path,
          relationships,
        ),
        ...subjectWarnings,
        ...(requirementQuantityWarnings ??
          quantityWarnings({
            type: input.type,
            id: input.id,
            entity: writtenEntity,
            before: priorEntity ?? writtenEntity,
            relationships: validated.relationships,
            workspaceRoot: context.workspaceRoot,
          })),
        ...requirementReasonNotes,
        ...quality,
        ...assumptionNotes,
        ...(exceptionFooting === undefined ? [] : [exceptionFooting.reason]),
        ...shardWarnings,
        ...coordinateWarnings,
      ],
      ...advisorReceipt(semantic.receipt),
      ...(inventoryApplied !== undefined ? { inventoryApplied } : {}),
      ...(reportedFields.length > 0 ? { derivedFields: reportedFields } : {}),
      ...storedClaimKey(commitEntity ?? validated.entity),
      ...(siblings.siblings.length > 0 ? { siblings: siblings.siblings } : {}),
      ...(siblings.nextActions.length + assumptionActions.length > 0
        ? { nextActions: [...siblings.nextActions, ...assumptionActions] }
        : {}),
      ...(shardWarnings.length > 0
        ? {
            status: "committed_with_repairs" as const,
            effectFailures: shardWarnings.map((detail) => ({
              kind: "workspace-write",
              errorCode: "RELATIONSHIP_SHARD_WRITE_FAILED",
              detail,
            })),
            nextActions: [
              ...siblings.nextActions,
              ...assumptionActions,
              {
                operation: "kb_check",
                reason:
                  "Relationship shard publication failed after the KB commit; inspect the shard diagnostics and repair the canonical YAML before syncing.",
                required: true,
              },
            ],
          }
        : {}),
      ...(facts !== null
        ? { stagedFacts: facts.steps.map((step) => step.input.id) }
        : {}),
      ...(plannedRemoval !== null
        ? { removedRelationships: [...plannedRemoval.preflight] }
        : {}),
      ...(sourceWrite || factReceipts.length > 0
        ? {
            sourceWrites: [
              ...factReceipts,
              ...(sourceWrite ? [sourceWrite.receipt] : []),
            ],
          }
        : {}),
      ...(relationshipSourceWrites.length > 0
        ? {
            sourceWrites: [
              ...factReceipts,
              ...(sourceWrite ? [sourceWrite.receipt] : []),
              ...relationshipSourceWrites,
            ],
          }
        : {}),
      ...(input.type === "req"
        ? {
            contradictionCheck: {
              outcome: input._skipContradictionCheck
                ? "skipped"
                : "no-conflict",
              checked_req_id: input.id,
              strict_readiness:
                semantic.receipt?.logic_readiness === "modeled"
                  ? "modeled"
                  : (semantic.receipt?.candidate_lane ?? "none"),
            },
          }
        : {}),
    };
    return {
      content: [
        {
          type: "text",
          text: `Upserted ${input.id} (${created > 0 ? "created" : "updated"}) with ${relationships.length} relationship(s)${facts === null ? "" : `, after ${facts.steps.length} planned fact(s) in one atomic batch`}${plannedRemoval === null ? "" : `, removing ${plannedRemoval.preflight.length} relationship(s)`}.`,
        },
        ...siblingStepsText(siblings),
      ],
      structuredContent: payload,
    };
  } catch (error) {
    // Roll back every completed pre-commit surface in reverse order, exactly
    // once. After the compiled commit this is a no-op: post-commit failures
    // return committed-with-repairs results instead of undoing committed
    // state.
    const rollbackFailures = await saga.rollback();
    if (saga.committed) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: "text",
            text: `Upserted ${input.id}, but a derived effect requires repair.`,
          },
        ],
        structuredContent: {
          created: changeKind === "created" ? 1 : 0,
          updated: changeKind === "updated" ? 1 : 0,
          relationships_created: relationshipCount,
          warnings: [...planRecoveryWarnings, detail],
          ...advisorReceipt(semanticAdvisor),
          status: "committed_with_repairs",
          effectFailures: [
            {
              kind: "derived-effect",
              errorCode: "POST_COMMIT_EFFECT_FAILED",
              detail,
            },
          ],
          nextActions: [
            {
              operation: "kb_status",
              reason:
                "The compiled mutation committed; inspect the authoritative source and derived status before repairing.",
              required: true,
            },
            {
              operation: "kb_sync",
              reason:
                "Recompile canonical source files after the committed derived effect failure; do not retry the original upsert.",
              required: true,
            },
          ],
        },
      };
    }
    const coordinateFailure = rollbackFailures.find(
      (failure) => failure.step === "symbol-coordinates",
    );
    if (coordinateFailure !== undefined) {
      const failure = new MutationRollbackFailureError(
        [error, coordinateFailure.error],
        `Upsert failed and coordinate artifact rollback failed for ${input.id}`,
        rollbackFailures,
      );
      operationFailure = { error: failure };
      throw failure;
    }
    // Only the authored-source and coordinate steps capture their rollback
    // failures, and a coordinate failure was reported above.
    const sourceFailure = rollbackFailures[0];
    if (sourceFailure !== undefined) {
      const rollbackMessage =
        sourceFailure.error instanceof Error
          ? sourceFailure.error.message
          : String(sourceFailure.error);
      const failure = new MutationRollbackFailureError(
        [error, sourceFailure.error],
        `Upsert failed and authored source rollback failed for ${input.id}: ${rollbackMessage}`,
        rollbackFailures,
      );
      operationFailure = { error: failure };
      throw failure;
    }
    // A coded refusal keeps its code and message for the error envelope.
    if (error instanceof OperationError || error instanceof InputError) {
      const failure = withPlanRecoveryNotes(error, planRecoveryWarnings);
      operationFailure = { error: failure };
      throw failure;
    }
    const failure = withPlanRecoveryNotes(
      prefixedFailure("Upsert execution failed: ", error),
      planRecoveryWarnings,
    );
    operationFailure = { error: failure };
    throw failure;
  } finally {
    try {
      releaseSymbolCompilerLock(compilerLock, operationFailure, saga.committed);
    } finally {
      releaseWorkspaceMutationLock(
        sourceMutationLock,
        operationFailure,
        saga.committed,
      );
    }
  }
}
