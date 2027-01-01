import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  type DiagnosticUsageLog,
  appendDiagnosticLine,
  diagnosticRunFields,
  findDiagnosticUsageLog,
  resolveDiagnosticUsageLogPath,
} from "@getkibi/agent-core/diagnostic-log-path";
import { detectTelemetryHost } from "@getkibi/agent-core/usage-telemetry";
import { redactCredentialValues } from "../credential-values.js";
import {
  withoutCopies,
  withoutFieldSecrets,
} from "./operations/secret-echo.js";

import {
  appendPayloadCountField,
  normalizeResultPayload,
} from "./operations/result-envelope.js";
import { type SearchTrace, searchUsageFields } from "./search-usage.js";

export interface DiagnosticUsageInput {
  readonly workspaceRoot: string;
  readonly tool: string;
  readonly businessArgs: Readonly<Record<string, unknown>>;
  readonly telemetry: Readonly<Record<string, unknown>> | null;
  readonly startedAt: Date;
  readonly finishedAt?: Date;
  readonly status: "success" | "error";
  readonly result?: unknown;
  readonly error?: string;
  readonly requestId?: string;
  readonly logPath?: string;
  /** What a kb_search recorded about its ranking, in diagnostic mode. */
  readonly searchTrace?: SearchTrace;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "_diagnostic_telemetry")
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, canonicalValue(child)]),
  );
}

export function diagnosticMutationFingerprint(
  args: Readonly<Record<string, unknown>>,
): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalValue(args)))
    .digest("hex");
}

function appendMutationFields(
  fields: Record<string, unknown>,
  args: Readonly<Record<string, unknown>>,
): void {
  fields.mutation_fingerprint = diagnosticMutationFingerprint(args);
  const type = typeof args.type === "string" ? args.type : "unknown";
  const id = typeof args.id === "string" ? args.id : "unknown";
  fields.mutation_target = `${type}:${id}`;
}

function appendSemanticFields(
  fields: Record<string, unknown>,
  receipt: unknown,
): void {
  if (!isRecord(receipt)) return;
  const inventory = isRecord(receipt.inventory_contract)
    ? receipt.inventory_contract
    : undefined;
  if (typeof inventory?.source_hash === "string") {
    fields.semantic_source_hash = inventory.source_hash;
  }
  if (typeof receipt.logic_readiness === "string") {
    fields.semantic_logic_readiness = receipt.logic_readiness;
  }
  if (typeof receipt.candidate_lane === "string") {
    fields.semantic_candidate_lane = receipt.candidate_lane;
  }
}

const RECEIPT_GAP_CODES = new Set([
  "missing_proof_receipt",
  "stale_proof_receipt",
  "failed_proof_receipt",
  "invalid_proof_receipt",
  "proof_contract_mismatch",
  "proof_snapshot_unavailable",
]);

const MAX_COVERAGE_RECEIPT_GAPS = 50;

/** Tests whose receipt was proven under another fingerprint, with the drifted components. */
function fingerprintDriftDetails(
  evidence: unknown,
): readonly { testId: string; components: readonly string[] }[] {
  if (!Array.isArray(evidence)) return [];
  return evidence
    .flatMap((item) => {
      const row = isRecord(item) ? item : {};
      const components = stringArray(row.fingerprintDrift);
      return components.length > 0 && typeof row.testId === "string"
        ? [{ testId: row.testId, components }]
        : [];
    })
    .sort((left, right) => left.testId.localeCompare(right.testId));
}

function coverageReceiptGapDetails(rows: readonly Record<string, unknown>[]): {
  readonly details: readonly Record<string, unknown>[];
  readonly total: number;
  readonly truncated: boolean;
} {
  const details = rows
    .flatMap((row) => {
      const codes = [...new Set(stringArray(row.proofGaps))]
        .filter((code) => RECEIPT_GAP_CODES.has(code))
        .sort();
      if (codes.length === 0) return [];
      const stages = isRecord(row.proofStages) ? row.proofStages : undefined;
      const passingE2e = isRecord(stages?.passingE2e)
        ? stages.passingE2e
        : undefined;
      const testIds = [
        "missingReceiptTests",
        "staleReceiptTests",
        "failedReceiptTests",
        "invalidReceiptTests",
        "contractMismatchReceiptTests",
        "snapshotUnavailableTests",
      ].flatMap((key) => stringArray(passingE2e?.[key]));
      const requirementId = typeof row.id === "string" ? row.id : "unknown";
      const drift = fingerprintDriftDetails(passingE2e?.receiptEvidence);
      return [
        {
          requirementId,
          testIds: [...new Set(testIds)].sort(),
          codes,
          ...(drift.length > 0 ? { fingerprintDrift: drift } : {}),
        },
      ];
    })
    .sort((left, right) =>
      left.requirementId.localeCompare(right.requirementId),
    );
  return {
    details: details.slice(0, MAX_COVERAGE_RECEIPT_GAPS),
    total: details.length,
    truncated: details.length > MAX_COVERAGE_RECEIPT_GAPS,
  };
}

function appendCoverageFields(
  fields: Record<string, unknown>,
  args: Readonly<Record<string, unknown>>,
  result: Record<string, unknown>,
): void {
  const rows = Array.isArray(result.rows) ? result.rows.filter(isRecord) : [];
  const summary = isRecord(result.summary) ? result.summary : {};
  const gapCodes = rows.flatMap((row) => stringArray(row.proofGaps));
  const repairPlan = isRecord(result.repairPlan)
    ? result.repairPlan
    : undefined;
  const scope = isRecord(repairPlan?.scope) ? repairPlan.scope : undefined;
  fields.coverage_by = typeof args.by === "string" ? args.by : "req";
  fields.coverage_requirement_count = Number(summary.total ?? rows.length);
  fields.coverage_tested_count = Number(summary.proofTested ?? 0);
  fields.coverage_proof_missing_count = Number(summary.proofMissing ?? 0);
  fields.coverage_proof_gap_count = gapCodes.length;
  fields.coverage_gap_codes = [...new Set(gapCodes)].sort();
  fields.coverage_receipt_gap_count = gapCodes.filter((code) =>
    RECEIPT_GAP_CODES.has(code),
  ).length;
  const receiptGaps = coverageReceiptGapDetails(rows);
  fields.coverage_receipt_gaps = receiptGaps.details;
  fields.coverage_receipt_gap_total = receiptGaps.total;
  fields.coverage_receipt_gaps_truncated = receiptGaps.truncated;
  if (typeof scope?.complete === "boolean") {
    fields.coverage_scope_complete = scope.complete;
  }
}

export function deriveDiagnosticUsageFields(
  tool: string,
  args: Readonly<Record<string, unknown>>,
  telemetry: Readonly<Record<string, unknown>> | null,
  result: unknown,
): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    telemetry_status: telemetry ? "provided" : "missing",
  };
  if (telemetry) {
    fields.telemetry_is_autonomous = telemetry.is_autonomous ?? null;
    fields.telemetry_confidence_score = telemetry.confidence_score ?? null;
    fields.telemetry_attempt_number = telemetry.attempt_number ?? null;
    if (typeof telemetry.session_id === "string") {
      fields.session_id = telemetry.session_id;
    }
    if (typeof telemetry.actor_id === "string") {
      fields.actor_id = telemetry.actor_id;
    }
  }

  const { envelope, data: structured } = normalizeResultPayload(result);
  if (envelope) {
    fields.protocol_version = envelope.kibiProtocol;
    fields.result_version =
      typeof envelope.resultVersion === "string"
        ? envelope.resultVersion
        : null;
    fields.result_status =
      typeof envelope.status === "string" ? envelope.status : null;
    fields.effect_failures = Array.isArray(envelope.effects)
      ? envelope.effects.filter(
          (effect) => isRecord(effect) && effect.status === "failed",
        )
      : [];
    fields.followed_next_actions = Array.isArray(
      telemetry?.followed_next_actions,
    )
      ? telemetry.followed_next_actions
      : [];
    fields.unsafe_original_retry = telemetry?.unsafe_original_retry === true;
  }
  if (tool === "kb_query" || tool === "kb_search") {
    appendPayloadCountField(fields, "result_count", "results", structured);
    if (typeof fields.result_count === "number") {
      fields.zero_results = fields.result_count === 0;
    }
  }
  if (tool === "kb_check") {
    appendPayloadCountField(
      fields,
      "violation_count",
      "violations",
      structured,
    );
    fields.requested_rules = Array.isArray(args.rules) ? args.rules : [];
  }
  if (tool === "kb_coverage" && structured) {
    appendCoverageFields(fields, args, structured);
    fields.result_summary = `${String(
      fields.coverage_tested_count,
    )} tested; ${String(fields.coverage_proof_gap_count)} proof gaps`;
  }
  if (tool === "kb_semantic_advisor" && structured) {
    appendSemanticFields(fields, structured.receipt);
  }
  if (tool === "kb_validate_upsert") {
    appendMutationFields(fields, args);
    fields.validation_valid = structured?.valid === true;
    appendSemanticFields(fields, structured?.semanticAdvisor);
  }
  if (tool === "kb_upsert") {
    appendMutationFields(fields, args);
    appendSemanticFields(fields, structured?.semanticAdvisor);
  }
  if (!fields.result_summary) fields.result_summary = `${tool} completed`;
  return fields;
}

/**
 * Whether the operator opted into usage telemetry through the environment.
 *
 * `KIBI_DIAGNOSTIC_MODE` is the one opt-in shared with the MCP server, so a
 * single setting covers both peer surfaces. `KIBI_CLI_DIAGNOSTIC_MODE` is the
 * older CLI-only spelling and keeps working.
 */
export function diagnosticEnvOptIn(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"].some((key) => {
    const value = env[key]?.trim().toLowerCase();
    return value === "1" || value === "true";
  });
}

/**
 * The host that ran this CLI call, detected as usage telemetry detects it:
 * an explicit `KIBI_HOST`/`KIBI_MCP_HOST`, the variables each agent host
 * sets for the shells it runs (Claude Code, Cursor, Codex, Gemini CLI,
 * OpenCode) or the `AI_AGENT` convention. Anything else stays `unknown`.
 */
export function diagnosticCliHost(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return detectTelemetryHost(env) ?? "unknown";
}

/**
 * The log a command reads back: a run's file under `KIBI_DIAGNOSTIC_DIR`
 * while diagnostic mode is on, else `.kb/usage.log`. Reading starts no run.
 */
export function currentUsageLog(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  argv: readonly string[] = process.argv,
): DiagnosticUsageLog {
  const on =
    diagnosticEnvOptIn(env) ||
    // Set by the MCP server, which may have been opted in by its flag.
    env.KIBI_MCP_DIAGNOSTIC_MODE === "1" ||
    argv.includes("--diagnostic-mode");
  // Without a folder the lookup answers `.kb/usage.log` itself.
  return findDiagnosticUsageLog(workspaceRoot, on ? env : {});
}

function manifestVersion(manifestPath: string): string | null {
  try {
    const parsed: unknown = JSON.parse(String(readFileSync(manifestPath)));
    return isRecord(parsed) && typeof parsed.version === "string"
      ? parsed.version
      : null;
  } catch {
    // An unreadable manifest leaves the version unknown.
    return null;
  }
}

/**
 * The `version` of the nearest `package.json` at or above `startDir`, or
 * null when there is none or it carries no string version.
 */
export function nearestPackageVersion(startDir: string): string | null {
  let current = startDir;
  while (true) {
    const candidate = path.join(current, "package.json");
    if (existsSync(candidate)) return manifestVersion(candidate);
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function cliPackageVersion(): string | null {
  return nearestPackageVersion(path.dirname(fileURLToPath(import.meta.url)));
}

export function appendCliDiagnosticUsage(input: DiagnosticUsageInput): void {
  const finishedAt = input.finishedAt ?? new Date();
  const requestId = input.requestId ?? `cli-${randomUUID()}`;
  const logPath =
    input.logPath ??
    process.env.KIBI_CLI_DIAGNOSTIC_USAGE_LOG_PATH ??
    resolveDiagnosticUsageLogPath(input.workspaceRoot);
  appendDiagnosticLine(
    logPath,
    // A refused write is logged with its arguments; no secret value is kept.
    `${JSON.stringify(
      withoutCopies(
        redactCredentialValues(
          withoutFieldSecrets(
            {
              timestamp: finishedAt.toISOString(),
              request_id: requestId,
              tool: input.tool,
              interface: "cli_json",
              host: diagnosticCliHost(),
              package_version: cliPackageVersion(),
              workspace_root: input.workspaceRoot,
              telemetry: input.telemetry,
              business_args: input.businessArgs,
              status: input.status,
              started_at: input.startedAt.toISOString(),
              finished_at: finishedAt.toISOString(),
              duration_ms: finishedAt.getTime() - input.startedAt.getTime(),
              active_branch: process.env.KIBI_BRANCH ?? null,
              ...(input.error ? { error_message: input.error } : {}),
              ...diagnosticRunFields(input.workspaceRoot),
              ...(input.tool === "kb_search"
                ? searchUsageFields({
                    workspaceRoot: input.workspaceRoot,
                    args: input.businessArgs,
                    result: input.result,
                    trace: input.searchTrace,
                  })
                : {}),
              ...deriveDiagnosticUsageFields(
                input.tool,
                input.businessArgs,
                input.telemetry,
                input.result,
              ),
            },
            "<redacted>",
          ),
          "<redacted>",
        ),
        input.businessArgs,
      ),
    )}\n`,
  );
}
