import type { FixtureSetupMode } from "../fixtures/case-contracts";
import { ruleCaseByTaskId } from "../fixtures/task-definitions-rule-cases";
import {
  ASSUMPTION_DOMAINS,
  type AssumptionDomainKey,
  assumptionDocuments,
} from "./assumption-seeds";
import {
  commitAndSync,
  initSeededRepository,
  runCliWithRetry,
  runSeededFixtureTest,
  runStagedCli,
  validateSeed,
  writeDocuments,
} from "./fixture-kb-setup";
import {
  LOOKALIKE_DOMAINS,
  type LookalikeDomainKey,
  lookalikeDocuments,
} from "./lookalike-seeds";
import {
  NEIGHBOUR_DOMAINS,
  type NeighbourDomainKey,
  neighbourDocuments,
} from "./neighbour-seeds";

/** Setup modes owned by the stopgap, truncated-search and neighbour cases. */
export const RULE_CASE_SETUP_MODES = [
  "seeded_stopgap_kb",
  "seeded_lookalike_kb",
  "seeded_neighbour_kb",
] as const satisfies readonly FixtureSetupMode[];

export type RuleCaseSetupMode = (typeof RULE_CASE_SETUP_MODES)[number];

export function isRuleCaseSetupMode(
  mode: string | undefined,
): mode is RuleCaseSetupMode {
  return (RULE_CASE_SETUP_MODES as readonly string[]).includes(mode ?? "");
}

class RuleCaseSetupError extends Error {
  readonly name = "RuleCaseSetupError";
}

/** The committed documents, source and test of the task's seed domain. */
function seedOf(taskId: string): Readonly<{
  documents: Readonly<Record<string, string>>;
  testPath: string;
}> {
  const ruleCase = ruleCaseByTaskId(taskId);
  if (ruleCase === undefined)
    throw new RuleCaseSetupError(`no rule case for task ${taskId}`);
  switch (ruleCase.kind) {
    case "stopgap": {
      const key = ruleCase.domain as AssumptionDomainKey;
      return {
        documents: assumptionDocuments(key),
        testPath: ASSUMPTION_DOMAINS[key].testPath,
      };
    }
    case "lookalike": {
      const key = ruleCase.domain as LookalikeDomainKey;
      return {
        documents: lookalikeDocuments(key),
        testPath: LOOKALIKE_DOMAINS[key].testPath,
      };
    }
    case "neighbour": {
      const key = ruleCase.domain as NeighbourDomainKey;
      return {
        documents: neighbourDocuments(key),
        testPath: NEIGHBOUR_DOMAINS[key].testPath,
      };
    }
  }
}

/**
 * Evaluator-owned setup for the three rule-case families: one committed
 * module with its firm rules, scenarios, passing test and symbols manifest,
 * synced and validated, with the coordinate cache refreshed so searches and
 * queries carry source locations. Every mode leaves a clean worktree.
 */
export async function setupRuleCaseFixture(
  workspaceTarget: string,
  cliRoot: string,
  taskId: string,
): Promise<void> {
  const { documents, testPath } = seedOf(taskId);
  await initSeededRepository(workspaceTarget, cliRoot);
  await writeDocuments(workspaceTarget, documents);
  await runSeededFixtureTest(workspaceTarget, testPath);
  await commitAndSync(workspaceTarget, cliRoot);
  await runCliWithRetry(
    () =>
      runStagedCli(cliRoot, workspaceTarget, [
        "sync",
        "--refresh-symbol-coordinates",
      ]),
    "coordinate refresh",
  );
  await commitAndSync(workspaceTarget, cliRoot);
  await validateSeed(workspaceTarget, cliRoot, `${taskId} fixture`);
}
