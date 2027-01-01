import type { EngineLimitExceeded } from "../../engine-limits.js";
import type { CapabilityRegistry } from "../../plugins/registry.js";
import type { PrologErrorRecord } from "../../prolog/error-terms.js";
import type {
  EngineRpcMethod,
  EngineRpcParams,
  EngineRpcResponse,
} from "../../prolog/rpc-protocol.js";
import type { BranchAttachment } from "../../utils/branch-resolver.js";
import type { SearchTrace } from "../search-usage.js";
import type { OperationEffect } from "./types.js";

export type { OperationEffect } from "./types.js";
export type { CapabilityRegistry } from "../../plugins/registry.js";

/** Lazy or pre-materialized capability-plugin registry for an operation. */
export type OperationPlugins =
  | CapabilityRegistry
  | (() => Promise<CapabilityRegistry>);

export type PrologQueryResult = {
  readonly success: boolean;
  readonly bindings: Readonly<Record<string, string>>;
  readonly error?: string;
  /** Structured error term when the failure crossed a kb.pl throw site. */
  readonly errorRecord?: PrologErrorRecord;
  /** Set when the engine stopped a bounded read at its limit. */
  readonly limitExceeded?: EngineLimitExceeded;
};

export type PrologEntityQueryInput = Readonly<{
  type?: string;
  id?: string;
  tags?: readonly string[];
  sourceFile?: string;
  limit: number;
  offset: number;
}>;

export type PrologEntityQueryResult = Readonly<{
  entities: readonly Record<string, unknown>[];
  count: number;
  /**
   * Matched ids the page consumed from its offset: the entities returned plus
   * ids without an entity, up to where the page ended at its byte budget.
   * Absent from ports that do not report it, which consumed one id per entity.
   */
  consumed?: number;
}>;

export type PrologSearchQueryInput = Readonly<{
  query: string;
  type?: string;
  /** Candidate bound before deterministic TypeScript ranking. */
  limit: number;
  offset: number;
}>;

export type PrologSearchQueryResult = Readonly<{
  entities: readonly Record<string, unknown>[];
  count: number;
}>;

/** Goal-free, versioned commands accepted by the journaled engine. */
export type EngineCommandV1 =
  | Readonly<{ version: 1; kind: "status" }>
  | Readonly<{
      version: 1;
      kind: "rpc";
      /** One of the forwarded read-only RPC methods. */
      method: string;
      params: Readonly<Record<string, unknown>>;
    }>
  | Readonly<{
      version: 1;
      kind: "entities";
      type?: string;
      id?: string;
      tags?: readonly string[];
      sourceFile?: string;
      limit: number;
      offset: number;
    }>
  | Readonly<{
      version: 1;
      kind: "search";
      query: string;
      type?: string;
      limit: number;
      offset: number;
    }>
  | Readonly<{ version: 1; kind: "checkpoint" }>
  | Readonly<{ version: 1; kind: "compact" }>
  | Readonly<{ version: 1; kind: "save" }>
  | Readonly<{ version: 1; kind: "check"; rule?: string }>
  | Readonly<{ version: 1; kind: "certificates"; action: "write" }>
  | Readonly<{
      version: 1;
      kind: "certificates";
      action: "verify";
      bundle: string;
    }>
  | Readonly<{
      version: 1;
      kind: "relationship";
      action: "assert" | "retract";
      type: string;
      from: string;
      to: string;
    }>
  | Readonly<{
      version: 1;
      kind: "persistence";
      action: "checkpoint" | "compact" | "save" | "export";
      targetDirectory?: string;
    }>
  | Readonly<{
      version: 1;
      kind: "lifecycle";
      action: "stop" | "cancel";
      requestId?: number;
    }>
  | Readonly<{ version: 1; kind: "stop" }>
  | Readonly<{ version: 1; kind: "cancel"; requestId: number }>;

export interface EnginePort {
  execute<T = PrologQueryResult>(
    command: EngineCommandV1,
    signal?: AbortSignal,
  ): Promise<T>;
}

export interface PrologPort {
  query(goal: string, signal?: AbortSignal): Promise<PrologQueryResult>;
  /** True when each query is isolated and must include its module load. */
  oneShotMode?: boolean;
  /** Optional index-backed page query supplied by the journaled engine. */
  queryEntities?(
    input: PrologEntityQueryInput,
    signal?: AbortSignal,
  ): Promise<PrologEntityQueryResult>;
  /** Optional normalized-token candidate lookup supplied by the engine. */
  searchEntities?(
    input: PrologSearchQueryInput,
    signal?: AbortSignal,
  ): Promise<PrologSearchQueryResult>;
  nextSolution(): Promise<PrologQueryResult | null>;
  invalidateCache?(): void;
  save(signal?: AbortSignal): Promise<PrologQueryResult>;
  /** Present on the journaled engine; used to distinguish a persistent port from one-shot SWI. */
  storageStatus?(): Promise<PrologQueryResult>;
  /** Typed public freshness query; avoids exposing module loading over RPC. */
  queryStatusJson?(signal?: AbortSignal): Promise<PrologQueryResult>;
  /** Typed JSON-RPC call; the journaled engine forwards read-only methods. */
  rpc?<M extends EngineRpcMethod>(
    method: M,
    params: EngineRpcParams<M>,
  ): Promise<EngineRpcResponse<M>>;
}

export type FilesystemStat = {
  readonly isFile: () => boolean;
  readonly isDirectory: () => boolean;
};

export interface FilesystemPort {
  readFile(path: string): Promise<string>;
  writeFile(path: string, data: string): Promise<void>;
  /** Optional workspace globbing used by source-posture classifiers. */
  glob?(
    patterns: readonly string[],
    options: { readonly cwd: string; readonly includeIgnored?: boolean },
  ): Promise<readonly string[]>;
  /** Replace a file atomically when the host filesystem supports it. */
  rename?(from: string, to: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  stat(path: string): Promise<FilesystemStat>;
  /** Optional destructive primitive used only to roll back newly-created files. */
  unlink?(path: string): Promise<void>;
  /**
   * Flush a file's (or directory's) contents to stable storage when the host
   * supports it. Atomic plan application calls it on staged files before the
   * rename that publishes them.
   */
  fsync?(path: string): Promise<void>;
}

export interface GitPort {
  /** Optional low-level Git probes; the journaled runtime may provide them. */
  revParse?(...args: readonly string[]): Promise<string>;
  showToplevel?(): Promise<string>;
  workspaceSnapshot?(workspaceRoot: string): Promise<WorkspaceSnapshot>;
}

export type WorkspaceSnapshot = Readonly<{
  version: "kibi.workspace-snapshot.v2";
  hash: string;
  /** True only when at least one change can alter the verification snapshot. */
  dirty: boolean;
  fileCount: number;
  readonly changes?: readonly {
    readonly path: string;
    readonly status: string;
    readonly snapshotRelevant: boolean;
  }[];
  readonly changeCount?: number;
  readonly changesTruncated?: boolean;
}>;

export interface NetworkPort {
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
}

export type Clock = () => Date;

/** One progress report from a long-running operation (for example one applied plan action). */
export type OperationProgress = Readonly<{
  progress: number;
  total?: number;
  message?: string;
}>;

/** Host callback for progress reports; MCP forwards them as notifications/progress. */
export type ProgressReporter = (progress: OperationProgress) => void;

export type RuntimeOptions = {
  readonly workspaceRoot?: string;
  readonly signal?: AbortSignal;
  readonly clock?: Clock;
  readonly prolog?: PrologPort;
  readonly fs?: FilesystemPort;
  readonly git?: GitPort;
  readonly net?: NetworkPort;
  /** Optional injectable capability registry (or lazy factory). */
  readonly plugins?: OperationPlugins;
  /** Optional progress sink for long-running operations. */
  readonly onProgress?: ProgressReporter;
  /** Where kb_search records how it ranked; passed only in diagnostic mode. */
  readonly searchTrace?: SearchTrace;
};

export type OperationContext = {
  readonly workspaceRoot: string;
  readonly signal: AbortSignal;
  readonly clock: Clock;
  readonly prolog?: PrologPort;
  readonly engine?: EnginePort;
  /** Lazily acquire the branch engine for operations that may start without Prolog. */
  readonly ensureProlog?: () => Promise<PrologPort>;
  readonly fs?: FilesystemPort;
  /** Whether filesystem-capable mutations must author tracked source files. */
  readonly sourceFirst?: boolean;
  /** Internal apply-plan capability: source bytes were already approved/published. */
  readonly sourcePlanApplication?: boolean;
  /** Internal operation capability: a parent operation holds the source lock. */
  readonly sourceMutationLockHeld?: boolean;
  readonly git?: GitPort;
  readonly net?: NetworkPort;
  readonly branchAttachment?: BranchAttachment;
  /** Pre-materialized or lazy capability registry supplied by the host runtime. */
  readonly plugins?: OperationPlugins;
  /** Lazily materialize the workspace capability registry. */
  readonly ensurePlugins?: () => Promise<CapabilityRegistry>;
  /** Progress sink a long-running operation reports to; absent when the host does not listen. */
  readonly onProgress?: ProgressReporter;
  /** Where kb_search records how it ranked; present only in diagnostic mode. */
  readonly searchTrace?: SearchTrace;
};
export interface RuntimeOperationSpec<TInput = unknown, TResult = unknown> {
  readonly name: string;
  readonly effects: readonly OperationEffect[];
  readonly requiresProlog: boolean;
  /**
   * When true, MCP embeds envelope `data` JSON in tool `content` for hosts that
   * hide `structuredContent` (discovery/proof lookup). Default false.
   */
  readonly agentVisibleStructuredData?: boolean;
  execute(input: TInput, context: OperationContext): Promise<TResult>;
}

export type OperationOutcome =
  | { readonly status: "success"; readonly result: unknown }
  | { readonly status: "error"; readonly error: unknown };

export interface OperationRuntime {
  open(
    spec: RuntimeOperationSpec<unknown, unknown>,
    opts?: RuntimeOptions,
  ): Promise<OperationContext>;
  afterSuccess(
    spec: RuntimeOperationSpec<unknown, unknown>,
    context: OperationContext,
  ): Promise<void>;
  close(context: OperationContext, outcome: OperationOutcome): Promise<void>;
}

export async function executeOperation<TInput, TResult>(
  runtime: OperationRuntime,
  spec: RuntimeOperationSpec<TInput, TResult>,
  input: TInput,
  opts?: RuntimeOptions,
): Promise<TResult> {
  const context = await runtime.open(spec, opts);
  // Added to the opened context, not to a copy: a runtime finds the session it
  // opened by that object.
  if (opts?.searchTrace)
    Object.assign(context, { searchTrace: opts.searchTrace });
  let result: TResult;
  try {
    result = await spec.execute(input, context);
    if (spec.effects.includes("kb-write")) {
      await runtime.afterSuccess(spec, context);
    }
  } catch (error) {
    await runtime.close(context, { status: "error", error });
    throw error;
  }
  await runtime.close(context, { status: "success", result });
  return result;
}
