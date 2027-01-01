import { redactCredentialValues } from "../../credential-values.js";
import { MIGRATION_PLAN_REFUSED } from "../../operations/planning/migration-refusal.js";
import {
  BRANCH_STORE_STALE,
  staleStoreWarningNote,
} from "../../utils/content-freshness.js";
import { withWorkspaceRelativePaths } from "../../workspace-path.js";
import type { KibiResult, OperationEffect, OperationName } from "./types.js";

export {
  BranchResolutionFailure,
  GitRequired,
  KbRejection,
  codedErrorOf,
  isKbRejection,
  publicRejectionCode,
  retryOf,
} from "../../cli-errors.js";
export { redactCredentialValues } from "../../credential-values.js";
export {
  refusalWithoutCopies,
  withCallSecrets,
  withoutCopies,
  withoutFieldSecrets,
} from "./secret-echo.js";
export { prepareOperationInput } from "../../cli-validate.js";
export { withInputAliases } from "./input-aliases.js";
export {
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  RETRY_REASON,
  retryAction,
} from "./input-recovery.js";
export type { InputRecovery, RetryAction } from "./input-recovery.js";
export type { CodedErrorFields } from "../../cli-errors.js";

export const KIBI_PROTOCOL_VERSION = 1 as const;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const ENVELOPE_SEVERITIES = new Set(["info", "warning", "error"]);
const ENVELOPE_TEXT_FIELDS = [
  "code",
  "category",
  "suggestion",
  "file",
] as const;

/**
 * One diagnostic in the envelope's fixed shape (code, severity, message,
 * detail, category, suggestion, file). A gate diagnostic names itself by
 * `id` and its file by `path`; those become `code` and `file`, and every
 * other field (blocking, blocks, requirementIds, evidencePaths, ...) moves
 * into `detail`, so a caller keeps it without the envelope's schema
 * refusing the result.
 */
export function envelopeDiagnostic(
  entry: Record<string, unknown> & { message: string },
): KibiResult["diagnostics"][number] {
  const { message, severity, detail, id, path: filePath, ...rest } = entry;
  const shaped: Record<string, unknown> = { message };
  if (ENVELOPE_SEVERITIES.has(severity as string)) shaped.severity = severity;
  else if (severity !== undefined) rest.severity = severity;
  for (const field of ENVELOPE_TEXT_FIELDS) {
    const value = rest[field];
    if (typeof value === "string") {
      shaped[field] = value;
      delete rest[field];
    }
  }
  if (shaped.code === undefined && typeof id === "string") shaped.code = id;
  else if (id !== undefined) rest.id = id;
  if (shaped.file === undefined && typeof filePath === "string")
    shaped.file = filePath;
  else if (filePath !== undefined) rest.path = filePath;
  const extra = Object.keys(rest).length > 0;
  if (detail !== undefined && !extra) shaped.detail = detail;
  else if (extra)
    shaped.detail =
      detail === undefined
        ? rest
        : record(detail)
          ? { ...rest, ...detail }
          : { ...rest, detail };
  return shaped as KibiResult["diagnostics"][number];
}

function diagnostics(value: unknown): KibiResult["diagnostics"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry === "string")
      return [{ message: entry, severity: "warning" as const }];
    if (!record(entry) || typeof entry.message !== "string") return [];
    return [
      envelopeDiagnostic(
        entry as Record<string, unknown> & { message: string },
      ),
    ];
  });
}

// Discovery operations whose empty answer may come from an uncompiled store.
const STORE_READ_OPERATIONS = new Set(["kb_search", "kb_query"]);

/**
 * A search or query answered from a branch store that was never compiled
 * reads an empty KB. The payload already names the store state; the envelope
 * also raises it as a warning, so a caller that reads only `status` and
 * `diagnostics` does not take the empty answer as "nothing governs this".
 */
function uncompiledStoreDiagnostics(
  operation: string,
  row: Record<string, unknown> | undefined,
): KibiResult["diagnostics"] {
  const store = row?.branchStore;
  if (
    !STORE_READ_OPERATIONS.has(operation) ||
    !record(store) ||
    store.state !== "not_compiled"
  )
    return [];
  return [
    {
      ...(typeof store.code === "string" ? { code: store.code } : {}),
      severity: "warning",
      message: `${typeof store.detail === "string" ? `${store.detail} ` : ""}An empty answer here does not mean no requirement governs this; run \`kibi sync\` and ask again.`,
    },
  ];
}

function staleStoreDiagnostics(
  operation: string,
  row: Record<string, unknown> | undefined,
): KibiResult["diagnostics"] {
  if (!STORE_READ_OPERATIONS.has(operation)) return [];
  const meta = row?.meta;
  if (!record(meta) || meta.syncState !== "stale") return [];
  // Number.isInteger is false for anything but a whole number.
  const reported = meta.staleReasonCount as number;
  const count =
    Number.isInteger(reported) && reported > 0
      ? reported
      : Array.isArray(meta.staleReasons)
        ? Math.max(1, meta.staleReasons.length)
        : 1;
  const paths = Array.isArray(meta.staleReasons)
    ? meta.staleReasons.flatMap((reason) =>
        record(reason) && typeof reason.path === "string" ? [reason.path] : [],
      )
    : [];
  // rationale: no reason list means no codes; the mutant's one-string list is
  // no untracked or quarantine code, so the note reads the same either way.
  // Stryker disable ArrayDeclaration
  const codes = Array.isArray(meta.staleReasons)
    ? meta.staleReasons.map((reason) => (record(reason) ? reason.code : null))
    : [];
  // Stryker restore ArrayDeclaration
  return [
    {
      code: BRANCH_STORE_STALE,
      severity: "warning",
      message: staleStoreWarningNote(count, paths, codes),
    },
  ];
}

function nextActions(value: unknown): KibiResult["nextActions"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (
      !record(entry) ||
      typeof entry.operation !== "string" ||
      typeof entry.reason !== "string"
    )
      return [];
    return [
      {
        operation: entry.operation,
        input: entry.input,
        reason: entry.reason,
        required: entry.required === true,
      },
    ];
  });
}

export function failedEffectStatus(
  effect: OperationEffect,
  failure: Record<string, unknown>,
): KibiResult["effects"][number] {
  return {
    kind: effect,
    status: "failed",
    detail: failure.detail,
    ...(typeof failure.errorCode === "string"
      ? { errorCode: failure.errorCode }
      : {}),
  };
}

// null: the operation completed.
type EffectOutcome =
  | { readonly kind: "failed"; readonly errorCode?: string }
  | { readonly kind: "not_attempted" }
  | null;

function effectOutcome(
  status: KibiResult["status"],
  options: {
    readonly attempted?: boolean;
    readonly error?: KibiResult["error"];
  },
): EffectOutcome {
  if (status !== "error") return null;
  if (options.attempted === false) return { kind: "not_attempted" };
  return options.error
    ? { kind: "failed", errorCode: options.error.code }
    : { kind: "failed" };
}

function effectStatus(
  effect: OperationEffect,
  data: Record<string, unknown> | undefined,
  outcome: EffectOutcome,
): KibiResult["effects"][number] {
  const failures = data?.effectFailures;
  if (Array.isArray(failures)) {
    const failure = failures.find(
      (entry) => record(entry) && entry.kind === effect,
    );
    if (record(failure)) return failedEffectStatus(effect, failure);
  }
  // A plan-only result declares the effects it left to a later call.
  if (
    Array.isArray(data?.skippedEffects) &&
    data.skippedEffects.includes(effect)
  ) {
    return { kind: effect, status: "not_applicable" };
  }
  // An error envelope must never claim a declared effect completed: the
  // operation either never ran or stopped before reporting its effects.
  if (outcome?.kind === "not_attempted") {
    return { kind: effect, status: "not_applicable" };
  }
  if (outcome?.kind === "failed") {
    return {
      kind: effect,
      status: "failed",
      ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
    };
  }
  return { kind: effect, status: "completed" };
}

function extraFailedEffects(
  declared: readonly OperationEffect[],
  data: Record<string, unknown> | undefined,
): KibiResult["effects"] {
  const failures = data?.effectFailures;
  if (!Array.isArray(failures)) return [];
  const seen = new Set(declared);
  return failures.flatMap((entry) => {
    if (
      !record(entry) ||
      typeof entry.kind !== "string" ||
      seen.has(entry.kind as OperationEffect)
    ) {
      return [];
    }
    seen.add(entry.kind as OperationEffect);
    return [
      {
        kind: entry.kind,
        status: "failed" as const,
        detail: entry.detail,
        ...(typeof entry.errorCode === "string"
          ? { errorCode: entry.errorCode }
          : {}),
      },
    ];
  });
}

/** The envelope error code of a kb_upsert dry run on an invalid payload. */
export const UPSERT_DRY_RUN_INVALID = "UPSERT_DRY_RUN_INVALID" as const;

export function resultVersion(spec: {
  readonly name: OperationName | string;
  readonly resultVersion?: string;
}): string {
  return spec.resultVersion ?? `kibi.${spec.name}.v1`;
}

function refusalDetail(row: Record<string, unknown>): string {
  const failure = Array.isArray(row.actionResults)
    ? row.actionResults.find(
        (entry) => record(entry) && entry.outcome === "failed",
      )
    : undefined;
  return record(failure) && typeof failure.detail === "string"
    ? failure.detail
    : "";
}

/** A next action with the files of its input named as the workspace does. */
function offeredAction<A>(action: A, workspaceRoot: string | undefined): A {
  if (workspaceRoot === undefined || !record(action)) return action;
  const input = withWorkspaceRelativePaths(workspaceRoot, action.input);
  return input === action.input ? action : { ...action, input };
}

/** A payload that names its own next steps, with their files named likewise. */
function withOfferedPaths<T>(data: T, workspaceRoot: string | undefined): T {
  if (!record(data) || !Array.isArray(data.nextActions)) return data;
  const given: readonly unknown[] = data.nextActions;
  const offered = given.map((action) => offeredAction(action, workspaceRoot));
  return offered.every((action, index) => action === given[index])
    ? data
    : { ...data, nextActions: offered };
}

/** `list` with `more` after it; `list` itself when there is nothing more. */
/** Each next action once: one equal to an earlier action is left out. */
export function distinctActions<T>(actions: readonly T[]): T[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    const key = JSON.stringify(action);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function appended<T>(list: readonly T[], more: readonly T[] | undefined) {
  return more === undefined || more.length === 0 ? list : [...list, ...more];
}

/**
 * The error as given, unless its message quotes an issued key from what was
 * sent, an id or a missing endpoint: that is replaced.
 */
function withoutIssuedValues<E extends { readonly message: string }>(
  error: E,
): E {
  const message = redactCredentialValues(error.message, "<redacted>", "text");
  return message === error.message ? error : { ...error, message };
}

export function toKibiResult<T>(
  spec: {
    readonly name: OperationName | string;
    readonly effects: readonly OperationEffect[];
    readonly resultVersion?: string;
  },
  data: T,
  options: Partial<
    Pick<KibiResult<T>, "status" | "diagnostics" | "nextActions" | "error">
  > & {
    /**
     * False when the operation was rejected before it ran (invalid input),
     * so an error envelope reports its effects as not applicable rather than
     * failed.
     */
    readonly attempted?: boolean;
    /** Diagnostics added after the operation's own (a size-budget cut). */
    readonly appendDiagnostics?: KibiResult["diagnostics"];
    /** Next actions added after the operation's own (paging on). */
    readonly appendNextActions?: KibiResult["nextActions"];
    /**
     * The workspace the call ran in: the next actions name its files relative
     * to it, however the caller spelled them.
     */
    readonly workspaceRoot?: string | undefined;
  } = {},
): KibiResult<T> {
  const row = record(data) ? data : undefined;
  // A migration plan whose actions were all refused changed nothing: it is
  // an error, not a success that needs reconciliation.
  const migrationRefused =
    row?.version === "kibi.migration-apply-result.v1" &&
    row.outcome === "refused";
  // A kb_upsert dry run that finds the payload invalid reports what the
  // write would do: refuse it. Its data still carries the errors.
  const dryRunInvalid = row?.dryRun === true && row.valid === false;
  let status = options.status;
  if (!status) {
    status = "success";
    if (row?.status === "committed_with_repairs")
      status = "committed_with_repairs";
    if (row?.status === "rejected" || migrationRefused || dryRunInvalid)
      status = "error";
  }
  const terminalError = dryRunInvalid
    ? {
        code: UPSERT_DRY_RUN_INVALID,
        message:
          `Dry run: kb_upsert would refuse this payload; nothing was written. ${Array.isArray(row.errors) ? row.errors.map(String).join("; ") : ""}`.trim(),
        retryable: false,
      }
    : row?.status === "rejected"
      ? {
          code: "BOOTSTRAP_PLAN_REJECTED",
          message:
            "Bootstrap stopped at a deterministic failure. Inspect actionResults for committed actions and re-plan from the current state.",
          retryable: false,
        }
      : migrationRefused
        ? {
            code: MIGRATION_PLAN_REFUSED,
            message:
              `Migration plan refused; nothing was changed. ${refusalDetail(row)}`.trim(),
            retryable: false,
          }
        : undefined;
  const failure = options.error ?? terminalError;
  const resultError = failure && withoutIssuedValues(failure);
  const outcome = effectOutcome(
    status,
    (migrationRefused || dryRunInvalid) && options.attempted === undefined
      ? { ...options, attempted: false }
      : options,
  );
  const envelopeData = withOfferedPaths(
    withoutLiftedNextActions(spec, data),
    options.workspaceRoot,
  );
  const envelopeEffects = [
    ...spec.effects.map((effect) => effectStatus(effect, row, outcome)),
    ...extraFailedEffects(spec.effects, row),
  ];
  const envelopeDiagnostics = appended(
    options.diagnostics ?? [
      ...diagnostics(row?.diagnostics),
      ...uncompiledStoreDiagnostics(String(spec.name), row),
      ...staleStoreDiagnostics(String(spec.name), row),
    ],
    options.appendDiagnostics,
  );
  const envelopeActions = distinctActions(
    [
      ...(options.nextActions ??
        (KEEPS_NEXT_ACTIONS_IN_DATA.has(spec.name)
          ? []
          : nextActions(row?.nextActions))),
      ...(options.appendNextActions ?? []),
    ].map((action) => offeredAction(action, options.workspaceRoot)),
  );
  const head = {
    kibiProtocol: KIBI_PROTOCOL_VERSION,
    operation: spec.name as OperationName,
    resultVersion: resultVersion(spec),
    status,
  };
  const tail = {
    ...(resultError ? { error: resultError } : {}),
  };
  // A step the result requires first is read before the data: a long data
  // would otherwise put it past what an agent reads.
  return envelopeActions[0]?.required === true
    ? {
        ...head,
        nextActions: envelopeActions,
        data: envelopeData,
        effects: envelopeEffects,
        diagnostics: envelopeDiagnostics,
        ...tail,
      }
    : {
        ...head,
        data: envelopeData,
        effects: envelopeEffects,
        diagnostics: envelopeDiagnostics,
        nextActions: envelopeActions,
        ...tail,
      };
}

/**
 * A kb_upsert or kb_record result names its next steps once, in
 * `data.nextActions`, where each step also carries the `code` of the check
 * rule it answers; the envelope does not repeat them.
 */
const KEEPS_NEXT_ACTIONS_IN_DATA: ReadonlySet<string> = new Set([
  "kb_upsert",
  "kb_record",
]);

/** Operations whose payload names its next steps in `nextActions`, which the envelope lifts. */
const LIFTS_NEXT_ACTIONS: ReadonlySet<string> = new Set([
  "kb_search",
  "kb_query",
  "kb_review_firm_edit",
  "kb_compile_intent",
]);

/**
 * A kb_search, kb_query, kb_review_firm_edit or kb_compile_intent payload names its next steps
 * in `nextActions`, and the envelope lifts them to its own top-level field.
 * The copy in the data would show the same steps twice to a host that reads
 * the whole result, so it is dropped.
 */
function withoutLiftedNextActions<T>(
  spec: { readonly name: string },
  data: T,
): T {
  if (
    !LIFTS_NEXT_ACTIONS.has(spec.name) ||
    !record(data) ||
    !("nextActions" in data)
  )
    return data;
  const { nextActions: _lifted, ...rest } = data;
  return rest as T;
}

export function operationData(value: unknown): unknown {
  if (record(value) && "structuredContent" in value) {
    return value.structuredContent;
  }
  return value;
}

export interface NormalizedResultPayload {
  /** The versioned KibiResult envelope, when the result carries one. */
  readonly envelope?: Record<string, unknown>;
  /** The operation payload that operation-specific telemetry fields read. */
  readonly data?: Record<string, unknown>;
}

/**
 * Resolve a tool result into its envelope and its operation payload.
 *
 * Callers hand results over in two shapes: MCP tool handlers pass the bare
 * `toKibiResult` envelope, while some CLI and SDK routes wrap it as
 * `{ structuredContent }`.  Deriving telemetry from the wrong shape silently
 * yields an absent payload, so both shapes resolve here instead of at each
 * call site.  An unresolvable payload stays `undefined` so callers can record
 * the count as unknown rather than as zero.
 */
export function normalizeResultPayload(
  result: unknown,
): NormalizedResultPayload {
  if (!record(result)) return {};
  const candidate = record(result.structuredContent)
    ? result.structuredContent
    : result;
  if (candidate.kibiProtocol !== KIBI_PROTOCOL_VERSION) {
    return { data: candidate };
  }
  return {
    envelope: candidate,
    ...(record(candidate.data) ? { data: candidate.data } : {}),
  };
}

function readPayloadCount(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  // Some transports serialize counts as strings; an absent or unparseable
  // value stays null so it is never coerced to a plausible zero.
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Record a count that could not be read as unknown rather than as zero.
 *
 * A missing payload and an empty result are different facts, and collapsing
 * them hides retrieval failures behind a plausible "0 results" row. Both the
 * MCP and CLI diagnostic loggers derive counts here so the two surfaces stay
 * at parity.
 */
export function appendPayloadCountField(
  fields: Record<string, unknown>,
  countKey: string,
  noun: string,
  payload: Record<string, unknown> | undefined,
): void {
  const count = readPayloadCount(payload?.count);
  fields[countKey] = count;
  fields.result_summary =
    count === null ? `${noun} count unavailable` : `${count} ${noun}`;
}

export {
  RESULT_BUDGET_CHARS,
  RESULT_CEILING_CHARS,
  RESULT_TOO_LARGE,
  RESULT_TRUNCATED,
  fitOperationResult,
} from "./result-budget.js";
