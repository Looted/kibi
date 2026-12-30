import path from "node:path";
import { runAggregatedChecks } from "../commands/aggregated-checks.js";
import type { ExtractionResult } from "../extractors/markdown.js";
import type { Violation } from "../public/check-types.js";
import { isEntityLanePath } from "../utils/kb-paths.js";
import { readBaseSnapshotKnowledge } from "./snapshot-knowledge.js";
import {
  readTreeManifest,
  type stagedRequirementRules,
} from "./staged-requirement-rules.js";

/** The requirement-scoped rules a staged tree's KB schema enables. */
type StagedRequirementRules = NonNullable<
  ReturnType<typeof stagedRequirementRules>
>;
import { cleanupTempKb, projectedTempKb } from "./temp-kb.js";

/**
 * Canonical rules that decide whether the staged knowledge is consistent:
 * requirement contradictions (pairwise, and joint ones whose certificate the
 * independent checker re-verifies), success scenarios a current requirement
 * forbids, and exceptions that name claims they cannot waive. They read only
 * authored knowledge, so the staged tree alone decides them.
 */
const STAGED_CONSISTENCY_RULES: readonly string[] = [
  "domain-contradictions",
  "scenario-feasibility",
  "exception-claim-keys",
  "kb-consistency",
];

type SnapshotReader = Readonly<{
  baseTree: string;
  headTree: string;
  readGit(args: readonly string[]): Buffer;
  readBlobs(oids: readonly string[]): ReadonlyMap<string, Buffer>;
}>;

/**
 * True when the staged change set touches entity documents or relationship
 * shards, the only knowledge these rules read. A symbols manifest change
 * alone cannot change their outcome.
 */
export function stagesKnowledge(paths: readonly string[]): boolean {
  return paths.some(
    (file) =>
      (isEntityLanePath(file) && file.endsWith(".md")) ||
      (file.startsWith(".kb/relationships/") && /\.ya?ml$/.test(file)),
  );
}

function violationKey(violation: Violation): string {
  return JSON.stringify([
    violation.rule,
    violation.entityId,
    violation.description,
  ]);
}

/**
 * The knowledge these rules read: every entity except code symbols, and the
 * relationships between them. Symbols and their edges are most of a large
 * KB and would dominate the projection time of a pre-commit hook.
 */
function withoutSymbols(knowledge: ExtractionResult[]): ExtractionResult[] {
  const ids = new Set(
    knowledge
      .filter(({ entity }) => entity.type !== "symbol")
      .map(({ entity }) => entity.id),
  );
  return knowledge
    .filter(({ entity }) => ids.has(entity.id))
    .map((result) => ({
      ...result,
      relationships: result.relationships.filter(
        (relationship) =>
          ids.has(relationship.from) && ids.has(relationship.to),
      ),
    }));
}

/** A requirement-scoped finding is one per rule and entity. */
function scopedKey(violation: Violation): string {
  return JSON.stringify([violation.rule, violation.entityId]);
}

async function consistencyViolations(
  knowledge: ExtractionResult[],
  tree: string,
  scoped: StagedRequirementRules | undefined,
  cacheDir: string | undefined,
  schemaVersion: number,
): Promise<Violation[]> {
  const ctx = await projectedTempKb(withoutSymbols(knowledge), cacheDir);
  try {
    const found = await runAggregatedChecks(
      ctx.prolog,
      new Set([...STAGED_CONSISTENCY_RULES, ...(scoped?.rules ?? [])]),
      schemaVersion,
    );
    if (scoped !== undefined)
      found.push(...(await scoped.evaluate(ctx.prolog, tree, knowledge)));
    return found;
  } finally {
    await cleanupTempKb(ctx.tempDir);
  }
}

/**
 * Consistency violations the staged tree has and the base tree does not.
 * A violation already present at the base commit does not block an
 * unrelated commit; full `kibi check` still reports it. The base tree is
 * only analyzed when the staged tree has violations.
 *
 * Both trees are judged at the KB schema the staged tree's manifest declares,
 * so a rule a later schema introduced does not judge a knowledge base that has
 * not taken the upgrade; a tree without a manifest predates every such rule.
 *
 * With `cacheDir` each tree's projected knowledge is cached between runs
 * (see temp-kb.ts projectBase); the violations are the same without it.
 *
 * `scoped` adds requirement-scoped rules (see staged-requirement-rules):
 * their findings block only on an entity the commit stages, and only when
 * the base tree has no finding of the same rule on that entity.
 */
export async function collectIntroducedConsistencyViolations(
  snapshot: SnapshotReader,
  headKnowledge: ExtractionResult[],
  scoped?: StagedRequirementRules,
  cacheDir?: string,
): Promise<Violation[]> {
  // Each tree has its own cache directory: they hold different entities (and
  // neither the symbols the gate's symbol store keeps), so sharing one would
  // rewrite it on every run. The base tree is the HEAD commit and so matches
  // the cache of the previous run; the head tree differs by what was staged.
  const cacheIn = (name: string): string | undefined =>
    cacheDir === undefined ? undefined : path.join(cacheDir, name);
  const headCache = cacheIn("consistency-head");
  const baseCache = cacheIn("consistency-base");
  const consistencyRules = new Set(STAGED_CONSISTENCY_RULES);
  const schemaVersion = readTreeManifest(snapshot)?.schemaVersion ?? 0;
  const key = (violation: Violation): string =>
    consistencyRules.has(violation.rule)
      ? violationKey(violation)
      : scopedKey(violation);
  const head = (
    await consistencyViolations(
      headKnowledge,
      snapshot.headTree,
      scoped,
      headCache,
      schemaVersion,
    )
  ).filter(
    (violation) =>
      consistencyRules.has(violation.rule) ||
      scoped?.entityIds.has(violation.entityId) === true,
  );
  if (head.length === 0) return [];
  const base = await consistencyViolations(
    readBaseSnapshotKnowledge(
      snapshot.readGit,
      snapshot.baseTree,
      snapshot.readBlobs,
    ),
    snapshot.baseTree,
    scoped,
    baseCache,
    schemaVersion,
  );
  const existing = new Set(base.map(key));
  return head.filter((violation) => !existing.has(key(violation)));
}

/** Text lines for introduced consistency violations, in `kibi check` form. */
export function formatConsistencyViolations(
  violations: readonly Violation[],
  kind = "consistency",
): string[] {
  const lines = [
    `Found ${violations.length} ${kind} violation(s) introduced by the staged changes:`,
    "",
  ];
  for (const violation of violations) {
    lines.push(`[${violation.rule}] ${violation.entityId}`);
    if (violation.source) lines.push(`  Source: ${violation.source}`);
    lines.push(`  ${violation.description}`);
    if (violation.suggestion)
      lines.push(`  Suggestion: ${violation.suggestion}`);
    lines.push("");
  }
  return lines;
}
