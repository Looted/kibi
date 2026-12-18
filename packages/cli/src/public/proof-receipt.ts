import {
  type ProofFingerprintComponents,
  canonicalJson,
  fingerprintDrift,
  proofContractHash,
} from "./proof-fingerprint.js";
import {
  CASE_WITNESS_OUTCOMES,
  CASE_WITNESS_VERSION,
  type CaseWitness,
  MAX_CASE_WITNESSES,
  PROOF_KINDS,
  PROOF_RECEIPT_VERSION,
  PROOF_RECEIPT_VERSIONS,
  PROOF_RESULT_OUTCOMES,
  PROOF_RUN_OUTCOMES,
  type ProofContract,
  type ProofKind,
  caseWitnessErrors,
  isCertificateProofKind,
} from "./proof-protocol.js";

export const PROOF_RECEIPT_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * How a certificate binds to a claim its contract names in proves: derived
 * (Kibi checked it against the claim's fact; the only verdict that proves),
 * attested (the fact has no derivation; the author vouches) or rejected.
 */
export const CLAIM_BINDING_VERDICTS = [
  "derived",
  "attested",
  "rejected",
] as const;

export type ClaimBindingVerdict = (typeof CLAIM_BINDING_VERDICTS)[number];

export const PROOF_RECEIPT_OUTCOMES = [
  "passed",
  "failed",
  "errored",
  "cancelled",
  "skipped",
  "timed_out",
  "interrupted",
] as const;

export const PROOF_RECEIPT_SCHEMA = {
  type: "object",
  description:
    "Kibi-derived kibi.proof-receipt.v2 (kibi.proof-receipt.v1 entries are still read). Receipts are never caller-authored; kb_ingest_proof derives them from kibi.proof-run.v1 artifacts.",
  required: [
    "version",
    "receipt_id",
    "test_id",
    "scope",
    "outcome",
    "code_snapshot",
    "environment_hash",
    "started_at",
    "finished_at",
    "artifact_digest",
    "contract_hash",
    "fingerprint",
    "fingerprint_components",
    "integration_id",
    "producer",
    "command_argv",
    "run_outcome",
    "proof_results",
  ],
  properties: {
    version: { type: "string", enum: [...PROOF_RECEIPT_VERSIONS] },
    receipt_id: {
      type: "string",
      pattern: "^PR-[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$",
    },
    test_id: { type: "string", minLength: 1 },
    scope: { type: "string", enum: ["unit", "integration", "end_to_end"] },
    outcome: { type: "string", enum: [...PROOF_RECEIPT_OUTCOMES] },
    code_snapshot: { type: "string", pattern: "^[a-f0-9]{64}$" },
    environment_hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
    started_at: { type: "string", minLength: 1 },
    finished_at: { type: "string", minLength: 1 },
    artifact_digest: { type: "string", pattern: "^[a-f0-9]{64}$" },
    contract_hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
    binding_hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
    fingerprint: { type: "string", pattern: "^[a-f0-9]{64}$" },
    fingerprint_components: {
      type: "object",
      required: ["contract", "integration", "command", "bindings", "producer"],
      additionalProperties: false,
      properties: {
        contract: { type: "string", pattern: "^[a-f0-9]{64}$" },
        integration: { type: "string", pattern: "^[a-f0-9]{64}$" },
        command: { type: "string", pattern: "^[a-f0-9]{64}$" },
        bindings: { type: "string", pattern: "^[a-f0-9]{64}$" },
        producer: { type: "string", pattern: "^[a-f0-9]{64}$" },
      },
    },
    integration_id: { type: "string", minLength: 1 },
    producer: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", minLength: 1 },
        version: { type: "string", minLength: 1 },
      },
      additionalProperties: false,
    },
    command_argv: {
      type: "array",
      minItems: 1,
      items: { type: "string", minLength: 1 },
    },
    run_outcome: { type: "string", enum: [...PROOF_RUN_OUTCOMES] },
    proof_results: {
      type: "array",
      minItems: 0,
      maxItems: 1000,
      items: {
        type: "object",
        required: ["symbol_id", "target", "outcome", "binding", "attempts"],
        properties: {
          symbol_id: { type: "string", minLength: 1 },
          target: { type: "string", minLength: 1 },
          outcome: { type: "string", enum: [...PROOF_RESULT_OUTCOMES] },
          binding: { type: "string", enum: ["native_case", "aggregate_run"] },
          native_id: { type: "string", minLength: 1 },
          attempts: {
            oneOf: [
              {
                type: "object",
                required: ["status", "entries"],
                properties: {
                  status: { type: "string", const: "complete" },
                  entries: {
                    type: "array",
                    minItems: 1,
                    items: {
                      type: "object",
                      required: ["outcome"],
                      properties: {
                        outcome: {
                          type: "string",
                          enum: [...PROOF_RESULT_OUTCOMES],
                        },
                        duration_ms: { type: "number", minimum: 0 },
                      },
                      additionalProperties: false,
                    },
                  },
                },
                additionalProperties: false,
              },
              {
                type: "object",
                required: ["status"],
                properties: {
                  status: { type: "string", const: "unavailable" },
                },
                additionalProperties: false,
              },
            ],
          },
        },
        additionalProperties: false,
      },
    },
    kind: { type: "string", enum: [...PROOF_KINDS] },
    evidence_level: { type: "string", enum: ["proved", "tested"] },
    certificate: { type: "object" },
    certificate_digest: { type: "string", pattern: "^[a-f0-9]{64}$" },
    certificate_rejection: { type: "string", minLength: 1 },
    claim_bindings: {
      type: "array",
      description:
        "Certificate kinds: how the certificate binds to each claim its contract names in proves, judged at ingest. derived means Kibi derived the certificate's obligation from the claim's grounding fact and the certificate satisfies it; attested means no derivation exists and the author vouches for it (never proved); rejected names why.",
      items: {
        type: "object",
        required: ["claim_key", "binding"],
        properties: {
          claim_key: { type: "string", minLength: 1 },
          requirement_id: { type: "string", minLength: 1 },
          fact_id: { type: "string", minLength: 1 },
          binding: {
            type: "string",
            enum: [...CLAIM_BINDING_VERDICTS],
          },
          scope: {
            type: "string",
            enum: ["code", "source", "harness", "intent"],
          },
          obligation: { type: "object" },
          reason: { type: "string", minLength: 1 },
        },
        additionalProperties: false,
      },
    },
    case_witnesses: {
      type: "array",
      description:
        "Observations the test recorded of the inputs it ran and the outcomes it saw (kibi.case-witness.v1), canonical and deduplicated. Counts only while the receipt is fresh and passed. steps is stored, not checked.",
      maxItems: MAX_CASE_WITNESSES,
      items: {
        type: "object",
        required: ["subject", "property", "value", "outcome"],
        properties: {
          subject: { type: "string", minLength: 1 },
          property: { type: "string", minLength: 1 },
          value: {
            oneOf: [
              { type: "string" },
              { type: "number" },
              { type: "boolean" },
              {
                type: "array",
                items: {
                  oneOf: [
                    { type: "string" },
                    { type: "number" },
                    { type: "boolean" },
                  ],
                },
              },
            ],
          },
          outcome: { type: "string", enum: [...CASE_WITNESS_OUTCOMES] },
          fact: { type: "string", minLength: 1 },
          steps: {
            type: "array",
            items: {
              type: "object",
              required: ["action"],
              properties: {
                action: { type: "string", minLength: 1 },
                input: {},
                outcome: { type: "string", minLength: 1 },
                state: {},
              },
              additionalProperties: false,
            },
          },
        },
        additionalProperties: false,
      },
    },
    case_witnesses_truncated: {
      type: "boolean",
      const: true,
      description:
        "True when more distinct observations were recorded than the receipt keeps.",
    },
    gaps: {
      type: "array",
      items: {
        type: "object",
        required: ["symbol_id", "target", "reason"],
        properties: {
          symbol_id: { type: "string", minLength: 1 },
          target: { type: "string", minLength: 1 },
          reason: { type: "string", minLength: 1 },
        },
        additionalProperties: false,
      },
    },
  },
  additionalProperties: false,
} as const;

export type ProofReceipt = Readonly<{
  version: (typeof PROOF_RECEIPT_VERSIONS)[number];
  receipt_id: string;
  test_id: string;
  scope: "unit" | "integration" | "end_to_end";
  outcome: (typeof PROOF_RECEIPT_OUTCOMES)[number];
  code_snapshot: string;
  environment_hash: string;
  started_at: string;
  finished_at: string;
  artifact_digest: string;
  contract_hash: string;
  binding_hash?: string;
  fingerprint: string;
  fingerprint_components: ProofFingerprintComponents;
  integration_id: string;
  producer: { readonly name: string; readonly version?: string };
  command_argv: readonly string[];
  run_outcome: (typeof PROOF_RUN_OUTCOMES)[number];
  proof_results: readonly {
    readonly symbol_id: string;
    readonly target: string;
    readonly outcome: (typeof PROOF_RESULT_OUTCOMES)[number];
    readonly binding: "native_case" | "aggregate_run";
    readonly native_id?: string;
    readonly attempts:
      | {
          readonly status: "complete";
          readonly entries: readonly {
            readonly outcome: string;
            readonly duration_ms?: number;
          }[];
        }
      | { readonly status: "unavailable" };
  }[];
  gaps?: readonly {
    readonly symbol_id: string;
    readonly target: string;
    readonly reason: string;
  }[];
  /** v2: what the contract's checker establishes. */
  kind?: ProofKind;
  /** v2: proved only for a passed certificate kind whose certificate re-checked. */
  evidence_level?: "proved" | "tested";
  certificate?: Readonly<Record<string, unknown>>;
  certificate_digest?: string;
  certificate_rejection?: string;
  /** Certificate kinds: the binding to each claim the contract names in proves. */
  claim_bindings?: readonly ClaimBinding[];
  /** Observations the test recorded (kibi.case-witness.v1), canonical. */
  case_witnesses?: readonly CaseWitness[];
  case_witnesses_truncated?: true;
}>;

/** How one certificate binds to one requirement claim, judged at ingest. */
export type ClaimBinding = Readonly<{
  claim_key: string;
  requirement_id?: string;
  fact_id?: string;
  binding: ClaimBindingVerdict;
  /** What the proof rests on: evaluated code, project files Kibi read (source), a test harness, or the knowledge base alone (intent). */
  scope?: "code" | "source" | "harness" | "intent";
  obligation?: Readonly<Record<string, unknown>>;
  reason?: string;
}>;

export function finishedAtPrecedesStartedAt(
  startedAt: number | null,
  finishedAt: number | null,
): boolean {
  return startedAt !== null && finishedAt !== null && finishedAt < startedAt;
}

const ISO_TIMESTAMP =
  /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/;

function timestamp(value: unknown): number | null {
  // A non-string value never equals its own match, so this also rejects it.
  // rationale: Bun's Date.parse already rejects text around an ISO timestamp,
  // so skipping this whole-string check is equivalent; it keeps the format
  // strict on engines with a more lenient parser.
  // Stryker disable next-line ConditionalExpression
  if (ISO_TIMESTAMP.exec(String(value))?.[0] !== value) return null;
  const parsed = Date.parse(value as string);
  return Number.isFinite(parsed) ? parsed : null;
}

function nonEmptyString(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function hex64(value: unknown): boolean {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validAttempts(value: unknown): boolean {
  const row = isRecord(value) ? value : null;
  if (!row) return false;
  if (row.status === "unavailable") return row.entries === undefined;
  if (row.status !== "complete") return false;
  if (!Array.isArray(row.entries) || row.entries.length === 0) return false;
  return row.entries.every((entry) => {
    const attempt = isRecord(entry) ? entry : null;
    return (
      attempt !== null &&
      nonEmptyString(attempt.outcome) &&
      (PROOF_RESULT_OUTCOMES as readonly string[]).includes(
        String(attempt.outcome),
      ) &&
      (attempt.duration_ms === undefined ||
        (Number.isInteger(attempt.duration_ms) &&
          Number(attempt.duration_ms) >= 0))
    );
  });
}

function validReceiptProofResult(value: unknown): boolean {
  const row = isRecord(value) ? value : null;
  if (!row) return false;
  return (
    nonEmptyString(row.symbol_id) &&
    nonEmptyString(row.target) &&
    (PROOF_RESULT_OUTCOMES as readonly string[]).includes(
      String(row.outcome),
    ) &&
    (["native_case", "aggregate_run"] as readonly string[]).includes(
      String(row.binding),
    ) &&
    (row.native_id === undefined || nonEmptyString(row.native_id)) &&
    validAttempts(row.attempts)
  );
}

/** Narrows a stored value to the five fingerprint component hashes. */
export function validFingerprintComponents(
  value: unknown,
): value is ProofFingerprintComponents {
  const row = isRecord(value) ? value : null;
  if (!row) return false;
  return (
    hex64(row.contract) &&
    hex64(row.integration) &&
    hex64(row.command) &&
    hex64(row.bindings) &&
    hex64(row.producer)
  );
}

/** Structural validation of one kibi.proof-receipt.v1 or v2 entry. */
export function validProofReceiptShape(
  testId: string,
  receipt: unknown,
): boolean {
  const row = isRecord(receipt) ? receipt : null;
  if (!row) return false;
  if (!(PROOF_RECEIPT_VERSIONS as readonly unknown[]).includes(row.version))
    return false;
  if (row.version === PROOF_RECEIPT_VERSION && !validV2Fields(row))
    return false;
  if (
    typeof row.receipt_id !== "string" ||
    !/^PR-[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(row.receipt_id)
  )
    return false;
  if (row.test_id !== testId) return false;
  if (
    !(["unit", "integration", "end_to_end"] as readonly string[]).includes(
      String(row.scope),
    )
  )
    return false;
  if (
    !(PROOF_RECEIPT_OUTCOMES as readonly string[]).includes(String(row.outcome))
  )
    return false;
  if (!hex64(row.code_snapshot) || !hex64(row.environment_hash)) return false;
  if (!hex64(row.artifact_digest)) return false;
  if (!hex64(row.contract_hash) || !hex64(row.fingerprint)) return false;
  if (row.binding_hash !== undefined && !hex64(row.binding_hash)) {
    return false;
  }
  if (!validFingerprintComponents(row.fingerprint_components)) return false;
  if (!nonEmptyString(row.integration_id)) return false;
  const producer = isRecord(row.producer) ? row.producer : null;
  if (!producer || !nonEmptyString(producer.name)) return false;
  if (producer.version !== undefined && !nonEmptyString(producer.version))
    return false;
  if (
    !Array.isArray(row.command_argv) ||
    row.command_argv.length === 0 ||
    !row.command_argv.every((argument) => nonEmptyString(argument))
  )
    return false;
  if (
    !(PROOF_RUN_OUTCOMES as readonly string[]).includes(String(row.run_outcome))
  )
    return false;
  if (
    !Array.isArray(row.proof_results) ||
    !row.proof_results.every(validReceiptProofResult)
  )
    return false;
  if (row.gaps !== undefined) {
    if (!Array.isArray(row.gaps)) return false;
    if (
      !row.gaps.every(
        (gap) =>
          isRecord(gap) &&
          nonEmptyString(gap.symbol_id) &&
          nonEmptyString(gap.target) &&
          nonEmptyString(gap.reason),
      )
    )
      return false;
  }
  const startedAt = timestamp(row.started_at);
  const finishedAt = timestamp(row.finished_at);
  if (startedAt === null || finishedAt === null) return false;
  return !finishedAtPrecedesStartedAt(startedAt, finishedAt);
}

function validV2Fields(row: Record<string, unknown>): boolean {
  if (!(PROOF_KINDS as readonly unknown[]).includes(row.kind)) return false;
  if (row.evidence_level !== "proved" && row.evidence_level !== "tested")
    return false;
  if (
    row.evidence_level === "proved" &&
    (row.outcome !== "passed" ||
      !isCertificateProofKind(row.kind) ||
      !isRecord(row.certificate) ||
      !hex64(row.certificate_digest) ||
      row.certificate_rejection !== undefined)
  )
    return false;
  if (row.certificate !== undefined && !isRecord(row.certificate)) return false;
  if (row.certificate_digest !== undefined && !hex64(row.certificate_digest))
    return false;
  if (
    row.certificate_rejection !== undefined &&
    !nonEmptyString(row.certificate_rejection)
  )
    return false;
  if (
    row.claim_bindings !== undefined &&
    !validClaimBindings(row.claim_bindings)
  )
    return false;
  if (row.case_witnesses !== undefined) {
    if (
      !Array.isArray(row.case_witnesses) ||
      row.case_witnesses.length > MAX_CASE_WITNESSES ||
      !row.case_witnesses.every(
        (entry) =>
          isRecord(entry) &&
          caseWitnessErrors({
            version: CASE_WITNESS_VERSION,
            test_id: "-",
            ...entry,
          }).length === 0,
      )
    )
      return false;
  }
  if (
    row.case_witnesses_truncated !== undefined &&
    row.case_witnesses_truncated !== true
  )
    return false;
  return true;
}

function validClaimBindings(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        nonEmptyString(entry.claim_key) &&
        (CLAIM_BINDING_VERDICTS as readonly unknown[]).includes(
          entry.binding,
        ) &&
        (entry.scope === undefined ||
          entry.scope === "code" ||
          entry.scope === "source" ||
          entry.scope === "harness" ||
          entry.scope === "intent") &&
        (entry.obligation === undefined || isRecord(entry.obligation)) &&
        (entry.reason === undefined || nonEmptyString(entry.reason)),
    )
  );
}

/**
 * Full-history validation for proof_receipts: unique ids, per-test binding,
 * supported scope, ordered timestamps, and structurally valid v1 or v2 entries.
 */
export function proofReceiptHistoryErrors(
  testId: string,
  verificationScope: unknown,
  receipts: readonly Readonly<Record<string, unknown>>[],
): readonly string[] {
  const errors: string[] = [];
  if (receipts.length > 0 && typeof verificationScope !== "string") {
    errors.push(
      "verification_scope is required when proof_receipts are present",
    );
  }
  const receiptIds = new Set<string>();
  let previousFinishedAt: number | null = null;
  for (const [index, receipt] of receipts.entries()) {
    const prefix = `proof_receipts[${index}]`;
    const priorFinishedAt = previousFinishedAt;
    const finishedAt = timestamp(receipt.finished_at);
    previousFinishedAt = finishedAt;
    const receiptId = receipt.receipt_id;
    if (typeof receiptId === "string") {
      if (receiptIds.has(receiptId)) {
        errors.push(`${prefix}.receipt_id duplicates '${receiptId}'`);
      }
      receiptIds.add(receiptId);
    }
    if (receipt.test_id !== testId) {
      errors.push(`${prefix}.test_id must equal '${testId}'`);
    }
    if (!validProofReceiptShape(testId, receipt)) {
      errors.push(
        `${prefix} must be a structurally valid kibi.proof-receipt.v2 (or v1) bound to '${testId}'`,
      );
      continue;
    }
    // A structurally valid receipt always has a finished_at timestamp.
    if (priorFinishedAt !== null && (finishedAt as number) <= priorFinishedAt) {
      errors.push(
        `${prefix}.finished_at must be strictly later than the previous receipt`,
      );
    }
  }
  return errors;
}

/** The current receipt must match the live scope, contract hash, and fingerprint. */
export function proofReceiptCurrentBindingErrors(
  testId: string,
  verificationScope: unknown,
  receipt: Readonly<Record<string, unknown>>,
  contract?: ProofContract,
  fingerprint?: string,
  components?: ProofFingerprintComponents,
): readonly string[] {
  const errors: string[] = [];
  if (receipt.test_id !== testId) {
    errors.push(`proof receipt test_id must equal '${testId}'`);
  }
  if (typeof verificationScope !== "string") {
    errors.push("verification_scope is required for current receipt evidence");
  } else if (receipt.scope !== verificationScope) {
    errors.push(
      `proof receipt scope must equal the current verification_scope '${verificationScope}'`,
    );
  }
  if (contract !== undefined) {
    if (typeof receipt.contract_hash === "string") {
      const expectedHash = proofContractHash(contract);
      if (receipt.contract_hash !== expectedHash) {
        errors.push(
          "proof receipt contract_hash does not match the current proof_contract",
        );
      }
    }
    if (
      fingerprint !== undefined &&
      typeof receipt.fingerprint === "string" &&
      receipt.fingerprint !== fingerprint
    ) {
      const drift =
        components !== undefined &&
        validFingerprintComponents(receipt.fingerprint_components)
          ? fingerprintDrift(receipt.fingerprint_components, components)
          : [];
      errors.push(
        `proof receipt fingerprint does not match the current effective execution fingerprint${
          drift.length > 0 ? ` (changed: ${drift.join(", ")})` : ""
        }`,
      );
    }
  }
  return errors;
}

/**
 * Hard schema cap on stored receipts per test. Ingest appends past this cap by
 * rotating: drop exactly the oldest receipts so the newest evidence stays
 * bound to the test without ever exceeding the cap.
 */
export const MAX_PROOF_RECEIPTS = 50;

function isCapRotation(
  previous: readonly Readonly<Record<string, unknown>>[],
  next: readonly Readonly<Record<string, unknown>>[],
): boolean {
  if (next.length !== MAX_PROOF_RECEIPTS) return false;
  if (previous.length < MAX_PROOF_RECEIPTS) return false;
  const preserved = MAX_PROOF_RECEIPTS - 1;
  for (let index = 0; index < preserved; index++) {
    if (
      canonicalJson(previous[previous.length - preserved + index]) !==
      canonicalJson(next[index])
    ) {
      return false;
    }
  }
  return true;
}

export function appendOnlyProofReceiptHistoryErrors(
  previous: readonly Readonly<Record<string, unknown>>[],
  next: readonly Readonly<Record<string, unknown>>[] | undefined,
): readonly string[] {
  if (previous.length === 0) return [];
  if (next === undefined) {
    return [
      "proof_receipts is append-only and cannot be removed from an existing test",
    ];
  }
  if (isCapRotation(previous, next)) return [];
  if (next.length < previous.length) {
    return [
      `proof_receipts is append-only: expected at least ${previous.length} historical receipt(s), received ${next.length}`,
    ];
  }
  for (const [index, receipt] of previous.entries()) {
    if (canonicalJson(next[index]) !== canonicalJson(receipt)) {
      return [
        `proof_receipts is append-only: historical receipt at index ${index} was changed, removed, or reordered`,
      ];
    }
  }
  return [];
}
