import {
  currentReceiptBindingHash,
  loadCoveredBySymbolsByTest,
} from "./code-scope.js";
import {
  compactProofReceipts,
  isOrderedReceiptSubsequence,
} from "./receipt-compaction.js";
import {
  type ProofGap,
  evaluateContractAgainstRun,
} from "../../proof/evaluate.js";
import {
  loadProofIntegrations,
  resolveIntegration,
  toExecution,
} from "../../proof/integrations.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { readWorkspaceSnapshot } from "../../public/operations/workspace-snapshot.js";
import {
  environmentHash as canonicalEnvironmentHash,
  effectiveProofFingerprint,
  fingerprintDrift,
  type ProofFingerprintComponents,
  jsonDigest,
  proofContractHash,
} from "../../public/proof-fingerprint.js";
import {
  PROOF_CONTRACT_VERSION,
  PROOF_RECEIPT_VERSION,
  type ProofBinding,
  type ProofContract,
  type ProofRunArtifact,
  canonicalCaseWitnesses,
  proofRunArtifactErrors,
} from "../../public/proof-protocol.js";
import {
  MAX_PROOF_RECEIPTS,
  type ClaimBinding,
  type ProofReceipt,
  validFingerprintComponents,
  proofReceiptCurrentBindingErrors,
  proofReceiptHistoryErrors,
} from "../../public/proof-receipt.js";
import { projectEntityProperties } from "../mutation/entity-projection.js";
import { resolveContainedSourcePath } from "../mutation/source-authoring.js";
import {
  buildUpsertBatchCommitGoal,
  parseUpsertChangeKinds,
} from "../mutation/contradictions.js";
import { executeUpsert } from "../mutation/upsert.js";
import type { DeferredUpsertCommit } from "../mutation/types.js";
import {
  type WorkspaceMutationLockHandle,
  acquireWorkspaceMutationLock,
  markWorkspaceMutationLockRecoveryRequired,
  reclaimDeadSourceLockPolicy,
  releaseWorkspaceMutationLock,
} from "../mutation/workspace-mutation-lock.js";
import { MutationRollbackFailureError } from "../mutation/saga.js";
import { parseBindings, parseContract } from "./current-fingerprint.js";
import { patchReceiptsIntoDocument } from "./receipt-document.js";
import { judgeClaimBindings, receiptEvidenceLevel } from "./claim-bindings.js";
import { checkCodeCertificate } from "./code-certificates.js";

export type IngestProofArgs = Readonly<{
  snapshot: string;
  artifact: Readonly<Record<string, unknown>>;
  testIds?: readonly string[];
}>;

export type IngestProofTestResult = Readonly<{
  testId: string;
  outcome: ProofReceipt["outcome"];
  receiptId: string;
  applied: boolean;
  duplicate: boolean;
  receiptCount: number;
  /** Superseded receipts the ingest compaction dropped from the history. */
  compacted: number;
  gaps: readonly ProofGap[];
  /** How the receipt's certificate binds to each claim its contract names. */
  claimBindings?: readonly ClaimBinding[];
  /** The contract's proof kind (e2e when the contract names none). */
  kind?: string;
  /** The evidence level the receipt supports: proved or tested. */
  evidenceLevel?: string;
  /** Why the test's certificate did not re-check, for a certificate kind. */
  certificateRejection?: string;
  /** The receipt's verification scope (unit, integration or end_to_end). */
  scope?: string;
  /** Fingerprint components that changed since the test's previous receipt. */
  fingerprintDrift?: readonly string[];
}>;

export type IngestProofResult = Readonly<{
  artifactDigest: string;
  environmentHash: string;
  integration: string | null;
  passed: number;
  failed: number;
  unchanged: number;
  results: readonly IngestProofTestResult[];
}>;

type IngestProofOutput = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: IngestProofResult;
};

type IngestProofMutationLifecycle = Readonly<{
  onBatchCommitted: () => void;
  onRollbackFailure: () => void;
}>;

type PendingReceiptCommit = {
  testId: string;
  outcome: ProofReceipt["outcome"];
  receiptId: string;
  receiptCount: number;
  compacted: number;
  gaps: readonly ProofGap[];
  deferred: DeferredUpsertCommit;
};

async function rollbackUncommittedReceipts(
  pending: readonly PendingReceiptCommit[],
  originalError: unknown,
  lifecycle?: IngestProofMutationLifecycle,
): Promise<never> {
  const failures: Array<{ testId: string; step: string; error: unknown }> = [];
  for (const entry of pending) {
    if (entry.deferred.state === "committed") continue;
    try {
      const rollbackFailures = await entry.deferred.rollback();
      for (const failure of rollbackFailures) {
        failures.push({ testId: entry.testId, ...failure });
      }
    } catch (error) {
      failures.push({ testId: entry.testId, step: "rollback", error });
    }
  }
  if (failures.length > 0) {
    lifecycle?.onRollbackFailure();
    throw new AggregateError(
      [originalError, ...failures.map((failure) => failure.error)],
      `Proof ingest failed and could not restore every uncommitted receipt source; the source mutation lock remains held for recovery (${failures.map(({ testId, step }) => `${testId}:${step}`).join(", ")})`,
    );
  }
  throw originalError;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function record(value: unknown): Record<string, unknown> | null {
  // typeof null is "object", so null comes back as itself.
  return typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown> | null)
    : null;
}

function requiredString(value: unknown, label: string): string {
  const result = text(value);
  if (!result)
    throw new Error(`Proof ingest failed: ${label} must be non-empty`);
  return result;
}

export /** Whether a binding names a native case id, as its own id or an alias. */
function ownsNativeId(binding: ProofBinding, nativeId: string): boolean {
  return binding.native_id === nativeId || binding.aliases?.includes(nativeId) === true;
}

export function enforceNativeCaseBindings(
  testId: string,
  contract: ProofContract,
  bindings: readonly ProofBinding[],
  artifact: ProofRunArtifact,
): void {
  const requiredKeys = new Set(
    contract.required_proofs.map(
      (obligation) => `${obligation.target}\0${obligation.symbol_id}`,
    ),
  );
  const nativeResults = artifact.proof_results.filter(
    (result) =>
      result.binding === "native_case" &&
      requiredKeys.has(`${result.target}\0${result.symbol_id}`),
  );
  const seenNativeIds = new Set<string>();

  for (const result of nativeResults) {
    const nativeId = result.native_id ?? "";
    const resultLabel = `${result.symbol_id}/${result.target}`;
    if (!nativeId) {
      throw new Error(
        `Proof ingest failed: test ${testId} native_case result ${resultLabel} has no native_id`,
      );
    }
    if (seenNativeIds.has(nativeId)) {
      throw new Error(
        `Proof ingest failed: test ${testId} duplicate native result for native_id '${nativeId}'`,
      );
    }
    seenNativeIds.add(nativeId);

    // parseBindings refuses two bindings for one target/symbol_id, so at
    // most one binding matches.
    const binding = bindings.find(
      (candidate) =>
        candidate.symbol_id === result.symbol_id &&
        candidate.target === result.target,
    );
    if (binding === undefined) {
      throw new Error(
        `Proof ingest failed: test ${testId} native_case result ${resultLabel} has no matching proof_binding`,
      );
    }
    if (!ownsNativeId(binding, nativeId)) {
      throw new Error(
        `Proof ingest failed: test ${testId} native_case result ${resultLabel} native_id '${nativeId}' does not match its proof_binding native_id or aliases`,
      );
    }

    const ambiguousOwners = bindings.filter((candidate) => ownsNativeId(candidate, nativeId));
    if (ambiguousOwners.length !== 1) {
      throw new Error(
        `Proof ingest failed: test ${testId} native_id '${nativeId}' has an ambiguous proof_binding`,
      );
    }
  }
}

/** The components that differ between the newest earlier receipt and now. */
function previousFingerprintDrift(
  existing: readonly Record<string, unknown>[],
  components: ProofFingerprintComponents,
): readonly string[] {
  const previous = existing.at(-1)?.fingerprint_components;
  return validFingerprintComponents(previous)
    ? fingerprintDrift(previous, components)
    : [];
}

function existingReceipts(
  test: Record<string, unknown>,
): Record<string, unknown>[] {
  return Array.isArray(test.proof_receipts)
    ? test.proof_receipts.filter(record).map((value) => ({ ...value }))
    : [];
}

async function executeIngestProofUnlocked(
  args: IngestProofArgs,
  context: OperationContext,
  lifecycle?: IngestProofMutationLifecycle,
): Promise<IngestProofOutput> {
  const prolog = context.prolog;
  if (!prolog) throw new Error("Proof ingest requires a Prolog runtime");
  const snapshot = requiredString(args.snapshot, "snapshot");
  const artifactValue = record(args.artifact);
  if (!artifactValue)
    throw new Error(
      "Proof ingest failed: artifact must be a kibi.proof-run.v1 object with version, producer, command_argv, code_snapshot, environment, run, and proof_results",
    );
  // One generic pipeline: validate, bind, fingerprint, evaluate, derive, apply.
  const artifactErrors = proofRunArtifactErrors(artifactValue);
  if (artifactErrors.length > 0)
    throw new Error(`Proof ingest failed: ${artifactErrors.join("; ")}`);
  const artifact = artifactValue as unknown as ProofRunArtifact;

  const workspace = await readWorkspaceSnapshot(context);
  if (!workspace.available)
    throw new Error(`Proof ingest failed: ${workspace.error}`);
  if (workspace.snapshot.hash !== snapshot)
    throw new Error(
      "Proof ingest failed: captured snapshot is not the live workspace snapshot",
    );
  if (artifact.code_snapshot !== snapshot)
    throw new Error(
      "Proof ingest failed: artifact code_snapshot does not match captured snapshot",
    );

  const requestedTestIds =
    args.testIds?.map((id) => requiredString(id, "testIds")) ?? [];
  if (new Set(requestedTestIds).size !== requestedTestIds.length)
    throw new Error("Proof ingest failed: testIds contains duplicates");
  if (requestedTestIds.length === 0 && text(artifact.integration) === "")
    throw new Error(
      "Proof ingest failed: provide testIds, or set artifact.integration to select the contracted tests this artifact is evaluated against",
    );

  const integrationId = text(artifact.integration) || null;
  const integrations = loadProofIntegrations(context.workspaceRoot);
  if (!integrations.available)
    throw new Error(`Proof ingest failed: ${integrations.error}`);

  const tests: Record<string, unknown>[] = [];
  if (requestedTestIds.length > 0) {
    for (const testId of requestedTestIds) {
      const found = await loadEntities(prolog, {
        id: testId,
        type: "test",
      });
      const test = found[0];
      if (!test)
        throw new Error(`Proof ingest failed: test ${testId} was not found`);
      tests.push(test);
    }
  } else {
    // Select candidates from the paged contract projection (no receipt
    // histories), then load each matching test in full: the append-only
    // receipt update needs that test's existing history, but never every
    // test's history in a single Prolog answer.
    const candidates = await loadEntities(prolog, {
      type: "test",
      projection: "proof_contract",
    });
    for (const candidate of candidates) {
      const contract = record(candidate.proof_contract);
      if (
        !contract ||
        contract.version !== PROOF_CONTRACT_VERSION ||
        text(contract.integration) !== integrationId
      ) {
        continue;
      }
      const testId = String(candidate.id);
      const found = await loadEntities(prolog, {
        id: testId,
        type: "test",
      });
      const test = found[0];
      if (!test)
        throw new Error(`Proof ingest failed: test ${testId} was not found`);
      tests.push(test);
    }
    if (tests.length === 0)
      throw new Error(
        `Proof ingest failed: no tests declare proof_contract.integration '${integrationId}'`,
      );
  }

  type Prepared = {
    testId: string;
    test: Record<string, unknown>;
    contract: ProofContract;
    evaluation: ReturnType<typeof evaluateContractAgainstRun>;
    receipt: ProofReceipt;
    existing: Record<string, unknown>[];
    components: ProofFingerprintComponents;
    drift: readonly string[];
  };
  // Loaded outside the per-test binding try/catch: an engine failure must fail
  // the ingest, not silently write receipts without a binding hash.
  const coveredBy = await loadCoveredBySymbolsByTest(prolog);
  // Hashed once: a large suite's run is the same artifact for every test.
  const artifactDigest = jsonDigest(artifact);
  let narrowable: ReadonlySet<string> | undefined;
  // The spec files kibi prove may have narrowed this run to: those of the
  // tests ingested from it. Read only when the command differs.
  const narrowableFiles = (): ReadonlySet<string> => {
    narrowable ??= new Set(tests.flatMap(proofSourceFiles));
    return narrowable;
  };
  const prepared: Prepared[] = [];
  for (const test of tests) {
    const testId = String(test.id);
    const contract = parseContract(test);
    if (integrationId !== null && contract.integration !== integrationId)
      throw new Error(
        `Proof ingest failed: test ${testId} binds integration '${contract.integration}' but the artifact was produced by '${integrationId}'`,
      );
    const effectiveIntegrationId = integrationId ?? contract.integration;
    const integration = resolveIntegration(
      integrations.integrations,
      effectiveIntegrationId,
    );
    if (!integration)
      throw new Error(
        `Proof ingest failed: integration '${effectiveIntegrationId}' is not configured in .kb/proof/integrations.json`,
      );
    if (
      !commandArgvAccepted(
        artifact.command_argv,
        integration.command,
        integration.producer,
        () => proofSourceFiles(test),
        narrowableFiles,
      )
    )
      throw new Error(
        `Proof ingest failed: artifact command_argv does not match the configured command for integration '${effectiveIntegrationId}'`,
      );
    const bindings = parseBindings(test);
    enforceNativeCaseBindings(testId, contract, bindings, artifact);
    const { fingerprint, components } = effectiveProofFingerprint({
      contract,
      integration: toExecution(integration),
      bindings,
    });
    const evaluation = evaluateContractAgainstRun(artifact, contract);
    const environmentHash = canonicalEnvironmentHash(artifact.environment);
    // Per-contract receipt binding (W2): hash the receipt-stripped authored
    // document, the contract, and the bound symbols' source hashes so the
    // receipt survives unrelated workspace changes and stales only when its
    // own inputs (contract, document, production code scope) change. The
    // same function computes the binding coverage compares against.
    const fs = context.fs;
    const bindingHash =
      fs === undefined
        ? undefined
        : await currentReceiptBindingHash({
            workspaceRoot: context.workspaceRoot,
            readFile: (absolute) => fs.readFile(absolute),
            test,
            coveredBySymbols: coveredBy.get(testId) ?? [],
          });
    const verdict = await checkCodeCertificate(context, {
      testId,
      contract,
      outcome: evaluation.outcome,
      certificate: artifact.certificates?.find((entry) => entry.test_id === testId),
    });
    const caseWitnesses = canonicalCaseWitnesses(
      // rationale: a non-empty fallback list would be filtered by test_id
      // exactly like the empty one, and no entry can match, so the result
      // is the same empty list.
      // Stryker disable next-line ArrayDeclaration
      (artifact.case_witnesses ?? []).filter(
        (entry) => entry.test_id === testId,
      ),
    );
    const claimBindings = await judgeClaimBindings(context, {
      testId,
      contract,
      verdict,
      coveredBySymbols: coveredBy.get(testId) ?? [],
    });
    const receipt: ProofReceipt = {
      version: PROOF_RECEIPT_VERSION,
      receipt_id: `PR-${jsonDigest({
        artifact_digest: artifactDigest,
        test_id: testId,
        fingerprint,
      }).slice(0, 24)}`,
      test_id: testId,
      scope: (text(test.verification_scope) ||
        "end_to_end") as ProofReceipt["scope"],
      outcome: evaluation.outcome,
      code_snapshot: snapshot,
      environment_hash: environmentHash,
      started_at: artifact.run.started_at,
      finished_at: artifact.run.finished_at,
      artifact_digest: artifactDigest,
      contract_hash: proofContractHash(contract),
      ...(bindingHash !== undefined ? { binding_hash: bindingHash } : {}),
      fingerprint,
      fingerprint_components: components,
      integration_id: effectiveIntegrationId,
      producer: artifact.producer,
      command_argv: [...artifact.command_argv],
      run_outcome: artifact.run.outcome,
      proof_results: evaluation.projectedResults.map((result) => ({
        ...result,
      })),
      ...(evaluation.gaps.length > 0 ? { gaps: evaluation.gaps } : {}),
      ...verdict,
      evidence_level: receiptEvidenceLevel(verdict.evidence_level, claimBindings),
      ...(claimBindings !== undefined ? { claim_bindings: claimBindings } : {}),
      ...(caseWitnesses.witnesses.length > 0
        ? { case_witnesses: caseWitnesses.witnesses }
        : {}),
      ...(caseWitnesses.truncated ? { case_witnesses_truncated: true } : {}),
    };
    const existing = existingReceipts(test);
    prepared.push({
      testId,
      test,
      contract,
      evaluation,
      receipt,
      existing,
      components,
      drift: previousFingerprintDrift(existing, components),
    });
  }

  const results: IngestProofTestResult[] = [];
  // What each receipt says about its proof kind, evidence level, certificate
  // and claim bindings, so the caller sees a rejected certificate at ingest.
  const bindingsOf = new Map(
    prepared.map((entry) => [
      entry.testId,
      {
        ...(entry.receipt.claim_bindings === undefined
          ? {}
          : { claimBindings: entry.receipt.claim_bindings }),
        ...(typeof entry.receipt.kind === "string"
          ? { kind: entry.receipt.kind }
          : {}),
        ...(typeof entry.receipt.evidence_level === "string"
          ? { evidenceLevel: entry.receipt.evidence_level }
          : {}),
        ...(typeof entry.receipt.certificate_rejection === "string"
          ? { certificateRejection: entry.receipt.certificate_rejection }
          : {}),
        scope: entry.receipt.scope,
        ...(entry.drift.length > 0 ? { fingerprintDrift: entry.drift } : {}),
      },
    ]),
  );
  const pendingCommits: PendingReceiptCommit[] = [];
  let passed = 0;
  let failed = 0;
  let unchanged = 0;
  try {
  for (const entry of prepared) {
    const { testId, test, contract, evaluation, receipt, existing } = entry;
    // Idempotent re-ingestion: the same artifact against the same effective
    // contract+fingerprint derives the same receipt id and must not re-append.
    if (existing.some((row) => row.receipt_id === receipt.receipt_id)) {
      unchanged += 1;
      if (receipt.outcome === "passed") passed += 1;
      else failed += 1;
      results.push({
        testId,
        outcome: receipt.outcome,
        receiptId: receipt.receipt_id,
        applied: false,
        duplicate: true,
        receiptCount: existing.length,
        compacted: 0,
        gaps: evaluation.gaps,
        ...bindingsOf.get(testId),
      });
      continue;
    }
    const appended = [
      ...existing,
      receipt as unknown as Record<string, unknown>,
    ];
    const appendedWindow = appended.slice(-MAX_PROOF_RECEIPTS);
    const historyErrors = proofReceiptHistoryErrors(
      testId,
      test.verification_scope,
      appendedWindow,
    );
    const bindingErrors = proofReceiptCurrentBindingErrors(
      testId,
      test.verification_scope,
      receipt as unknown as Record<string, unknown>,
      contract,
      receipt.fingerprint,
      entry.components,
    );
    const receiptErrors = [...historyErrors, ...bindingErrors];
    if (receiptErrors.length > 0)
      throw new Error(
        `Proof ingest failed for ${testId}: ${receiptErrors.join("; ")}`,
      );
    // Compact only the validated history: superseded receipts that can no
    // longer decide this test's proof for the snapshot and binding the new
    // receipt was produced on are dropped, so histories stay a handful of
    // entries instead of growing to the rotation cap. The new receipt is
    // always the newest entry and is always kept.
    const nextReceipts = [
      ...compactProofReceipts(appendedWindow, {
        codeSnapshot: snapshot,
        ...(receipt.binding_hash === undefined
          ? {}
          : { bindingHash: receipt.binding_hash }),
      }).kept,
    ];
    if (
      nextReceipts.at(-1)?.receipt_id !== receipt.receipt_id ||
      !isOrderedReceiptSubsequence(nextReceipts, appended)
    ) {
      throw new Error(
        `Proof ingest failed for ${testId}: receipt compaction must only drop superseded receipts`,
      );
    }
    const properties = projectEntityProperties(test);
    properties.proof_receipts = undefined;
    // Surgical receipt append: splice only the proof_receipts block into the
    // authored document so unrelated frontmatter keeps its authored form.
    // Canonical re-rendering here would change non-receipt bytes, shift the
    // workspace snapshot hash mid-campaign, and make later integrations in
    // the same `kibi prove --all` refuse with "changed the tracked
    // workspace". Falls back to the canonical render when the document is
    // not a patchable markdown file.
    let sourceDocumentOverride: string | undefined;
    // A source that is not a string reads as no markdown path.
    const source = String(test.source);
    // rationale: without a filesystem port the read below throws and is
    // caught, which leaves no override, as skipping the read does.
    // Stryker disable next-line ConditionalExpression,LogicalOperator
    if (context.fs && /\.(md|mdx)$/i.test(source)) {
      try {
        const absolute = resolveContainedSourcePath(
          context.workspaceRoot,
          source,
        );
        const before = await context.fs.readFile(absolute);
        sourceDocumentOverride =
          patchReceiptsIntoDocument(before, nextReceipts) ?? undefined;
      } catch {
        // An unreadable document falls back to the canonical render.
      }
    }
    // exactOptionalPropertyTypes: only pass the override when one exists.
    // The compacted history was checked above to be the existing history plus
    // the new receipt with superseded entries removed, so the generic
    // append-only revalidation (which would reject any removal) is replaced
    // by that stricter subsequence check.
    const upsertOptions = {
      deferCompiledCommit: true as const,
      allowReceiptsPrune: true as const,
      ...(sourceDocumentOverride === undefined
        ? {}
        : { sourceDocumentOverride }),
    };
    const upsert = await executeUpsert(
      {
        type: "test",
        id: testId,
        properties: { ...properties, proof_receipts: nextReceipts },
      },
      context,
      upsertOptions,
    );
    const deferred = upsert.structuredContent?.deferredCommit;
    if (!deferred) {
      throw new Error(
        `Proof ingest failed for ${testId}: receipt commit was not prepared`,
      );
    }
    pendingCommits.push({
      testId,
      outcome: receipt.outcome,
      receiptId: receipt.receipt_id,
      receiptCount: nextReceipts.length,
      compacted: appended.length - nextReceipts.length,
      gaps: evaluation.gaps,
      deferred,
    });
  }
  } catch (error) {
    if (error instanceof MutationRollbackFailureError) {
      lifecycle?.onRollbackFailure();
    }
    await rollbackUncommittedReceipts(pendingCommits, error, lifecycle);
  }

  const batchSize = 25;
  for (let offset = 0; offset < pendingCommits.length; offset += batchSize) {
    const batch = pendingCommits.slice(offset, offset + batchSize);
    let written: Awaited<ReturnType<typeof prolog.query>>;
    try {
      written = await prolog.query(
        buildUpsertBatchCommitGoal(
          batch.map((entry) => ({
            entity: entry.deferred.entity,
            relationships: entry.deferred.relationships,
            skipContradictionCheck: entry.deferred.skipContradictionCheck,
          })),
        ),
      );
      if (!written.success) {
        throw new Error(written.error || "batch commit failed");
      }
      // Prolog success is the irreversible commit boundary. Finalize this
      // batch before parsing auxiliary metadata or doing more work, so later
      // failures can only roll back still-prepared source writes.
      for (const entry of batch) entry.deferred.finalize();
      lifecycle?.onBatchCommitted();
      prolog.invalidateCache?.();
      parseUpsertChangeKinds(written.bindings, batch.length);
    } catch (error) {
      await rollbackUncommittedReceipts(pendingCommits, error, lifecycle);
    }
    for (const entry of batch) {
      if (entry.outcome === "passed") passed += 1;
      else failed += 1;
      results.push({
        testId: entry.testId,
        outcome: entry.outcome,
        receiptId: entry.receiptId,
        applied: true,
        duplicate: false,
        receiptCount: entry.receiptCount,
        compacted: entry.compacted,
        gaps: entry.gaps,
        ...bindingsOf.get(entry.testId),
      });
    }
  }

  const summary =
    passed > 0
      ? `Passed ${passed} test(s)${failed > 0 ? `, ${failed} failed` : ""}${unchanged > 0 ? `, ${unchanged} unchanged` : ""}.`
      : `No passing proof: ${failed} failed, ${unchanged} unchanged.`;
  return {
    content: [{ type: "text", text: `Ingested proof evidence. ${summary}` }],
    structuredContent: {
      artifactDigest,
      environmentHash: canonicalEnvironmentHash(artifact.environment),
      integration: integrationId,
      passed,
      failed,
      unchanged,
      results,
    },
  };
}

/** The spec files a test's proof_bindings name. */
function proofSourceFiles(test: Record<string, unknown>): string[] {
  return parseBindings(test).flatMap((binding) =>
    binding.source_file === undefined ? [] : [binding.source_file],
  );
}

/**
 * Whether a run's command_argv may stand for the integration's configured
 * command. It may when it is that command, or when kibi prove narrowed a
 * playwright integration to the selected tests' specs: the configured
 * command followed by spec files, each named by a test ingested from this
 * run, and including every spec file of the test being judged, so a test is
 * never judged by a run that skipped its spec.
 */
export function commandArgvAccepted(
  argv: readonly string[],
  configured: readonly string[],
  producer: string,
  testFiles: () => readonly string[],
  narrowable: () => ReadonlySet<string>,
): boolean {
  if (jsonDigest(argv) === jsonDigest([...configured])) return true;
  if (producer !== "playwright") return false;
  if (jsonDigest(argv.slice(0, configured.length)) !== jsonDigest([...configured]))
    return false;
  const appended = argv.slice(configured.length);
  const own = testFiles();
  const allowed = narrowable();
  return (
    own.length > 0 &&
    appended.every((file) => allowed.has(file)) &&
    own.every((file) => appended.includes(file))
  );
}

export async function executeIngestProof(
  args: IngestProofArgs,
  context: OperationContext,
): Promise<IngestProofOutput> {
  if (
    !context.fs ||
    context.sourceFirst === false ||
    context.sourceMutationLockHeld === true
  ) {
    return executeIngestProofUnlocked(args, context);
  }

  const lock: WorkspaceMutationLockHandle = await acquireWorkspaceMutationLock(
    context.workspaceRoot,
    reclaimDeadSourceLockPolicy(context.workspaceRoot),
  );
  let operationFailure: { readonly error: unknown } | undefined;
  let committed = false;
  let releaseSafe = true;
  try {
    return await executeIngestProofUnlocked(
      args,
      { ...context, sourceMutationLockHeld: true },
      {
        onBatchCommitted: () => {
          committed = true;
        },
        onRollbackFailure: () => {
          releaseSafe = false;
        },
      },
    );
  } catch (error) {
    operationFailure = { error };
    throw error;
  } finally {
    // A failed compensation must leave the cooperative lock fail-closed. The
    // next writer will require verified recovery rather than observing a
    // partially restored set of receipt documents.
    if (releaseSafe) {
      releaseWorkspaceMutationLock(lock, operationFailure, committed);
    } else {
      markWorkspaceMutationLockRecoveryRequired(
        context.workspaceRoot,
        "proof receipt rollback failed; verify receipt documents before clearing",
      );
    }
  }
}
