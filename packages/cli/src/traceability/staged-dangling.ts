import type { Violation } from "../public/check-types.js";
import type { DanglingRelationship } from "./snapshot-knowledge.js";

/**
 * The staged findings for relationships whose endpoint the staged knowledge
 * does not hold, under the rule full `kibi check` reports them with. A merge
 * gets there when one side deletes an entity the other side links to.
 */
export function danglingViolations(
  relationships: readonly DanglingRelationship[],
): Violation[] {
  return relationships.map(({ type, from, to }) => ({
    rule: "no-dangling-refs",
    entityId: from,
    description: `${from} ${type} ${to}, but the staged knowledge does not hold both. Restore the missing entity and stage it, or remove the link (kb_delete) and stage that.`,
  }));
}
