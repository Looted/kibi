import type { ExtractionResult } from "../extractors/markdown.js";
import { isCurrentFirmRequirement } from "../public/impact/firm-edit-gate.js";
import { currentSuccessor } from "../public/impact/firm-edit-staged.js";
import type { MergeSides } from "./git-change-snapshot.js";
import { readBaseSnapshotKnowledge } from "./snapshot-knowledge.js";

/** The relationships that tie a symbol to the requirement it answers to. */
const CODE_LINKS = new Set(["implements", "covered_by"]);

type Relationship = ExtractionResult["relationships"][number];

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
 * The symbol records whose code links a merge would lose: each link HEAD
 * holds, or a merged side added since the histories parted, that the merge
 * result no longer has. Every such record carries all those links, as it had
 * them before the merge. A link HEAD itself removed earlier is not lost by
 * the merge: the other side merely still holds the old copy.
 */
export function mergeDroppedSymbolRecords(input: {
  readonly sides: MergeSides;
  /** The authored knowledge of the merge result. */
  readonly result: readonly ExtractionResult[];
  readonly readGit: (args: readonly string[]) => Buffer;
  readonly readBlobs: (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
}): ExtractionResult[] {
  const read = (tree: string) =>
    symbolRecords(
      readBaseSnapshotKnowledge(input.readGit, tree, input.readBlobs),
    );
  const before = read(input.sides.headTree);
  for (const side of input.sides.incoming) {
    const shared =
      side.baseTree === undefined
        ? new Map<string, ExtractionResult>()
        : read(side.baseTree);
    for (const [id, record] of read(side.tree)) {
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
  return [...before.values()].filter((record) => {
    const kept = after.get(record.entity.id);
    const links = new Set(kept?.relationships.map(linkKey));
    return record.relationships.some(
      (link) =>
        kept?.entity.title !== record.entity.title || !links.has(linkKey(link)),
    );
  });
}

/**
 * The dropped records that still exist and answered to a firm requirement:
 * their coverage is judged as if the commit had edited their manifest entry.
 */
export function mergeDroppedCoverageIds(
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
