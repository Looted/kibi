import {
  requestChecksWorkingTree,
  shellToolCommand,
  stripShellComments,
} from "./bash-command.js";
import {
  type KbEffect,
  OPERATION_REGISTRY,
} from "./operation-registry.generated.js";

export type { KbEffect };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") {
      return value;
    }
  }

  return undefined;
}

function readBoolean(
  record: Record<string, unknown>,
  keys: readonly string[],
): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "boolean") {
      return value;
    }
  }

  return undefined;
}

function readStringArray(
  record: Record<string, unknown>,
  keys: readonly string[],
): string[] {
  for (const key of keys) {
    const value = record[key];
    if (!Array.isArray(value)) {
      continue;
    }

    return value.filter(
      (item): item is string => typeof item === "string" && item.length > 0,
    );
  }

  return [];
}

function readRecord(
  record: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> | undefined {
  for (const key of keys) {
    const value = record[key];
    if (isRecord(value)) {
      return value;
    }
  }

  return undefined;
}

const EFFECT_BY_OPERATION: ReadonlyMap<string, KbEffect> = new Map(
  OPERATION_REGISTRY.map((entry) => [entry.name, entry.kbEffect]),
);

/** The operations that can create or change a requirement, from the catalog. */
export const REQUIREMENT_WRITING_OPERATIONS: readonly string[] =
  OPERATION_REGISTRY.filter(
    (entry) => entry.kbEffect === "writes-requirement",
  ).map((entry) => entry.name);

/**
 * The operations that change the knowledge base: every requirement-writing
 * operation, and the ones that write other records (deletes, proof, review
 * receipts).
 */
export const KB_WRITING_OPERATIONS: readonly string[] =
  OPERATION_REGISTRY.filter((entry) => entry.kbEffect !== "read").map(
    (entry) => entry.name,
  );

/**
 * The CLI routes of the requirement-writing operations (`kibi upsert`,
 * `kibi record`, `kibi supersede`, `kibi apply-plan`).
 */
export const REQUIREMENT_WRITING_CLI_ROUTES: readonly string[] =
  OPERATION_REGISTRY.filter(
    (entry) => entry.kbEffect === "writes-requirement",
  ).map((entry) => entry.cliName);

/** What the catalog says an operation does to the knowledge base. */
export function kbEffectOf(
  operation: string | undefined,
): KbEffect | undefined {
  return operation === undefined
    ? undefined
    : EFFECT_BY_OPERATION.get(operation);
}

/** True for an operation that changes the knowledge base (see {@link KbEffect}). */
export function isKbWriteOperation(operation: string | undefined): boolean {
  const effect = kbEffectOf(operation);
  return effect === "writes-kb" || effect === "writes-requirement";
}

/** True for an operation that can create or change a requirement. */
export function isRequirementWritingOperation(
  operation: string | undefined,
): boolean {
  return kbEffectOf(operation) === "writes-requirement";
}

/**
 * What one call of `operation` does to the knowledge base. A dry run writes
 * nothing, and neither does a kb_supersede call that only returns its plan
 * (it carries no approvedPlanHash); every other call has its operation's
 * effect.
 */
export function kbCallEffect(
  operation: string | undefined,
  payload: Readonly<Record<string, unknown>>,
): KbEffect {
  const effect = kbEffectOf(operation) ?? "read";
  if (effect === "read" || payload.dryRun === true) return "read";
  if (operation === "kb_supersede" && !isAppliedSupersede(payload)) {
    return "read";
  }
  return effect;
}

/**
 * Canonical Kibi operation name for a host tool name. Hosts prefix MCP tools
 * (`mcp__kibi__kb_check`, `mcp__plugin_<plugin>_kibi__kb_check`,
 * `mcp_kibi.kb_check`, `MCP:kb_check`, `kibi_kb_check`); an unprefixed
 * `kb_check` passes through.
 */
export function canonicalKbToolName(
  toolName: string | undefined,
): string | undefined {
  // `String(undefined)` is "undefined", which is no kb_ operation either.
  const trimmed = String(toolName).trim();
  const vibeDot = /^mcp_[^.]+\.(.+)$/i.exec(trimmed)?.[1];
  // Factory Droid names an MCP tool `<server>__kb_x` or `<server>___kb_x`.
  const lastSegment = trimmed.includes("__")
    ? (trimmed.split(/_{2,}/).at(-1) as string)
    : vibeDot !== undefined
      ? vibeDot
      : trimmed.replace(/^MCP:/i, "");
  const operation = lastSegment.replace(/^kibi_/, "");
  return operation.startsWith("kb_") ? operation : undefined;
}

/**
 * The public tool argument naming the workspace a Kibi MCP call is about.
 * Host pre-tool hooks fill it from the agent's current directory on a Kibi
 * MCP call that carries none; kibi-mcp answers from that workspace, so a
 * session working in a git worktree is never answered from another
 * checkout's branch. A workspace the agent names itself is kept.
 */
export const KIBI_WORKSPACE_ARGUMENT = "workspaceRoot";

/**
 * True for a Kibi MCP tool as hosts name it in pre-tool hooks:
 * `mcp__<server>__kb_*` from a server whose name mentions kibi, Factory
 * Droid's `<server>__kb_*` (or `___`), Vibe's
 * `mcp_<server>.kb_*` from a kibi server, or Cursor's `MCP:kb_*` (Cursor
 * does not name the server there).
 */
export function isKibiMcpToolName(toolName: string | undefined): boolean {
  const name = String(toolName).trim();
  if (/^MCP:kb_[a-z_]+$/i.test(name)) return true;
  if (/^mcp_[^.]*kibi[^.]*\.(?:kibi_)?kb_[a-z_]+$/i.test(name)) return true;
  // The server part holds no `__`, which separates the segments.
  if (
    /^(?!mcp_)(?:[a-z0-9-]|_(?!_))*kibi(?:[a-z0-9-]|_(?!_))*_{2,3}kb_[a-z_]+$/i.test(
      name,
    )
  )
    return true;
  const segments = name.split("__");
  if (segments[0] !== "mcp") return false;
  // Fewer than three segments leave the server empty, which never matches.
  const server = segments.slice(1, -1).join("__");
  return /kibi/i.test(server) && /^kb_[a-z_]+$/.test(segments.at(-1) as string);
}

/**
 * The Kibi MCP tool input with the workspace stamp added, or undefined when
 * the tool is not a Kibi MCP tool, no workspace is known, or the call
 * already names a workspace. An argument the agent chose names the
 * workspace the answer must come from; replacing it would answer a call
 * meant for a worktree from the session's checkout.
 */
export function stampKibiWorkspace(
  toolName: string | undefined,
  toolInput: unknown,
  workspaceRoot: string | undefined,
): Record<string, unknown> | undefined {
  if (!workspaceRoot || !isKibiMcpToolName(toolName)) return undefined;
  const base = isRecord(toolInput) ? toolInput : {};
  const named = base[KIBI_WORKSPACE_ARGUMENT];
  if (typeof named === "string" && named.trim().length > 0) return undefined;
  return { ...base, [KIBI_WORKSPACE_ARGUMENT]: workspaceRoot };
}

/**
 * True for a kb_supersede payload that applies a plan: a plan-only call
 * (no approvedPlanHash) and a dry run write nothing.
 */
export function isAppliedSupersede(
  payload: Readonly<Record<string, unknown>>,
): boolean {
  return (
    typeof payload.approvedPlanHash === "string" &&
    payload.approvedPlanHash.length > 0 &&
    payload.dryRun !== true
  );
}

/**
 * The operation a Kibi call amounts to for the hooks: a dry run of kb_upsert
 * or kb_record only validates, so it is kb_validate_upsert and writes
 * nothing, and a kb_check of the index or a commit range judges none of the
 * pending edits, so it is not the kb_check that settles them. Every other call
 * keeps its name; what it writes is {@link kbCallEffect}.
 */
export function effectiveKbOperation(
  operation: string,
  payload: Readonly<Record<string, unknown>>,
): string {
  if (operation === "kb_check" && !requestChecksWorkingTree(payload))
    return "kb_check_index_or_range";
  return (operation === "kb_upsert" || operation === "kb_record") &&
    payload.dryRun === true
    ? "kb_validate_upsert"
    : operation;
}

/** The names a review's file goes by, as kb_review_firm_edit reads them. */
const REVIEW_FILE_NAMES = ["sourceFile", "file", "path"] as const;

/**
 * The files a kb_review_firm_edit call reviewed. Its result carries the commit
 * gate's verdict on them with the new receipts, which is the kb_check
 * {changed:true, sourceFiles} a hook would otherwise ask for; a dry run writes
 * no receipt and runs no check, so it reviewed none.
 */
export function reviewedSourceFiles(
  operation: string,
  payload: Readonly<Record<string, unknown>>,
): string[] {
  if (operation !== "kb_review_firm_edit" || payload.dryRun === true) return [];
  // One review written flat is read as reviews: [it].
  const reviews = Array.isArray(payload.reviews) ? payload.reviews : [payload];
  // A flat file beside one review is that review's file.
  const flat = reviews.length === 1 ? reviewFile(payload) : undefined;
  return [
    ...new Set(
      reviews.flatMap((review) => {
        if (!isRecord(review)) return [];
        const file = reviewFile(review) ?? flat;
        return file === undefined ? [] : [file];
      }),
    ),
  ];
}

function reviewFile(
  review: Readonly<Record<string, unknown>>,
): string | undefined {
  return REVIEW_FILE_NAMES.map((name) => review[name]).find(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

/**
 * True for a call that ran the commit gate: kb_check, or a kb_review_firm_edit
 * whose call reported its reviewed files as checked (see reviewedSourceFiles).
 */
export function ranCommitGate(
  toolName: string,
  impactCheckRun: boolean | undefined,
): boolean {
  return (
    toolName === "kb_check" ||
    (toolName === "kb_review_firm_edit" && impactCheckRun === true)
  );
}

export type KbMcpToolCall = {
  toolName: string;
  /** What the call writes (see {@link kbCallEffect}). */
  effect: KbEffect;
  impactCheckRun: boolean;
  sourceFiles: string[];
};

export type McpState = "observed" | "unknown";
export type KibiInterface = "mcp" | "cli" | "setup";

export function resolveKibiInterface(
  mcpState: McpState,
  workspaceTrusted: boolean,
): KibiInterface {
  if (mcpState === "observed") {
    return "mcp";
  }
  return workspaceTrusted ? "cli" : "setup";
}

const TOOL_NAME_KEYS = ["toolName", "tool_name", "name"] as const;

export function extractKbMcpToolCall(
  toolName: string | undefined,
  toolInput: unknown,
): KbMcpToolCall | undefined {
  const input = isRecord(toolInput) ? toolInput : {};
  let name = canonicalKbToolName(toolName) ?? readString(input, TOOL_NAME_KEYS);
  if (!name?.startsWith("kb_")) {
    // Hosts that wrap MCP calls may name the tool inside the arguments only.
    const nested = input.arguments ?? input.args;
    const nestedTool = isRecord(nested)
      ? readString(nested, TOOL_NAME_KEYS)
      : undefined;
    return nestedTool?.startsWith("kb_")
      ? {
          // nestedTool is set only when nested is a record.
          toolName: effectiveKbOperation(
            nestedTool,
            // The request's own arguments, where the wrapper nests them.
            readRecord(nested as Record<string, unknown>, [
              "arguments",
              "args",
            ]) ?? (nested as Record<string, unknown>),
          ),
          effect: kbCallEffect(nestedTool, nested as Record<string, unknown>),
          impactCheckRun: false,
          sourceFiles: [],
        }
      : undefined;
  }

  const payload = readRecord(input, ["arguments", "args"]) ?? input;
  const effect = kbCallEffect(name, payload);
  // A dry run of kb_upsert or kb_record only validates, so hooks do not
  // treat it as a KB write.
  name = effectiveKbOperation(name, payload);
  const reviewed = reviewedSourceFiles(name, payload);
  if (reviewed.length > 0)
    return {
      toolName: name,
      effect,
      impactCheckRun: true,
      sourceFiles: reviewed,
    };
  const sourceFiles = readStringArray(payload, ["sourceFiles", "source_files"]);
  return {
    toolName: name,
    effect,
    // The commit gate's verdict on the changes (changed:true) checks them
    // as fully as the impact diagnostics of the working tree.
    impactCheckRun:
      name === "kb_check" &&
      (readBoolean(payload, ["changed"]) === true ||
        (readBoolean(payload, [
          "includeImpactDiagnostics",
          "include_impact_diagnostics",
        ]) === true &&
          readBoolean(payload, [
            "includeWorkingTreeDiff",
            "include_working_tree_diff",
          ]) === true)) &&
      sourceFiles.length > 0,
    sourceFiles,
  };
}

export function extractKbMcpToolName(
  toolName: string | undefined,
  toolInput: unknown,
): string | undefined {
  return extractKbMcpToolCall(toolName, toolInput)?.toolName;
}

/**
 * Project-local CLI routes and the Kibi operation each one runs: every
 * catalog operation's route (`kibi record`, `kibi apply-plan`, ...), a few
 * short aliases, and the CLI-only `kibi sync`.
 */
const KIBI_CLI_ROUTES: ReadonlyMap<string, string> = new Map([
  ...OPERATION_REGISTRY.map((entry): [string, string] => [
    entry.cliName.split(" ")[0] as string,
    entry.name,
  ]),
  ["kb-query", "kb_query"],
  ["gaps", "kb_find_gaps"],
  ["sync", "kb_sync"],
]);

/**
 * The Kibi operation a shell command runs through the project-local CLI
 * (`kibi search`, `npx --no-install kibi query --input -`), or undefined.
 */
export function kibiCliOperation(command: unknown): string | undefined {
  if (typeof command !== "string") return undefined;
  // A command named in a comment never runs.
  const route = /(?:^|[\s;&|(/])kibi\s+([a-z-]+)/.exec(
    stripShellComments(command),
  )?.[1];
  return route ? KIBI_CLI_ROUTES.get(route) : undefined;
}

/**
 * What a shell command's Kibi CLI call writes. A dry run writes nothing, and
 * neither does `kibi supersede` with inline JSON that has no approvedPlanHash
 * (the plan-only call); input read from a file or a pipe is not visible and
 * counts as the operation's effect.
 */
export function kibiCliEffect(command: unknown): KbEffect {
  const operation = kibiCliOperation(command);
  const effect = kbEffectOf(operation) ?? "read";
  if (effect === "read" || typeof command !== "string") return effect;
  if (/--dry-run\b|"dryRun"\s*:\s*true/.test(command)) return "read";
  if (
    operation === "kb_supersede" &&
    command.includes("{") &&
    !/"approvedPlanHash"\s*:/.test(command)
  ) {
    return "read";
  }
  return effect;
}

/**
 * The Kibi operation a host tool call ran through either peer surface: a Kibi
 * MCP tool under any host prefix, or the project-local CLI in a shell tool.
 */
export function hostKbOperation(
  toolName: string | undefined,
  toolInput: unknown,
): string | undefined {
  // A canonical name always starts with kb_, and `String(undefined)` never
  // matches, so only the operation's characters are checked.
  const mcp = canonicalKbToolName(toolName);
  if (/kb_[a-z_]+$/.test(String(mcp))) return mcp;
  return kibiCliOperation(shellToolCommand(toolName, toolInput));
}

/**
 * What a host tool call writes to the knowledge base, through either peer
 * surface: a Kibi MCP tool under any host prefix, or the project-local CLI in
 * a shell tool. Any other tool call writes nothing.
 */
export function hostKbEffect(
  toolName: string | undefined,
  toolInput: unknown,
): KbEffect {
  const call = extractKbMcpToolCall(toolName, toolInput);
  if (call) return call.effect;
  return kibiCliEffect(shellToolCommand(toolName, toolInput));
}
