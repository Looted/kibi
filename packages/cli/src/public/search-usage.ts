/**
 * What a diagnostic usage row keeps about one kb_search: what it returned,
 * what it was asked and what code and models answered it. The CLI and MCP
 * writers both use this, so their rows match.
 */
import { execFileSync } from "node:child_process";
import type { RankedCandidate } from "@getkibi/agent-core/retrieval";
import { normalizeResultPayload } from "./operations/result-envelope.js";

/** Longest list a row keeps. */
const LIST_LIMIT = 30;
const GIT_TIMEOUT_MS = 2000;
/** How long a workspace's `.kb/` status is reused between rows. */

/**
 * Filled by the search while it ranks. A caller passes one only in diagnostic
 * mode; the search's result is the same with or without it.
 */
export type SearchTrace = {
  /** The text that was ranked: paths relativized, facet words appended. */
  normalizedQuery?: string;
  /** Files the search ranked against, passed or inferred from the question. */
  anchorFiles?: readonly string[];
  /** The meaning-ranking provider that answered, when one did. */
  hintsProvider?: {
    readonly pluginId: string;
    readonly pluginVersion: string;
    readonly model?: string;
  };
  candidates?: readonly (RankedCandidate & { meaningScore?: number })[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function returnedResults(data: Record<string, unknown>) {
  return records(data.results)
    .slice(0, LIST_LIMIT)
    .map((row) => {
      const entity = isRecord(row.entity) ? row.entity : row;
      return {
        id: entity.id,
        type: entity.type,
        ...(typeof row.score === "number" ? { score: row.score } : {}),
      };
    });
}

/**
 * How the result labels its answer: `abstained` and `weak` name no governing
 * requirement, `candidates` names close ones to confirm, `governing` names
 * them, and `none` means no current requirement was named.
 */
function answerBlock(data: Record<string, unknown>) {
  const analysis = isRecord(data.queryAnalysis) ? data.queryAnalysis : {};
  const answer = isRecord(data.answer) ? data.answer : {};
  const governing = records(answer.governing);
  const facts = [
    ...governing.flatMap((requirement) => records(requirement.facts)),
    ...records(answer.ungoverned),
  ];
  const subjectKeys = facts.flatMap((fact) =>
    fact.factKind === "subject" && typeof fact.claim === "string"
      ? [fact.claim]
      : [],
  );
  const kind = analysis.abstained
    ? "abstained"
    : analysis.weak
      ? "weak"
      : governing.length === 0
        ? "none"
        : analysis.ambiguous
          ? "candidates"
          : "governing";
  return {
    kind,
    governing_ids: governing.slice(0, LIST_LIMIT).map((entry) => entry.id),
    subject_keys: [...new Set(subjectKeys)].slice(0, LIST_LIMIT),
    ...(typeof analysis.coverage === "number"
      ? { coverage: analysis.coverage }
      : {}),
    ...(typeof analysis.topScore === "number"
      ? { top_score: analysis.topScore }
      : {}),
  };
}

function git(workspaceRoot: string, args: readonly string[]): string | null {
  try {
    return execFileSync("git", ["-C", workspaceRoot, ...args], {
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS,
      stdio: ["ignore", "pipe", "ignore"],
      // `status` must not rewrite the index under a running Git command.
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    }).trim();
  } catch {
    return null;
  }
}

function kbDirty(workspaceRoot: string): boolean | null {
  const status = git(workspaceRoot, [
    "status",
    "--porcelain",
    "--",
    ".kb",
    // The log itself is not knowledge, ignored or not.
    ":(exclude).kb/usage.log",
  ]);
  return status === null ? null : status !== "";
}

/** The commit searched and whether `.kb/` differs from it; null outside Git. */
export function kbGitState(workspaceRoot: string): {
  kb_commit: string | null;
  kb_dirty: boolean | null;
} {
  return {
    kb_commit: git(workspaceRoot, ["rev-parse", "HEAD"]),
    kb_dirty: kbDirty(workspaceRoot),
  };
}

/** The fields a kb_search row adds to the ones every row has. */
export function searchUsageFields(input: {
  readonly workspaceRoot: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** The operation's result or envelope; absent or a failure on error. */
  readonly result?: unknown;
  readonly trace?: SearchTrace | undefined;
}): Record<string, unknown> {
  const { data } = normalizeResultPayload(input.result);
  const trace = input.trace ?? {};
  const provider = trace.hintsProvider;
  return {
    search_inputs: {
      ...(trace.normalizedQuery === undefined
        ? {}
        : { normalized_query: trace.normalizedQuery }),
      source_locations: records(input.args.sourceLocations).slice(
        0,
        LIST_LIMIT,
      ),
      ...(trace.anchorFiles === undefined
        ? {}
        : { anchor_files: trace.anchorFiles.slice(0, LIST_LIMIT) }),
    },
    ...(data && Array.isArray(data.results)
      ? {
          search_results: returnedResults(data),
          search_answer: answerBlock(data),
        }
      : {}),
    ...(provider
      ? {
          search_versions: {
            hints_plugin: `${provider.pluginId}@${provider.pluginVersion}`,
            ...(provider.model ? { hints_model: provider.model } : {}),
          },
        }
      : {}),
    ...(trace.candidates
      ? {
          search_ranking: trace.candidates
            .slice(0, LIST_LIMIT)
            .map((candidate) => ({
              id: candidate.id,
              ...(candidate.bm25Rank === undefined
                ? {}
                : { bm25_rank: candidate.bm25Rank }),
              ...(candidate.meaningScore === undefined
                ? {}
                : {
                    meaning_score:
                      Math.round(candidate.meaningScore * 10_000) / 10_000,
                  }),
              ...(candidate.meaningRank === undefined
                ? {}
                : { meaning_rank: candidate.meaningRank }),
              fused_rank: candidate.fusedRank,
              final_rank: candidate.finalRank,
              anchored: candidate.anchored,
            })),
        }
      : {}),
    ...kbGitState(input.workspaceRoot),
  };
}
