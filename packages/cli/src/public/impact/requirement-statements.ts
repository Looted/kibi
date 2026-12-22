import { execFileSync } from "node:child_process";
import { type Dirent, existsSync, readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import { type Firmness, effectiveFirmness } from "../../decision-firmness.js";
import {
  type ExtractedEntity,
  extractFromMarkdown,
} from "../../extractors/markdown.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import {
  STATEMENT_UNVERIFIED_ADVICE,
  STATEMENT_UNVERIFIED_FIRM_ADVICE,
  fillAdvice,
} from "./shared-advice.js";

/**
 * Kibi's checks compare structure (links, coverage, facts), never code with a
 * requirement's prose. A change to code that implements a requirement can
 * contradict it and still pass every rule, so the check says which
 * requirements the changed code implements and quotes what each one says,
 * instead of letting "no violations" read as "the change keeps them".
 */

const MAX_STATEMENT = 400;
const MAX_NAMED_SYMBOLS = 4;

export type RequirementStatementDiagnosticsOptions = {
  readonly workspaceRoot: string;
  readonly symbolsByFile: ReadonlyMap<string, readonly ExtractedSymbol[]>;
  /** The requirement entity for an id, or undefined when it is unknown. */
  readonly readRequirement: (id: string) => ExtractedEntity | undefined;
  /** Whether the requirement's document changed in this change. */
  readonly requirementChanged: (requirement: ExtractedEntity) => boolean;
  /**
   * The current requirement that supersedes a requirement, if any: a closed
   * requirement still governs unless one does.
   */
  readonly supersededBy?: (id: string) => string | undefined;
};

function implementedRequirementIds(symbol: ExtractedSymbol): string[] {
  const ids = [...symbol.reqLinks];
  // biome-ignore lint/complexity/noForEach: optional chaining needs no fallback list
  symbol.relationships?.forEach((relationship) => {
    if (relationship.type === "implements") ids.push(relationship.to);
  });
  return ids.filter((id) => id.startsWith("REQ-"));
}

function truncate(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

/**
 * One `requirement_statement_unverified` warning per current requirement that
 * a changed behavioral symbol implements, quoting the requirement's statement
 * and firmness. A requirement whose own document changed in the same change
 * is left to the firmness and supersede checks.
 */
export function createRequirementStatementDiagnostics(
  options: RequirementStatementDiagnosticsOptions,
): KibiImpactDiagnostic[] {
  const symbolsByRequirement = new Map<
    string,
    { names: Set<string>; files: Set<string> }
  >();
  for (const symbols of options.symbolsByFile.values()) {
    for (const symbol of symbols) {
      if (symbol.role !== "behavioral" || symbol.hunkRanges.length === 0)
        continue;
      for (const id of implementedRequirementIds(symbol)) {
        const entry = symbolsByRequirement.get(id) ?? {
          names: new Set<string>(),
          files: new Set<string>(),
        };
        entry.names.add(symbol.name);
        entry.files.add(symbol.location.file);
        symbolsByRequirement.set(id, entry);
      }
    }
  }

  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const id of [...symbolsByRequirement.keys()].sort()) {
    const requirement = options.readRequirement(id);
    if (requirement === undefined || requirement.type !== "req") continue;
    // A missing status reads as "undefined", which no retired word matches;
    // a closed requirement is done and still governs unless superseded.
    if (isRetiredStatus(requirement.status as string | undefined)) continue;
    if (options.supersededBy?.(id) !== undefined) continue;
    if (options.requirementChanged(requirement)) continue;
    // id is one of the map's own keys.
    const entry = symbolsByRequirement.get(id) as {
      names: Set<string>;
      files: Set<string>;
    };
    // A requirement always carries a firmness.
    const firmness = effectiveFirmness(
      "req",
      requirement.firmness,
      requirement.origin,
    ) as Firmness;
    const label = firmness === "firm" ? "firm: ask before changing" : firmness;
    const statement = truncate(
      requirement.semantic_text ?? requirement.title,
      MAX_STATEMENT,
    );
    const sorted = [...entry.names].sort();
    const names =
      sorted.length > MAX_NAMED_SYMBOLS
        ? `${sorted.slice(0, MAX_NAMED_SYMBOLS).join(", ")} and ${sorted.length - MAX_NAMED_SYMBOLS} more`
        : sorted.join(", ");
    const verb = sorted.length === 1 ? "implements" : "implement";
    diagnostics.push({
      id: "requirement_statement_unverified",
      severity: "warning",
      blocking: false,
      category: "requirement",
      entityId: id,
      files: [...entry.files].sort(),
      docs: ["docs/symbol-traceability-taxonomy.md"],
      message: `The change edits ${names}, which ${verb} ${id} [${label}]: "${statement}" Kibi compared links and facts, not the code with this statement, so no violation here does not mean the change keeps it.`,
      suggestion: fillAdvice(
        firmness === "firm"
          ? STATEMENT_UNVERIFIED_FIRM_ADVICE
          : STATEMENT_UNVERIFIED_ADVICE,
        { requirement: id },
      ),
      evidence: {
        requirement: id,
        firmness,
        statement,
        symbols: sorted,
      },
    });
  }
  return diagnostics;
}

/**
 * The diagnostic with its message no longer quoting the requirement's
 * statement, which its evidence carries: a result that lists the evidence
 * quotes the statement once. Any other diagnostic is returned as it is.
 */
export function withoutQuotedStatement<
  T extends {
    readonly id: string;
    readonly message: string;
    readonly evidence?: Readonly<Record<string, unknown>>;
  },
>(diagnostic: T): T {
  const statement = diagnostic.evidence?.statement;
  if (
    diagnostic.id !== "requirement_statement_unverified" ||
    typeof statement !== "string"
  )
    return diagnostic;
  const quoted = `: "${statement}" `;
  if (!diagnostic.message.includes(quoted)) return diagnostic;
  return {
    ...diagnostic,
    message: diagnostic.message.replace(
      quoted,
      "; its statement is in evidence.statement. ",
    ),
  };
}

/**
 * Whether Git reports any change (staged, unstaged or untracked) to a
 * workspace file against HEAD. Outside a repository nothing counts as changed.
 */
export function workspaceFileChanged(
  workspaceRoot: string,
  relativePath: string,
): boolean {
  try {
    const output = execFileSync(
      "git",
      ["status", "--porcelain", "--", relativePath],
      {
        cwd: workspaceRoot,
        encoding: "utf8",
        // rationale: stdio only keeps git's stderr off the console; stdout is the same
        // Stryker disable next-line ArrayDeclaration
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    // Porcelain output is empty exactly when nothing changed.
    return output !== "";
  } catch {
    return false;
  }
}

/** Where the requirement documents live, workspace-relative. */
const REQUIREMENTS_DIR = ".kb/requirements";

/** The front matter of a document: what its `id:` line is read from. */
const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/** The id a document's front matter names, whatever the file is called. */
function documentId(file: string): string | undefined {
  let text: string;
  try {
    // rationale: Bun treats the empty encoding as utf8, and RegExp coerces
    // a Buffer identically via toString().
    // Stryker disable next-line StringLiteral
    text = readFileSync(file, "utf8");
    // rationale: leaving text unassigned still yields undefined from FRONT_MATTER.
    // Stryker disable BlockStatement
  } catch {
    return undefined;
  }
  // Stryker restore BlockStatement
  const match = FRONT_MATTER.exec(text);
  if (match === null) return undefined;
  return /^id:\s*["']?([^"'\s]+)["']?\s*$/m.exec(match[1]!)?.[1];
}

/** Every `.md` under `directory`, sub-folders included, in name order. */
function markdownFiles(directory: string): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    // rationale: a placeholder entry is unreadable and ignored by documentId.
    // Stryker disable next-line ArrayDeclaration
    return [];
  }
  return entries
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) =>
      entry.isDirectory()
        ? markdownFiles(path.join(directory, entry.name))
        : entry.name.endsWith(".md")
          ? [path.join(directory, entry.name)]
          : // rationale: a placeholder entry is unreadable and ignored by documentId.
            // Stryker disable next-line ArrayDeclaration
            [],
    );
}

/**
 * The workspace-relative path (POSIX separators) of a requirement's authored
 * document: `.kb/requirements/<id>.md`, else the document anywhere under
 * `.kb/requirements` whose front matter names the id, since a file's name
 * and folder are the author's choice. Undefined for a malformed id or when
 * no document carries it.
 */
export function requirementDocumentPath(
  workspaceRoot: string,
  id: string,
): string | undefined {
  if (!/^REQ-[A-Za-z0-9._-]+$/.test(id)) return undefined;
  const canonical = `${REQUIREMENTS_DIR}/${id}.md`;
  if (existsSync(path.join(workspaceRoot, canonical))) return canonical;
  const root = path.join(workspaceRoot, REQUIREMENTS_DIR);
  const found = markdownFiles(root).find((file) => documentId(file) === id);
  return found === undefined
    ? undefined
    : `${REQUIREMENTS_DIR}/${path.relative(root, found).split(path.sep).join("/")}`;
}

/**
 * Read a requirement from its authored document in the working tree (see
 * `requirementDocumentPath`).
 */
export function readWorkspaceRequirement(
  workspaceRoot: string,
  id: string,
): ExtractedEntity | undefined {
  const document = requirementDocumentPath(workspaceRoot, id);
  // rationale: path.join(workspaceRoot, undefined) throws into catch and returns undefined.
  // Stryker disable next-line ConditionalExpression
  if (document === undefined) return undefined;
  try {
    return extractFromMarkdown(path.join(workspaceRoot, document)).entity;
  } catch {
    // A missing or unreadable document reads as unknown.
  }
  return undefined;
}
