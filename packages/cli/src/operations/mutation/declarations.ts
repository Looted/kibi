/**
 * What the declarations of one source file are, as an implements link may
 * name them. Sync reads this to promote pending symbols, so it imports no
 * write operation.
 */
import { readFileSync } from "node:fs";
import { collectGranularityCandidates } from "@getkibi/plugin-builtin";
import { createMaintenanceSourceAnalysisService } from "../../plugins/maintenance-source-analysis.js";
import type { SourceAnalysisService } from "../../plugins/source-analysis-service.js";
import {
  type GranularSymbolCandidate,
  coarseLinkBehavioralNames,
  getBehavioralSymbolNames,
  getNonBehavioralSymbolNames,
} from "../../public/symbol-granularity.js";
import {
  normalizeRepoRelativePath,
  resolveWorkspaceSourceAbsolute,
} from "../../utils/repo-relative-path.js";

/** Files the built-in TypeScript extractor reads. */
export const BUILT_IN_SOURCE = /\.(?:[cm]?[jt]sx?)$/i;

export type PluginDeclarations = Readonly<{
  candidates: readonly GranularSymbolCandidate[];
  /** Bare name -> qualified name, for names only one declaration has. */
  aliases: ReadonlyMap<string, string>;
  /** Bare name -> qualified names, for names several declarations share. */
  shared?: ReadonlyMap<string, readonly string[]>;
  /** Why the file yielded no declarations, when it did not. */
  note?: string;
}>;

/**
 * The declarations the project's active symbol-extractor plugin reads in
 * `file` (Go, Python, Rust and the other tree-sitter languages), named as
 * sync names them: the qualified name where the plugin gives one.
 */
export async function pluginDeclarations(
  workspaceRoot: string,
  file: string,
  content: string,
): Promise<PluginDeclarations> {
  let analysis: Awaited<ReturnType<SourceAnalysisService["analyzeTextV2"]>>;
  try {
    analysis = await createMaintenanceSourceAnalysisService(
      workspaceRoot,
    ).analyzeTextV2(file, content);
  } catch (error) {
    return {
      candidates: [],
      aliases: new Map(),
      note: `No symbol-extractor plugin could read it: ${error instanceof Error ? error.message : String(error)}.`,
    };
  }
  if (analysis.status !== "ok" && analysis.status !== "partial") {
    // No configured analyzer claims the file: say how to get one.
    const unclaimed = analysis.diagnostics.every(
      (d) => d.code === "unsupported_language",
    );
    const detail = analysis.diagnostics.map((d) => d.message).join("; ");
    return {
      candidates: [],
      aliases: new Map(),
      note: unclaimed
        ? "No active symbol-extractor plugin reads this language; activate one in package.json kibi.plugins, such as @getkibi/plugin-treesitter."
        : `Its symbol-extractor plugin cannot read it: ${detail}`,
    };
  }
  const candidates = analysis.symbols.map((symbol) => ({
    name: symbol.qualifiedName ?? symbol.name,
    kind: symbol.kind,
  }));
  const bareCounts = new Map<string, number>();
  for (const symbol of analysis.symbols)
    bareCounts.set(symbol.name, (bareCounts.get(symbol.name) ?? 0) + 1);
  const aliases = new Map<string, string>();
  for (const symbol of analysis.symbols)
    if (
      symbol.qualifiedName !== undefined &&
      symbol.qualifiedName !== symbol.name &&
      bareCounts.get(symbol.name) === 1
    )
      aliases.set(symbol.name, symbol.qualifiedName);
  const shared = new Map<string, string[]>();
  for (const symbol of analysis.symbols)
    if (bareCounts.get(symbol.name) !== 1)
      shared.set(symbol.name, [
        ...(shared.get(symbol.name) ?? []),
        symbol.qualifiedName ?? symbol.name,
      ]);
  return { candidates, aliases, shared };
}

/**
 * The declarations of a file an implements link may name, by every name an
 * entry may use: the declarations kb_upsert accepts as a granular symbol
 * link (none of whose behavioral members would make the link coarse). A
 * method is named canonically as Class.method; the bare name of a method
 * that only one class declares names the same declaration.
 */
export type LinkableDeclarations = Readonly<{
  byName: Map<string, GranularSymbolCandidate>;
  /** Canonical names to offer as candidates, behavioral ones first. */
  names: readonly string[];
  behavioralCount: number;
}>;

function isBareMethod(candidate: GranularSymbolCandidate): boolean {
  return candidate.kind === "method" && !candidate.name.includes(".");
}

function linkableDeclarations(
  candidates: readonly GranularSymbolCandidate[],
): LinkableDeclarations {
  const accepted = candidates.filter(
    (candidate) =>
      !isBareMethod(candidate) &&
      coarseLinkBehavioralNames(candidate.name, candidates).length === 0,
  );
  const byName = new Map(
    accepted.map((candidate) => [candidate.name, candidate] as const),
  );
  for (const candidate of candidates) {
    if (!isBareMethod(candidate)) continue;
    // The extractor lists a bare method name only when exactly one class
    // declares it, beside the qualified name.
    const qualified = accepted.find(
      (other) =>
        other.kind === "method" && other.name.endsWith(`.${candidate.name}`),
    );
    if (qualified !== undefined) byName.set(candidate.name, qualified);
  }
  const behavioral = getBehavioralSymbolNames(accepted);
  const nonBehavioral = getNonBehavioralSymbolNames(accepted);
  return {
    byName,
    names: [...behavioral, ...nonBehavioral],
    behavioralCount: behavioral.length,
  };
}

/** The declarations of one workspace file, as an implements link may name them. */
export type FileReading = Readonly<{
  /** The workspace-relative path. */
  relative: string;
  candidates: readonly GranularSymbolCandidate[];
  linkable: LinkableDeclarations;
  plugin: PluginDeclarations | undefined;
}>;

/**
 * TypeScript and JavaScript are read by the built-in extractor; any other
 * language through the project's active symbol-extractor plugin, the same
 * one sync places its symbols with.
 */
export async function readContent(
  workspaceRoot: string,
  relative: string,
  content: string,
  deps: Readonly<{ pluginDeclarations: typeof pluginDeclarations }>,
): Promise<FileReading> {
  const builtIn = BUILT_IN_SOURCE.test(relative);
  const plugin = builtIn
    ? undefined
    : await deps.pluginDeclarations(workspaceRoot, relative, content);
  const candidates = (
    builtIn
      ? collectGranularityCandidates(relative, content)
      : (plugin?.candidates ?? [])
  ) as GranularSymbolCandidate[];
  const linkable = linkableDeclarations(candidates);
  // A plugin names a nested declaration by its qualified name; its bare name
  // counts when no other declaration of the file shares it.
  if (plugin !== undefined)
    for (const [bare, qualified] of plugin.aliases) {
      const target = linkable.byName.get(qualified);
      if (target !== undefined && !linkable.byName.has(bare))
        linkable.byName.set(bare, target);
    }
  return { relative, candidates, linkable, plugin };
}

/** What a name means in a file that was read. */
export type Meaning =
  | Readonly<{ kind: "declaration"; declaration: GranularSymbolCandidate }>
  | Readonly<{ kind: "coarse" | "several"; candidates: readonly string[] }>
  | Readonly<{ kind: "absent" }>;

export function meaningOf(read: FileReading, symbol: string): Meaning {
  const { candidates, linkable, plugin } = read;
  const declaration = linkable.byName.get(symbol);
  if (declaration !== undefined) return { kind: "declaration", declaration };
  if (candidates.some((candidate) => candidate.name === symbol))
    return {
      kind: "coarse",
      candidates: coarseLinkBehavioralNames(symbol, candidates),
    };
  // Declaration names are unique in a file; a bare name that several
  // declarations share is listed only qualified, as Class.method.
  const several =
    plugin?.shared?.get(symbol) ??
    candidates
      .filter((candidate) => candidate.name.endsWith(`.${symbol}`))
      .map((candidate) => candidate.name);
  return several.length > 0
    ? { kind: "several", candidates: several }
    : { kind: "absent" };
}

/**
 * Whether the extractor resolves `name` in the file to one declaration an
 * implements link accepts: what makes a pending symbol active.
 */
export async function declaresExactly(
  workspaceRoot: string,
  sourceFile: string,
  name: string,
  deps: Readonly<{ pluginDeclarations: typeof pluginDeclarations }> = {
    pluginDeclarations,
  },
): Promise<boolean> {
  try {
    // A path outside the workspace resolves to null, which cannot be read.
    const content = readFileSync(
      resolveWorkspaceSourceAbsolute(workspaceRoot, sourceFile) as string,
      "utf8",
    );
    const relative = normalizeRepoRelativePath(
      workspaceRoot,
      sourceFile,
    ) as string;
    const read = await readContent(workspaceRoot, relative, content, deps);
    return read.linkable.byName.has(name);
  } catch {
    // A file that cannot be read declares nothing.
    return false;
  }
}
