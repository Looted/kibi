import type {
  Clock,
  FilesystemPort,
  GitPort,
  NetworkPort,
  OperationContext,
  OperationPlugins,
  OperationRuntime,
  PrologPort,
  RuntimeOptions,
} from "@getkibi/runtime";
import {
  type BranchAttachment,
  type BranchResolutionError,
  type CapabilityRegistry,
  CapabilityRegistryCache,
  declaresWriteEffect,
  detachedHeadWriteRefusal,
  ensureBranchStoreCompiled,
  ensureCapabilityRegistry,
  resolveBranchAttachment,
  resolveOperationAttachment,
} from "@getkibi/runtime";

/**
 * Branch attachment for one MCP operation. A detached HEAD keeps the exact
 * contract for writes (refused with the way out) while KB reads attach the
 * read-only snapshot compiled from the checkout, which the shared session
 * engine then serves.
 */
function resolveMcpAttachment(
  workspaceRoot: string,
  spec: Parameters<typeof resolveOperationAttachment>[1] & {
    readonly requiresProlog: boolean;
  },
):
  | BranchAttachment
  | BranchResolutionError
  | Promise<BranchAttachment | BranchResolutionError> {
  // Synchronous unless HEAD is detached: an attached checkout opens its
  // operation context without extra event-loop turns.
  const attachment = resolveBranchAttachment(workspaceRoot);
  if (!("error" in attachment) || attachment.code !== "DETACHED_HEAD") {
    return attachment;
  }
  if (declaresWriteEffect(spec.effects)) {
    throw new Error(detachedHeadWriteRefusal(spec.name, workspaceRoot));
  }
  if (!spec.effects.includes("kb-read")) return attachment;
  return resolveOperationAttachment(workspaceRoot, spec).catch((error) => {
    // Status diagnoses a snapshot that failed to compile instead of failing.
    if (spec.requiresProlog) throw error;
    console.warn(
      `[KIBI-MCP] ${error instanceof Error ? error.message : String(error)}`,
    );
    return attachment;
  });
}

export interface McpSession<TProlog = PrologPort> {
  readonly workspaceRoot: string;
  readonly activeBranchName?: () => string | Promise<string>;
  readonly attachedBranchKbPath: () => string | null | Promise<string | null>;
  readonly ensureProlog: () => Promise<TProlog>;
  readonly adaptProlog: (prolog: TProlog) => PrologPort;
  readonly refreshAttachedBranchStamp: () => Promise<void>;
  readonly requestCleanup?: (
    context: OperationContext,
    outcome: { readonly status: "success" | "error" },
  ) => Promise<void>;
  readonly signal?: AbortSignal;
  readonly clock?: Clock;
  readonly fs?: FilesystemPort;
  readonly git?: GitPort;
  readonly net?: NetworkPort;
  /** Optional injectable capability registry (or lazy factory). */
  readonly plugins?: OperationPlugins;
}

export interface McpOperationRuntime<TProlog> extends OperationRuntime {
  sessionProlog(context: OperationContext): TProlog | undefined;
}

export function attachedContextWithProlog<T extends object>(
  withAttachment: T,
  prolog: PrologPort,
): T & { prolog: PrologPort } {
  return { ...withAttachment, prolog };
}

function resolvePluginsOption(
  plugins: OperationPlugins | undefined,
): (() => Promise<CapabilityRegistry>) | undefined {
  if (plugins === undefined) return undefined;
  if (typeof plugins === "function") return plugins;
  return async () => plugins;
}

export function createMcpRuntime<TProlog = PrologPort>(
  session: McpSession<TProlog>,
): McpOperationRuntime<TProlog> {
  const sessionPrologs = new WeakMap<OperationContext, TProlog>();
  // Per-runtime cache — not a process-global singleton.
  const pluginCache = new CapabilityRegistryCache();
  return {
    open: async (spec, options: RuntimeOptions = {}) => {
      const fs = options.fs ?? session.fs;
      const git = options.git ?? session.git;
      const net = options.net ?? session.net;
      const pluginsOption = options.plugins ?? session.plugins;
      const injectedPlugins = resolvePluginsOption(pluginsOption);
      const workspaceRoot = options.workspaceRoot ?? session.workspaceRoot;
      const ensurePlugins = async (): Promise<CapabilityRegistry> => {
        if (injectedPlugins) return injectedPlugins();
        return ensureCapabilityRegistry(workspaceRoot, { cache: pluginCache });
      };
      const context: OperationContext = {
        workspaceRoot,
        signal:
          options.signal ?? session.signal ?? new AbortController().signal,
        clock: options.clock ?? session.clock ?? (() => new Date()),
        ensurePlugins,
        ...(pluginsOption !== undefined ? { plugins: pluginsOption } : {}),
        ...(fs ? { fs } : {}),
        ...(fs ? { sourceFirst: true } : {}),
        ...(git ? { git } : {}),
        ...(net ? { net } : {}),
        ...(options.onProgress ? { onProgress: options.onProgress } : {}),
      };
      const resolved = resolveMcpAttachment(context.workspaceRoot, spec);
      const attachment =
        resolved instanceof Promise ? await resolved : resolved;
      if (!("error" in attachment) && attachment.migrationRequired) {
        console.warn(
          `[KIBI-MCP] Legacy branch attachment: Git '${attachment.gitBranch}' is reading KB '${attachment.kbBranch}'. Run 'kibi branch migrate --from ${attachment.kbBranch} --to ${attachment.gitBranch}' to preview it, then add '--apply --approval-hash <hash>'; writes are blocked until then.`,
        );
      }
      const withAttachment =
        "error" in attachment
          ? context
          : { ...context, branchAttachment: attachment };
      // A legacy attachment blocks every Prolog-backed tool except the plan
      // apply that migrates it: that apply needs no engine until the store
      // is migrated, and refuses any other plan itself.
      const legacyMigrationApply =
        !("error" in attachment) &&
        attachment.migrationRequired === true &&
        spec.name === "kb_apply_plan";
      if (!spec.requiresProlog || legacyMigrationApply) {
        // Preserve explicit host/test injection without asking the shared MCP
        // session to initialise a store merely to report its condition.
        const providedProlog = options.prolog;
        let lazyProlog: TProlog | undefined;
        const operationContext: OperationContext = {
          ...withAttachment,
          ...(options.prolog ? { prolog: options.prolog } : {}),
          // Only callable once the context exists, so it can record itself.
          ensureProlog: async (): Promise<PrologPort> => {
            if (providedProlog !== undefined) return providedProlog;
            if (lazyProlog !== undefined)
              return session.adaptProlog(lazyProlog);
            if (legacyMigrationApply) {
              // The session engine serves only the hashed store; opening it
              // before the plan's legacy action ran would create an empty
              // store beside the legacy one.
              const current = await resolveMcpAttachment(
                context.workspaceRoot,
                spec,
              );
              if (!("error" in current) && current.migrationRequired) {
                throw new Error(
                  `Legacy branch store for '${current.gitBranch}' is not migrated yet; approve its legacy_branch_storage action so it runs first.`,
                );
              }
            }
            lazyProlog = await session.ensureProlog();
            sessionPrologs.set(operationContext, lazyProlog);
            return session.adaptProlog(lazyProlog);
          },
        };
        return operationContext;
      }
      if (!("error" in attachment) && attachment.migrationRequired) {
        throw new Error(
          `Legacy branch attachment requires explicit migration before '${spec.name}'; run kibi branch migrate --from ${attachment.kbBranch} --to ${attachment.gitBranch} to preview it, then add --apply --approval-hash <hash>`,
        );
      }
      if (options.prolog) {
        return attachedContextWithProlog(withAttachment, options.prolog);
      }
      if (!("error" in attachment)) {
        await ensureBranchStoreCompiled(
          context.workspaceRoot,
          attachment,
          spec,
        );
      }
      const sessionProlog = await session.ensureProlog();
      const operationContext: OperationContext = {
        ...withAttachment,
        prolog: session.adaptProlog(sessionProlog),
      };
      sessionPrologs.set(operationContext, sessionProlog);
      return operationContext;
    },
    afterSuccess: async (spec) => {
      if (
        spec.effects.includes("kb-write") &&
        (await session.attachedBranchKbPath()) !== null
      ) {
        await session.refreshAttachedBranchStamp();
      }
    },
    close: async (context, outcome) => {
      await session.requestCleanup?.(context, outcome);
      sessionPrologs.delete(context);
    },
    sessionProlog: (context) => sessionPrologs.get(context),
  };
}
