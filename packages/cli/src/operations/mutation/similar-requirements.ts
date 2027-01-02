/**
 * The requirements a new one may repeat, found by the words they share. It
 * reads the authored knowledge base only: no plugin is loaded and no
 * freshness is inspected, and a long-lived process reuses what it already
 * loaded and indexed.
 */

import { SearchDeadlineError } from "../../decision-corpus.js";
import { searchDecisions } from "../../decision-search.js";

/** How long a write waits for the list before it says it was left out. */
export const SIMILAR_BUDGET_MS = 2000;

/** More than are shown, since the write itself and replaced rules drop out. */
const CANDIDATES = 8;

/** The ids closest to a statement, best first; null when time ran out. */
export async function similarRequirementIds(
  statement: string,
  workspaceRoot: string,
  budgetMs: number = SIMILAR_BUDGET_MS,
): Promise<string[] | null> {
  try {
    const found = await searchDecisions(workspaceRoot, {
      query: statement,
      types: ["req"],
      limit: CANDIDATES,
      deadline: Date.now() + budgetMs,
    });
    return found.cards.map((card) => card.id);
  } catch (error) {
    if (error instanceof SearchDeadlineError) return null;
    throw error;
  }
}
