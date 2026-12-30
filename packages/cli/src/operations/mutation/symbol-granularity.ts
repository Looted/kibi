import { collectGranularityCandidates } from "@getkibi/plugin-builtin";
import { InputError } from "../../cli-errors.js";
import type {
  FilesystemPort,
  OperationContext,
} from "../../public/operations/runtime-types.js";
import {
  ALLOWED_GRANULARITY_REASONS_PROSE,
  type GranularSymbolCandidate,
  coarseLinkBehavioralNames,
  getNonBehavioralSymbolNames,
  isAllowedGranularityReason,
  isTraceabilityRelationshipType,
} from "../../public/symbol-granularity.js";
import { resolveWorkspaceSourceAbsolute } from "../../utils/repo-relative-path.js";
import type { RelationshipInput } from "./types.js";

/** Files the built-in TypeScript extractor reads. */
export const BUILT_IN_SOURCE = /\.(?:[cm]?[jt]sx?)$/i;

/**
 * Granularity candidates must include bare unique method names (parity with
 * the pre-plugin `collectGranularityCandidates` behavior). The extractor
 * symbol list alone is too narrow and rejects previously-valid upserts. The
 * granularity helpers infer each role from its kind and sort the names they
 * report, so the plugin's candidates are used as they are.
 */
function candidates(
  filePath: string,
  content: string,
): GranularSymbolCandidate[] {
  const found = collectGranularityCandidates(filePath, content);
  // In another language the built-in parser reads lines such as Python's
  // `class Box:` as declarations a file does not export, so only what such a
  // file exports counts.
  return (
    BUILT_IN_SOURCE.test(filePath)
      ? found
      : found.filter((candidate) => candidate.exported !== false)
  ) as GranularSymbolCandidate[];
}

function summarized(names: readonly string[]): string {
  const shown = names.slice(0, 10);
  const hidden = names.length - shown.length;
  return `${shown.join(", ")}${hidden > 0 ? `, and ${hidden} more` : ""}`;
}

/**
 * The error code of an upsert refused for a coarse symbol link, so the MCP
 * error envelope and the CLI JSON route carry the same code as the staged
 * gate's symbol_granularity_violation.
 */
export const SYMBOL_GRANULARITY_VIOLATION = "SYMBOL_GRANULARITY_VIOLATION";

/**
 * The symbol a granularity check judges when an upsert updates a stored
 * symbol: an update keeps what it leaves out, so the fields the check reads
 * (title, sourceFile, symbol_role, granularity_reason) fall back to the stored
 * entity and the fields the payload sets win. The role and the reason belong
 * to the file the symbol links, so they carry over only while the symbol stays
 * in that file; a payload that moves the symbol to another file is judged
 * against that file with the role and reason it sets itself.
 */
function withStoredSymbolLocation(
  entity: Readonly<Record<string, unknown>>,
  stored: Readonly<Record<string, unknown>> | null | undefined,
): Readonly<Record<string, unknown>> {
  // Only a symbol payload reaches here.
  if (stored === null || stored === undefined) return entity;
  const merged: Record<string, unknown> = { ...entity };
  for (const field of ["title", "sourceFile"] as const) {
    if (merged[field] === undefined) merged[field] = stored[field];
  }
  if (merged.sourceFile === stored.sourceFile)
    for (const field of ["symbol_role", "granularity_reason"] as const) {
      if (merged[field] === undefined) merged[field] = stored[field];
    }
  return merged;
}

export async function validateSymbolGranularity(
  payload: Readonly<Record<string, unknown>>,
  relationships: readonly RelationshipInput[],
  context: OperationContext,
  stored?: () => Promise<Readonly<Record<string, unknown>> | null | undefined>,
): Promise<void> {
  if (payload.type !== "symbol") return;
  if (
    !relationships.some((relationship) =>
      isTraceabilityRelationshipType(relationship.type),
    )
  )
    return;
  const entity =
    stored === undefined
      ? payload
      : withStoredSymbolLocation(payload, await stored());
  if (isAllowedGranularityReason(entity.granularity_reason)) return;
  if (entity.status === "pending") return;
  if (typeof entity.sourceFile !== "string" || typeof entity.title !== "string")
    return;
  const sourcePath = resolveWorkspaceSourceAbsolute(
    context.workspaceRoot,
    entity.sourceFile,
  );
  if (sourcePath === null) return;
  let content: string;
  try {
    // A runtime without a filesystem fails here with a TypeError, which
    // skips the check like an unreadable file does.
    const fs = context.fs as FilesystemPort;
    const stat = await fs.stat(sourcePath);
    if (!stat.isFile()) return;
    content = await fs.readFile(sourcePath);
  } catch (error) {
    if (error instanceof Error) return;
    throw error;
  }
  const available = candidates(entity.sourceFile, content);
  // A declaration named like the symbol is coarse only through its own
  // behavioral members (a class and its public methods), the same test the
  // staged gate and `kibi check` apply; any other title is judged against
  // every behavioral declaration in the file (coarseLinkBehavioralNames
  // covers both). An exported constant is its own declaration with exact
  // coordinates (a certificate proof's domain is one), so it is granular
  // whatever its role.
  const behavioral = coarseLinkBehavioralNames(entity.title, available);
  if (behavioral.length === 0) return;
  const nonBehavioral = getNonBehavioralSymbolNames(available);
  const ignored =
    nonBehavioral.length > 0
      ? ` Non-behavioral symbols in the file were ignored for this decision: ${summarized(nonBehavioral)}.`
      : "";
  throw new InputError(
    SYMBOL_GRANULARITY_VIOLATION,
    `Symbol ${String(entity.id)} links ${entity.sourceFile} coarsely while granular symbols are available (behavioral only): ${summarized(behavioral)}. Move relationships to a behavioral symbol, add a manifest behavioral anchor, or set granularity_reason to ${ALLOWED_GRANULARITY_REASONS_PROSE}.${ignored}`,
  );
}
