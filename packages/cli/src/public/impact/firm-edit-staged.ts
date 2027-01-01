import { plainCommentLanguage } from "@getkibi/agent-core/declaration-text";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type { ExtractionResult } from "../../extractors/markdown.js";
import {
  type DeletionHunk,
  type StagedFile,
  parseDeletions,
} from "../../traceability/git-staged.js";
import { lineOwnership } from "../../traceability/line-ownership.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import {
  type PairedSymbol,
  fileCode,
  mergeValueTypePairs,
  pairedLines,
  plainCommentOnlyChange,
  plainCommentOnlyFileChange,
  symbolSpans,
} from "./firm-edit-code.js";
import {
  type FirmEditGateOptions,
  type RemovedFirmSymbol,
  firmRequirementRestated,
  firmSymbolEdited,
  implementedRequirementIds,
  removedSymbolRecords,
} from "./firm-edit-gate.js";
import {
  changedImportUses,
  unusedImportOnlyChange,
} from "./import-bindings.js";

/**
 * The firm-edit gate's view of a staged change (`kibi check --staged`):
 * every symbol of each changed source file with the hunks it owns, the
 * places where the change only removed lines, the symbol records it removes,
 * and whether it restates each requirement.
 */
export type StagedFirmEditInput = {
  readonly sourceFiles: readonly StagedFile[];
  /**
   * The other staged entries: deleted, renamed to a path that is not
   * source, binary, or in an encoding Kibi does not read. They hold no
   * declarations the gate can read after the change, so a record that
   * points at one of them before the change is judged as removed.
   */
  readonly unreadFiles?: readonly StagedFile[];
  /** Every symbol of a staged source file, each with the hunks it owns. */
  readonly extractAll: (file: StagedFile) => Promise<ExtractedSymbol[]>;
  /**
   * Every symbol of a staged source file before the change (at its old path
   * for a rename); empty for a file the change adds.
   */
  readonly extractBase: (file: StagedFile) => Promise<ExtractedSymbol[]>;
  /** Paths the change adds, edits or removes. */
  readonly changedPaths: ReadonlySet<string>;
  /** The authored knowledge in the change. */
  readonly knowledge: readonly ExtractionResult[];
  /** The authored knowledge before the change. */
  readonly readBaseKnowledge: () => readonly ExtractionResult[];
  /**
   * For a merge: the symbol records a merged side held whose requirement
   * links the merge result lost, with the links they had there.
   */
  readonly mergedRecords?: readonly ExtractionResult[];
  /** A file's text in the change; undefined when absent. */
  readonly readChanged: (path: string) => string | undefined;
  /** A file's text before the change; undefined when absent. */
  readonly readBase: (path: string) => string | undefined;
  readonly readContent: FirmEditGateOptions["readContent"];
  readonly readReceipt: FirmEditGateOptions["readReceipt"];
  readonly readContradictions?: FirmEditGateOptions["readContradictions"];
  readonly contradictedCodeNote?: FirmEditGateOptions["contradictedCodeNote"];
  readonly readAssumptions?: FirmEditGateOptions["readAssumptions"];
  readonly assumptionWithRollback?: FirmEditGateOptions["assumptionWithRollback"];
  readonly hasUnstagedChanges: (file: string) => boolean;
};

const SYMBOL_MANIFESTS = new Set([".kb/symbols.yaml", ".kb/symbols.yml"]);

/** A symbol record's source file, as removedSymbolRecords reads it. */
function recordFile(result: ExtractionResult): string {
  return result.sourceFile ?? result.entity.source;
}

/**
 * Records the change keeps whose declaration it removes: the file is
 * deleted, emptied or renamed away from the record, or the declaration is
 * gone or no longer exported. Each is judged like a removed record, since
 * hiding the code of a firm rule changes it at least as much as an edit. A
 * record whose declaration was not found before the change either (a form
 * the extractor does not list) is left out.
 */
async function vanishedDeclarations(
  input: StagedFirmEditInput,
  symbolsByFile: Map<string, readonly ExtractedSymbol[]>,
  readBaseRecords: () => readonly ExtractionResult[],
): Promise<{
  vanished: RemovedFirmSymbol[];
  /** File-level records whose file changed only in plain comments. */
  commentOnly: RemovedFirmSymbol[];
  /** Those whose file changed only in imports nothing uses. */
  importOnly: RemovedFirmSymbol[];
}> {
  const current = new Map(
    input.knowledge
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, result] as const),
  );
  const base = readBaseRecords().filter(
    (result) =>
      result.entity.type === "symbol" && current.has(result.entity.id),
  );
  const vanished: RemovedFirmSymbol[] = [];
  const commentOnly: RemovedFirmSymbol[] = [];
  const importOnly: RemovedFirmSymbol[] = [];
  const byFile = new Map<
    string,
    { result: ExtractionResult; requirementIds: string[] }[]
  >();
  for (const result of base) {
    const requirementIds = [
      ...new Set(
        result.relationships
          .filter(
            (relationship) =>
              relationship.type === "implements" &&
              relationship.to.startsWith("REQ-"),
          )
          .map((relationship) => relationship.to),
      ),
    ];
    if (requirementIds.length === 0) continue;
    const list = byFile.get(recordFile(result)) ?? [];
    list.push({ result, requirementIds });
    byFile.set(recordFile(result), list);
  }
  const read = new Set(input.sourceFiles.map((file) => file.path));
  for (const file of [
    ...input.sourceFiles,
    ...(input.unreadFiles ?? []).filter((entry) => !read.has(entry.path)),
  ]) {
    const basePath = file.oldPath ?? file.path;
    const records = byFile.get(basePath) ?? [];
    if (records.length === 0) continue;
    const baseSymbols = await input.extractBase(file);
    const before = new Set(baseSymbols.map((symbol) => symbol.name));
    const afterSymbols = symbolsByFile.get(file.path) ?? [];
    const exportedBefore = new Set(
      baseSymbols
        .filter((symbol) => symbol.exported !== false)
        .map((symbol) => symbol.name),
    );
    // Still written in the file, but the change stops exporting it.
    const unexported = (symbol: ExtractedSymbol) =>
      symbol.exported === false && exportedBefore.has(symbol.name);
    const after = new Set(
      afterSymbols
        .filter((symbol) => !unexported(symbol))
        .map((symbol) => symbol.name),
    );
    for (const { result, requirementIds } of records) {
      const title = result.entity.title;
      const now = current.get(result.entity.id) as ExtractionResult;
      const kept = recordFile(now) === file.path;
      if (!before.has(title)) {
        // A file-level record stands for the whole file, so any change of
        // the file edits it; a declaration-level record the extractor did
        // not list before the change is left out.
        if (result.entity.granularity_reason === undefined) continue;
        const text = kept ? input.readChanged(file.path) : undefined;
        const baseText = input.readBase(basePath);
        const entry = {
          sourceFile: basePath,
          symbol: title,
          requirementIds,
          ...(text === undefined
            ? {}
            : { codeHash: fileCode(text, file.path, afterSymbols).hash }),
        };
        // A file that changed only in plain comments below its first
        // declaration is not an edit of the code its record stands for.
        if (
          text !== undefined &&
          baseText !== undefined &&
          plainCommentOnlyFileChange({
            filePath: file.path,
            content: text,
            declarations: afterSymbols,
            baseContent: baseText,
            baseDeclarations: baseSymbols,
          })
        )
          commentOnly.push(entry);
        else if (
          text !== undefined &&
          baseText !== undefined &&
          unusedImportOnlyChange({
            filePath: file.path,
            content: text,
            baseContent: baseText,
          })
        )
          // Named where the file now is, should the change rename it.
          importOnly.push({ ...entry, sourceFile: file.path });
        else vanished.push(entry);
        continue;
      }
      if (kept && after.has(title)) continue;
      vanished.push({ sourceFile: basePath, symbol: title, requirementIds });
      // Judged once, as removed, not also as an edit of the hidden code.
      symbolsByFile.set(
        file.path,
        (symbolsByFile.get(file.path) ?? []).filter(
          (symbol) => symbol.name !== title || !unexported(symbol),
        ),
      );
    }
  }
  return { vanished, commentOnly, importOnly };
}

/**
 * The symbols of the change whose edit only touches plain `// ` comments:
 * each implements a requirement, is edited by the change's hunks, and has
 * the same code before and after without those comments.
 */
async function plainCommentOnlySymbols(
  input: StagedFirmEditInput,
  symbolsByFile: ReadonlyMap<string, readonly ExtractedSymbol[]>,
  deletedAfterByFile: ReadonlyMap<string, readonly number[]>,
): Promise<Set<ExtractedSymbol>> {
  const found = new Set<ExtractedSymbol>();
  for (const file of input.sourceFiles) {
    if (plainCommentLanguage(file.path) === undefined) continue;
    const symbols = symbolsByFile.get(file.path) ?? [];
    const content = input.readContent(file.path);
    if (content === undefined) continue;
    const touched = firmSymbolEdited(
      symbols,
      deletedAfterByFile.get(file.path),
    );
    const edited = symbols.filter(
      (symbol) =>
        implementedRequirementIds(symbol).length > 0 && touched(symbol),
    );
    if (edited.length === 0) continue;
    const baseSymbols = await input.extractBase(file);
    const baseContent = input.readBase(file.oldPath ?? file.path);
    for (const symbol of edited)
      if (
        plainCommentOnlyChange({
          symbol,
          content,
          symbols,
          baseContent,
          baseSymbols,
        })
      )
        found.add(symbol);
  }
  return found;
}

/**
 * The symbols that implement a requirement and use a name the change imports
 * from somewhere else: no hunk is theirs, and what they do changed.
 */
async function importChangedSymbols(
  input: StagedFirmEditInput,
  symbolsByFile: ReadonlyMap<string, readonly ExtractedSymbol[]>,
): Promise<Map<ExtractedSymbol, readonly string[]>> {
  const found = new Map<ExtractedSymbol, readonly string[]>();
  for (const file of input.sourceFiles) {
    const symbols = (symbolsByFile.get(file.path) ?? []).filter(
      (symbol) => implementedRequirementIds(symbol).length > 0,
    );
    if (symbols.length === 0) continue;
    const content = input.readContent(file.path);
    const baseContent = input.readBase(file.oldPath ?? file.path);
    if (content === undefined || baseContent === undefined) continue;
    for (const [symbol, names] of changedImportUses({
      filePath: file.path,
      content,
      baseContent,
      symbols,
    }))
      found.set(symbol, names);
  }
  return found;
}

/**
 * The current requirement in the change that supersedes `id`, if any: a
 * retired successor replaces nothing.
 */
export function currentSuccessor(
  knowledge: readonly ExtractionResult[],
  id: string,
): string | undefined {
  return knowledge.find(
    (result) =>
      result.entity.type === "req" &&
      result.entity.id !== id &&
      !isRetiredStatus(result.entity.status as string | undefined) &&
      result.relationships.some(
        (relationship) =>
          relationship.type === "supersedes" && relationship.to === id,
      ),
  )?.entity.id;
}

/** Whether a deletion hunk overlaps `span` in the pre-change file. */
function deletionOverlapsSpan(
  deletion: DeletionHunk,
  span: Pick<ExtractedSymbol["location"], "startLine" | "endLine">,
): boolean {
  const oldEnd = deletion.oldStart + deletion.oldCount - 1;
  return deletion.oldStart <= span.endLine && oldEnd >= span.startLine;
}

/**
 * The new-file lines after which a change removed lines, plus, for lines
 * removed from the top of a declaration (its first decorator or JSDoc),
 * a point inside the declaration: the removal sits just before the
 * declaration's new first line, which no changed line of the new file owns,
 * but the removed lines overlapped the declaration's span before the change.
 */
async function deletionPointsInDeclarations(
  input: StagedFirmEditInput,
  file: StagedFile,
  symbols: readonly PairedSymbol[],
): Promise<number[]> {
  const deletions = parseDeletions(file.diffText ?? "");
  const points = deletions.map((deletion) => deletion.after);
  const atTop = (deletion: DeletionHunk) =>
    symbols.flatMap((symbol) =>
      symbolSpans(symbol)
        .filter((span) => span.startLine === deletion.after + 1)
        .map((span) => ({ symbol, span })),
    );
  if (!deletions.some((deletion) => atTop(deletion).length > 0)) return points;
  const baseSymbols: readonly PairedSymbol[] = await input.extractBase(file);
  for (const deletion of deletions) {
    for (const { symbol, span } of atTop(deletion))
      if (
        baseSymbols.some(
          (base) =>
            base.name === symbol.name &&
            symbolSpans(base).some((baseSpan) =>
              deletionOverlapsSpan(deletion, baseSpan),
            ),
        )
      ) {
        points.push(span.startLine);
      }
  }
  return points;
}

/** A diff hunk that removes or replaces at least one line in the old file. */
type OldFileHunk = {
  readonly oldStart: number;
  readonly oldCount: number;
  readonly newStart: number;
  readonly newCount: number;
};

/** Every unified diff hunk that removes or replaces lines (`oldCount > 0`). */
function parseOldFileHunks(diffText: string): OldFileHunk[] {
  const hunks: OldFileHunk[] = [];
  for (const match of diffText.matchAll(
    /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/gm,
  )) {
    const oldCount = match[2] === undefined ? 1 : Number(match[2]);
    if (oldCount === 0) continue;
    hunks.push({
      oldStart: Number(match[1]),
      oldCount,
      newStart: Number(match[3]),
      newCount: match[4] === undefined ? 1 : Number(match[4]),
    });
  }
  return hunks;
}

/**
 * The names of declarations whose base span(s) own lines touched by a diff
 * hunk that no surviving new-file hunk or interior deletion point already
 * attributes to the declaration: this covers removing a leading JSDoc or
 * decorator from a 1-line declaration, cutting the tail off a declaration,
 * deleting either half of a non-adjacent value+type pair, or deleting any of
 * those in a replacement hunk (`newCount > 0`) that also edits an adjacent
 * line.
 */
async function boundaryDeletedNames(
  input: StagedFirmEditInput,
  file: StagedFile,
  symbols: readonly PairedSymbol[],
): Promise<{ names: Set<string>; grouped: Set<string> }> {
  const names = new Set<string>();
  const grouped = new Set<string>();
  const hunks = parseOldFileHunks(file.diffText ?? "");
  // Only unedited code that implements a requirement can need a synthetic
  // hunk; the base is not read for any other file.
  const implementing = symbols.filter(
    (symbol) =>
      symbol.hunkRanges.length === 0 &&
      implementedRequirementIds(symbol).length > 0,
  );
  if (hunks.length === 0 || implementing.length === 0)
    return { names, grouped };
  const baseSymbols: readonly PairedSymbol[] = await input.extractBase(file);
  for (const symbol of [...symbols, ...baseSymbols])
    if (symbol.clauses !== undefined) grouped.add(symbol.name);
  // Which declarations owned a removed line before the change.
  const ownership = lineOwnership(baseSymbols.map(pairedLines));
  for (const hunk of hunks) {
    const last = hunk.oldStart + hunk.oldCount - 1;
    for (const symbol of implementing) {
      if (
        hunk.newCount === 0 &&
        !grouped.has(symbol.name) &&
        symbolSpans(symbol).some(
          (span) =>
            span.startLine <= hunk.newStart && hunk.newStart < span.endLine,
        )
      )
        continue;
      if (
        baseSymbols.some(
          (base, index) =>
            base.name === symbol.name &&
            ownership.owns(index, hunk.oldStart, last),
        )
      )
        names.add(symbol.name);
    }
  }
  return { names, grouped };
}

export async function stagedFirmEditGateOptions(
  rawInput: StagedFirmEditInput,
): Promise<FirmEditGateOptions> {
  // A value and a type of one name are one symbol here, as in the review.
  const input: StagedFirmEditInput = {
    ...rawInput,
    extractAll: async (file) =>
      mergeValueTypePairs(await rawInput.extractAll(file)),
    extractBase: async (file) =>
      mergeValueTypePairs(await rawInput.extractBase(file)),
  };
  const symbolsByFile = new Map<string, readonly PairedSymbol[]>();
  const deletedAfterByFile = new Map<string, readonly number[]>();
  for (const file of input.sourceFiles) {
    if (file.content === undefined) continue;
    const declared: readonly PairedSymbol[] = await input.extractAll(file);
    const { names: cutOff, grouped } = await boundaryDeletedNames(
      input,
      file,
      declared,
    );
    const points = await deletionPointsInDeclarations(input, file, declared);
    symbolsByFile.set(
      file.path,
      declared.map((symbol) => ({
        ...symbol,
        ...(grouped.has(symbol.name)
          ? { deletionsFromBase: true as const }
          : {}),
        ...(cutOff.has(symbol.name) && symbol.hunkRanges.length === 0
          ? {
              hunkRanges: [
                {
                  start: symbol.location.endLine,
                  end: symbol.location.endLine,
                },
              ],
            }
          : {}),
      })),
    );
    deletedAfterByFile.set(file.path, points);
  }
  const manifestChanged = [...SYMBOL_MANIFESTS].some((path) =>
    input.changedPaths.has(path),
  );
  const shardChanged = [...input.changedPaths].some((path) =>
    path.startsWith(".kb/relationships/"),
  );
  let baseKnowledge: readonly ExtractionResult[] | undefined;
  // The base records are the current ones unless the change edits a
  // manifest or a relationship shard, so the base is read only then.
  const readBaseRecords = () => {
    if (!manifestChanged && !shardChanged) return input.knowledge;
    baseKnowledge ??= input.readBaseKnowledge();
    return baseKnowledge;
  };
  const vanishedResult = await vanishedDeclarations(
    input,
    symbolsByFile,
    readBaseRecords,
  );
  // Removing a record, or its link, needs a manifest or shard change.
  const removedSymbols = [
    ...(manifestChanged || shardChanged
      ? removedSymbolRecords(readBaseRecords(), input.knowledge)
      : []),
    ...removedSymbolRecords(input.mergedRecords ?? [], input.knowledge),
    ...vanishedResult.vanished,
  ];
  const plainCommentOnly = await plainCommentOnlySymbols(
    input,
    symbolsByFile,
    deletedAfterByFile,
  );
  const supersededInChange = (id: string) =>
    input.knowledge.some(
      (result) =>
        result.relationships.some(
          (relationship) =>
            relationship.type === "supersedes" && relationship.to === id,
        ) &&
        (shardChanged || input.changedPaths.has(result.entity.source)),
    );
  return {
    symbolsByFile,
    deletedAfterByFile,
    removedSymbols,
    plainCommentOnly,
    plainCommentOnlyRecords: vanishedResult.commentOnly,
    importChanged: await importChangedSymbols(input, symbolsByFile),
    importOnlyRecords: vanishedResult.importOnly,
    supersededBy: (id) => currentSuccessor(input.knowledge, id),
    readContent: input.readContent,
    readRequirement: (id) =>
      input.knowledge.find((result) => result.entity.id === id)?.entity,
    readRequirementText: (requirement) => input.readChanged(requirement.source),
    requirementChanged: (requirement) => {
      const baseText = input.readBase(requirement.source);
      return firmRequirementRestated({
        requirement,
        documentText: input.readChanged(requirement.source),
        baseText,
        supersededInChange: supersededInChange(requirement.id),
      });
    },
    readReceipt: input.readReceipt,
    ...(input.readContradictions === undefined
      ? {}
      : { readContradictions: input.readContradictions }),
    ...(input.contradictedCodeNote === undefined
      ? {}
      : { contradictedCodeNote: input.contradictedCodeNote }),
    ...(input.readAssumptions === undefined
      ? {}
      : { readAssumptions: input.readAssumptions }),
    ...(input.assumptionWithRollback === undefined
      ? {}
      : { assumptionWithRollback: input.assumptionWithRollback }),
    hasUnstagedChanges: input.hasUnstagedChanges,
  };
}
