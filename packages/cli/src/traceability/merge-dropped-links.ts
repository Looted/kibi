import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditLegacyReceiptPath,
  firmEditReceiptPath,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../extractors/markdown.js";
import {
  isCurrentFirmRequirement,
  requirementStatement,
  reviewState,
} from "../public/impact/firm-edit-gate.js";
import { currentSuccessor } from "../public/impact/firm-edit-staged.js";
import type { MergeSides } from "./git-change-snapshot.js";
import { readBaseSnapshotKnowledge } from "./snapshot-knowledge.js";

/** The relationships that tie a symbol to the requirement it answers to. */
const CODE_LINKS = new Set(["implements", "covered_by"]);

type Relationship = ExtractionResult["relationships"][number];

/**
 * The knowledge compiled for each revision, per snapshot reader: a commit
 * check asks about one merge more than once, and each compile reads the whole
 * knowledge base. A revision is an object id, so what it holds never changes.
 */
const compiledKnowledge = new WeakMap<
  (args: readonly string[]) => Buffer,
  Map<string, readonly ExtractionResult[]>
>();

const linkKey = (link: Relationship): string => `${link.type}\0${link.to}`;

/**
 * The records of one side, by id, each with only its code links. Only a symbol
 * may hold one, so every other record ends up with none and is never reported.
 */
function symbolRecords(
  knowledge: readonly ExtractionResult[],
): Map<string, ExtractionResult> {
  return new Map(
    knowledge.map((result) => [
      result.entity.id,
      {
        ...result,
        relationships: result.relationships.filter((link) =>
          CODE_LINKS.has(link.type),
        ),
      },
    ]),
  );
}

/**
 * A dropped symbol record, with the keys of those of its links that a merged
 * side removed itself: the merge resolution did not lose them.
 */
export type MergeDroppedRecord = ExtractionResult &
  Readonly<{ removedByMergedSide?: ReadonlySet<string> }>;

/**
 * Whether the branch being merged accepted a removal of an implements link.
 * Its tip holds a `keeps` receipt that was current in the commit which wrote
 * it, against the requirement as it was worded there, so a later restatement
 * on that branch leaves the removal accepted. Or the merge result holds the
 * target as a firm requirement while neither HEAD nor the commit that removed
 * the link did: the merged branch promoted it afterwards, so no review was
 * asked for. A covered_by link has neither.
 */
function acceptedRemovals(
  result: readonly ExtractionResult[],
  headTree: string,
  readGit: (args: readonly string[]) => Buffer,
  knowledgeOf: (revision: string) => readonly ExtractionResult[],
) {
  const isFirmIn = (
    knowledge: readonly ExtractionResult[],
    id: string,
  ): boolean => {
    const requirement = knowledge.find((row) => row.entity.id === id);
    return (
      requirement !== undefined &&
      isCurrentFirmRequirement(requirement.entity, (superseded) =>
        currentSuccessor(knowledge, superseded),
      )
    );
  };
  // rationale: an empty catch body also returns undefined.
  // Stryker disable BlockStatement
  const show = (revision: string, file: string): string | undefined => {
    try {
      return readGit(["show", `${revision}:${file}`]).toString("utf8");
    } catch {
      return undefined;
    }
  };
  // Stryker restore BlockStatement
  // A receipt or a removal older than the histories' last shared commit
  // belongs to an earlier change, so only the branch's own commits count.
  const ownCommits = (side: MergeSides["incoming"][number]): string =>
    side.baseCommit === undefined
      ? side.commit
      : `${side.baseCommit}..${side.commit}`;
  const reviewed = (
    side: MergeSides["incoming"][number],
    record: ExtractionResult,
    link: Relationship,
  ): boolean => {
    const symbol = record.entity.title;
    const sourceFile = record.sourceFile ?? record.entity.source;
    // rationale: only an id that is no requirement id has no receipt path,
    // and Git shows no file for an unfiltered undefined either.
    // Stryker disable MethodExpression,ConditionalExpression
    const paths = [
      firmEditReceiptPath(link.to, sourceFile, symbol),
      firmEditLegacyReceiptPath(link.to, sourceFile, symbol),
    ].filter((file) => file !== undefined);
    // Stryker restore MethodExpression,ConditionalExpression
    if (
      // rationale: a covered_by link names a test, which has no receipt path,
      // so no file is found for it either way.
      // Stryker disable next-line ConditionalExpression
      link.type !== "implements" ||
      !paths.some((file) => show(side.tree, file) !== undefined)
    )
      return false;
    const written = readGit([
      "log",
      "-1",
      "--format=%H",
      ownCommits(side),
      "--",
      ...paths,
    ])
      .toString("utf8")
      .trim();
    if (written === "") return false;
    const requirement = knowledgeOf(written).find(
      (row) => row.entity.id === link.to,
    );
    if (requirement === undefined) return false;
    return (
      reviewState({
        requirementId: link.to,
        statement: requirementStatement(
          requirement.entity,
          show(written, requirement.entity.source),
        ),
        sourceFile,
        symbol,
        codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
        readReceipt: (file) => show(side.tree, file),
      }).state === "kept"
    );
  };
  // The newest commit of the branch that lacks the link while each of its
  // parents holds it is the one that removed it. The walk ends at the merge
  // base, whose knowledge is already compiled from its tree.
  const removedWhileNotFirm = (
    side: MergeSides["incoming"][number],
    record: ExtractionResult,
    link: Relationship,
  ): boolean => {
    const holds = (revision: string): boolean =>
      knowledgeOf(
        revision === side.baseCommit ? (side.baseTree as string) : revision,
      ).some(
        (row) =>
          row.entity.id === record.entity.id &&
          row.relationships.some((held) => linkKey(held) === linkKey(link)),
      );
    const history = readGit([
      "log",
      "--topo-order",
      "--format=%H %P",
      ownCommits(side),
      "--",
      ".kb/symbols.yaml",
      ".kb/symbols.yml",
      ".kb/relationships",
    ]).toString("utf8");
    for (const line of history.split("\n").filter(Boolean)) {
      const [commit, ...parents] = line.split(" ") as [string, ...string[]];
      if (!holds(commit) && parents.every(holds))
        return !isFirmIn(knowledgeOf(commit), link.to);
    }
    return false;
  };
  return (
    side: MergeSides["incoming"][number],
    record: ExtractionResult,
    link: Relationship,
  ): boolean =>
    reviewed(side, record, link) ||
    (isFirmIn(result, link.to) &&
      !isFirmIn(knowledgeOf(headTree), link.to) &&
      removedWhileNotFirm(side, record, link));
}

/**
 * The symbol records whose code links a merge would lose: each link HEAD
 * holds, or a merged side added since the histories parted, that the merge
 * result no longer has. Every such record carries all those links, as it had
 * them before the merge. A link HEAD itself removed earlier is not lost by
 * the merge: the other side merely still holds the old copy. Neither is a
 * link a merged side removed and its own branch accepted. A link a merged
 * side removed without that is carried for the gates to judge, and marked as
 * removed by that side. A record a merged side renamed keeps the new name.
 */
export function mergeDroppedSymbolRecords(input: {
  readonly sides: MergeSides;
  /** The authored knowledge of the merge result. */
  readonly result: readonly ExtractionResult[];
  readonly readGit: (args: readonly string[]) => Buffer;
  readonly readBlobs: (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
}): MergeDroppedRecord[] {
  const cache =
    compiledKnowledge.get(input.readGit) ??
    new Map<string, readonly ExtractionResult[]>();
  compiledKnowledge.set(input.readGit, cache);
  const knowledgeOf = (revision: string): readonly ExtractionResult[] => {
    const knowledge =
      cache.get(revision) ??
      readBaseSnapshotKnowledge(input.readGit, revision, input.readBlobs);
    cache.set(revision, knowledge);
    return knowledge;
  };
  const read = (tree: string) => symbolRecords(knowledgeOf(tree));
  const before = read(input.sides.headTree);
  const removed = new Set<string>();
  const reviewed = new Set<string>();
  const accepted = acceptedRemovals(
    input.result,
    input.sides.headTree,
    input.readGit,
    knowledgeOf,
  );
  const renamed = new Set<string>();
  for (const side of input.sides.incoming) {
    const shared =
      side.baseTree === undefined
        ? new Map<string, ExtractionResult>()
        : read(side.baseTree);
    const tip = read(side.tree);
    for (const [id, old] of shared) {
      const now = tip.get(id);
      const held = new Set(now?.relationships.map(linkKey));
      for (const link of old.relationships) {
        if (held.has(linkKey(link))) continue;
        removed.add(`${id}\0${linkKey(link)}`);
        if (accepted(side, old, link)) reviewed.add(`${id}\0${linkKey(link)}`);
      }
      if (now !== undefined && now.entity.title !== old.entity.title)
        renamed.add(`${id}\0${now.entity.title}`);
    }
    for (const [id, record] of tip) {
      const old = new Set(shared.get(id)?.relationships.map(linkKey));
      const added = record.relationships.filter(
        (link) => !old.has(linkKey(link)),
      );
      const known = before.get(id);
      before.set(id, {
        ...(known ?? record),
        relationships: [...(known?.relationships ?? []), ...added],
      });
    }
  }
  const after = symbolRecords(input.result);
  return [...before].flatMap(([id, record]) => {
    const kept = after.get(id);
    const title = kept?.entity.title;
    const expected = renamed.has(`${id}\0${title}`)
      ? (title as string)
      : record.entity.title;
    // Both sides may have added the same link, which is one link.
    const relationships = [
      ...new Map(
        record.relationships.map((link) => [linkKey(link), link]),
      ).values(),
    ].filter((link) => !reviewed.has(`${id}\0${linkKey(link)}`));
    const held = new Set(kept?.relationships.map(linkKey));
    const lost = relationships.some(
      (link) => title !== expected || !held.has(linkKey(link)),
    );
    return lost
      ? [
          {
            ...record,
            entity: { ...record.entity, title: expected },
            relationships,
            removedByMergedSide: new Set(
              relationships
                .map(linkKey)
                .filter((key) => removed.has(`${id}\0${key}`)),
            ),
          },
        ]
      : [];
  });
}

/** A code link a merge commit drops, reported without blocking. */
export type MergeDroppedLinkWarning = Readonly<{
  id: "merge_dropped_code_link";
  severity: "warning";
  blocking: false;
  symbolId: string;
  linkType: string;
  target: string;
  message: string;
  suggestion: string;
}>;

/**
 * One warning for each link of the dropped records that the merge resolution
 * itself lost: the result no longer has it, and no merged side removed it. A
 * record the result names after another symbol has lost all of its links. A
 * firm requirement's link also gets the blocking findings of the gate that
 * judges it, whoever removed it.
 */
function mergeDroppedLinkWarnings(
  dropped: readonly MergeDroppedRecord[],
  result: readonly ExtractionResult[],
): MergeDroppedLinkWarning[] {
  const after = symbolRecords(result);
  return dropped.flatMap((record) => {
    const { id, title } = record.entity;
    const kept = after.get(id);
    // rationale: no link key equals a stand-in entry, so any other fallback
    // list holds nothing either.
    const held = new Set(
      // Stryker disable next-line ArrayDeclaration
      kept?.entity.title === title ? kept.relationships.map(linkKey) : [],
    );
    return record.relationships
      .filter(
        (link) =>
          !held.has(linkKey(link)) &&
          !record.removedByMergedSide?.has(linkKey(link)),
      )
      .map((link) => ({
        id: "merge_dropped_code_link" as const,
        severity: "warning" as const,
        blocking: false as const,
        symbolId: id,
        linkType: link.type,
        target: link.to,
        message: `The merge drops the ${link.type} link from ${id} (${title}) to ${link.to}.`,
        suggestion:
          "Restore the link and stage it if the merge resolution lost it.",
      }));
  });
}

/**
 * The dropped records that still exist and answered to a firm requirement:
 * their coverage is judged as if the commit had edited their manifest entry.
 */
function mergeDroppedCoverageIds(
  dropped: readonly ExtractionResult[],
  result: readonly ExtractionResult[],
): string[] {
  const requirements = new Map(
    result.map((row) => [row.entity.id, row.entity] as const),
  );
  return dropped
    .filter(
      (record) =>
        requirements.has(record.entity.id) &&
        record.relationships.some((link) => {
          const requirement = requirements.get(link.to);
          return (
            link.type === "implements" &&
            requirement !== undefined &&
            isCurrentFirmRequirement(requirement, (id) =>
              currentSuccessor(result, id),
            )
          );
        }),
    )
    .map((record) => record.entity.id);
}

/**
 * What the commit gate does with the dropped records: the ids whose coverage
 * it judges, and a warning for every link the merge resolution lost.
 */
export function judgeMergeDroppedRecords(
  dropped: readonly MergeDroppedRecord[],
  result: readonly ExtractionResult[],
): { coverageIds: string[]; warnings: MergeDroppedLinkWarning[] } {
  return {
    coverageIds: mergeDroppedCoverageIds(dropped, result),
    warnings: mergeDroppedLinkWarnings(dropped, result),
  };
}
