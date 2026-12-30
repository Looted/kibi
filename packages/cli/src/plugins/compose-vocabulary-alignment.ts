/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import {
  type ClaimComparisonJudgment,
  type CompareClaimsInput,
  NEW_SUBJECT_CHOICE,
  type PluginProviderStamp,
  type RankSubjectsInput,
  type SubjectRankingDecision,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
  type VocabularyAlignmentV1,
  validateCompareClaimsResult,
  validateRankSubjectsResult,
} from "@getkibi/plugin-sdk";

import {
  type SemanticClassifierDiagnostic,
  diagnosticFromError,
  withFallback,
} from "./compose-semantic-classifier.js";
import {
  allowsExternalVocabularyAlignment,
  filterResolutionForOperation,
} from "./external-allowlist.js";
import {
  type ProviderCalls,
  type ProviderNotConsulted,
  notConsultedProviders,
} from "./provider-consultation.js";
import type {
  CapabilityModeResolution,
  CapabilityProviderBinding,
} from "./registry.js";
import type { ShadowAnswer, ShadowLog } from "./shadow-log.js";

export type VocabularyAlignmentDiagnostic = SemanticClassifierDiagnostic;

export type ComposedVocabularyResult<T> = Readonly<{
  results: readonly T[];
  stamps: readonly PluginProviderStamp[];
  shadowComparisons: readonly {
    readonly stamp: PluginProviderStamp;
    readonly results: readonly T[];
  }[];
  fallbackUsed: boolean;
  diagnostics: readonly VocabularyAlignmentDiagnostic[];
  /** Activated external providers that gave this composition no answer. */
  notConsulted: readonly ProviderNotConsulted[];
}>;

type Attempt<T> =
  | { readonly ok: true; readonly results: readonly T[] }
  | { readonly ok: false; readonly diagnostic: VocabularyAlignmentDiagnostic };

/**
 * One composition strategy per operation: how to call a provider on a subset,
 * which items the builtin left unresolved (augment targets), and how to key
 * results.
 */
type Strategy<I, T> = Readonly<{
  keyOf: (result: T) => string;
  itemKeys: (input: I) => readonly string[];
  subset: (input: I, keys: ReadonlySet<string>) => I;
  run: (provider: VocabularyAlignmentV1, input: I) => Promise<readonly T[]>;
  /** Builtin result an augment provider may improve. */
  unresolved: (result: T) => boolean;
  /** Whether an augment result improves on an unresolved builtin result. */
  improves: (result: T) => boolean;
  /** The items as providers see them, and the part of a result they answer. */
  items: (input: I) => readonly (readonly [string, unknown])[];
  answerOf: (result: T) => unknown;
  confidenceOf: (result: T) => number;
}>;

function shadowAnswers<I, T>(
  strategy: Strategy<I, T>,
  input: I,
  builtin: Attempt<T>,
  shadowed: readonly T[],
): ShadowAnswer[] {
  const builtinByKey = new Map(
    builtin.ok
      ? builtin.results.map((r) => [strategy.keyOf(r), strategy.answerOf(r)])
      : [],
  );
  const shadowByKey = new Map(shadowed.map((r) => [strategy.keyOf(r), r]));
  return strategy.items(input).flatMap(([itemId, item]) => {
    const result = shadowByKey.get(itemId);
    if (result === undefined) return [];
    return [
      {
        itemId,
        input: item,
        builtin: builtinByKey.get(itemId) ?? null,
        shadow: strategy.answerOf(result),
        confidence: strategy.confidenceOf(result),
      },
    ];
  });
}

async function attempt<I, T>(
  binding: CapabilityProviderBinding<VocabularyAlignmentV1>,
  strategy: Strategy<I, T>,
  input: I,
  calls: ProviderCalls,
): Promise<Attempt<T>> {
  try {
    const results = await strategy.run(binding.capability, input);
    calls.set(binding, null);
    return { ok: true, results };
  } catch (error) {
    const diagnostic = diagnosticFromError(binding, error);
    calls.set(binding, diagnostic);
    return { ok: false, diagnostic };
  }
}

function mergeByKey<I, T>(
  strategy: Strategy<I, T>,
  input: I,
  primary: readonly T[],
  fallback: readonly T[] | undefined,
): T[] {
  const primaryByKey = new Map(primary.map((r) => [strategy.keyOf(r), r]));
  const fallbackByKey = new Map(fallback?.map((r) => [strategy.keyOf(r), r]));
  return strategy.itemKeys(input).flatMap((key) => {
    const result = primaryByKey.get(key) ?? fallbackByKey.get(key);
    return result === undefined ? [] : [result];
  });
}

/**
 * replace / augment / shadow with the same semantics as the semantic
 * classifier: a replace provider owns the result and falls back to builtin
 * (stamped fallbackUsed) on any failure; augment providers only refine items
 * the builtin left unresolved; shadow providers are recorded for comparison
 * and never change the result. External providers run only for allowlisted
 * operations.
 */
async function compose<I, T>(
  rawResolution: CapabilityModeResolution<VocabularyAlignmentV1>,
  strategy: Strategy<I, T>,
  input: I,
  operationName: string,
  shadowLog: ShadowLog | undefined,
): Promise<ComposedVocabularyResult<T>> {
  const allowExternal = allowsExternalVocabularyAlignment(operationName);
  const resolution = filterResolutionForOperation(rawResolution, operationName);
  const stamps: PluginProviderStamp[] = [];
  const diagnostics: VocabularyAlignmentDiagnostic[] = [];
  const shadowComparisons: Array<{
    readonly stamp: PluginProviderStamp;
    readonly results: readonly T[];
  }> = [];
  let fallbackUsed = false;
  let results: T[] = [];
  const calls: ProviderCalls = new Map();

  const builtin = await attempt(resolution.builtin, strategy, input, calls);

  if (allowExternal && resolution.replace) {
    const replaced = await attempt(resolution.replace, strategy, input, calls);
    if (replaced.ok) {
      results = mergeByKey(
        strategy,
        input,
        replaced.results,
        builtin.ok ? builtin.results : undefined,
      );
      stamps.push(resolution.replace.stamp);
    } else {
      diagnostics.push(replaced.diagnostic);
      fallbackUsed = true;
      if (builtin.ok) {
        results = [...builtin.results];
        stamps.push(withFallback(resolution.builtin.stamp, true));
      } else {
        diagnostics.push(builtin.diagnostic);
      }
    }
  } else {
    if (builtin.ok) {
      results = [...builtin.results];
      stamps.push(resolution.builtin.stamp);
    } else {
      diagnostics.push(builtin.diagnostic);
    }
    if (allowExternal) {
      for (const augment of resolution.augment) {
        const unresolved = new Set(
          results.filter(strategy.unresolved).map(strategy.keyOf),
        );
        if (unresolved.size === 0) break;
        const augmented = await attempt(
          augment,
          strategy,
          strategy.subset(input, unresolved),
          calls,
        );
        if (!augmented.ok) {
          diagnostics.push(augmented.diagnostic);
          continue;
        }
        stamps.push(augment.stamp);
        // Validation already refused keys outside the unresolved subset.
        const improvements = augmented.results.filter(strategy.improves);
        results = mergeByKey(strategy, input, improvements, results);
      }
    }
  }

  if (allowExternal) {
    for (const shadow of resolution.shadow) {
      const shadowed = await attempt(shadow, strategy, input, calls);
      if (!shadowed.ok) {
        diagnostics.push(shadowed.diagnostic);
        continue;
      }
      stamps.push(shadow.stamp);
      shadowComparisons.push({
        stamp: shadow.stamp,
        results: shadowed.results,
      });
      shadowLog?.(
        shadow.stamp,
        shadowAnswers(strategy, input, builtin, shadowed.results),
      );
    }
  }

  return {
    results,
    stamps,
    shadowComparisons,
    fallbackUsed,
    diagnostics,
    notConsulted: notConsultedProviders(rawResolution, {
      calls,
      capability: VOCABULARY_ALIGNMENT_CAPABILITY_ID,
      operationName,
      allowed: allowExternal,
    }),
  };
}

const RANK_SUBJECTS: Strategy<RankSubjectsInput, SubjectRankingDecision> = {
  keyOf: (decision) => decision.claimKey,
  itemKeys: (input) => input.clauses.map((clause) => clause.claimKey),
  subset: (input, keys) => ({
    clauses: input.clauses.filter((clause) => keys.has(clause.claimKey)),
  }),
  run: async (provider, input) =>
    validateRankSubjectsResult(
      await provider.rankSubjects(input),
      input.clauses,
    ).decisions,
  unresolved: (decision) => decision.choice === NEW_SUBJECT_CHOICE,
  improves: (decision) => decision.choice !== NEW_SUBJECT_CHOICE,
  items: (input) =>
    input.clauses.map((clause) => [clause.claimKey, clause] as const),
  answerOf: (decision) => decision.choice,
  confidenceOf: (decision) => decision.confidence,
};

const COMPARE_CLAIMS: Strategy<CompareClaimsInput, ClaimComparisonJudgment> = {
  keyOf: (judgment) => judgment.pairKey,
  itemKeys: (input) => input.pairs.map((pair) => pair.pairKey),
  subset: (input, keys) => ({
    pairs: input.pairs.filter((pair) => keys.has(pair.pairKey)),
  }),
  run: async (provider, input) =>
    validateCompareClaimsResult(
      await provider.compareClaims(input),
      input.pairs.map((pair) => pair.pairKey),
    ).judgments,
  unresolved: (judgment) => !judgment.sameObligation,
  improves: (judgment) => judgment.sameObligation,
  items: (input) => input.pairs.map((pair) => [pair.pairKey, pair] as const),
  answerOf: (judgment) => judgment.sameObligation,
  confidenceOf: (judgment) => judgment.confidence,
};

/** Choose an existing subject (or new_subject) for each clause. */
export function composeSubjectRanking(
  resolution: CapabilityModeResolution<VocabularyAlignmentV1>,
  input: RankSubjectsInput,
  options: Readonly<{ operationName: string; shadowLog?: ShadowLog }>,
): Promise<ComposedVocabularyResult<SubjectRankingDecision>> {
  return compose(
    resolution,
    RANK_SUBJECTS,
    input,
    options.operationName,
    options.shadowLog,
  );
}

/** Judge claim pairs; true judgments are review candidates, never verdicts. */
export function composeClaimComparison(
  resolution: CapabilityModeResolution<VocabularyAlignmentV1>,
  input: CompareClaimsInput,
  options: Readonly<{ operationName: string; shadowLog?: ShadowLog }>,
): Promise<ComposedVocabularyResult<ClaimComparisonJudgment>> {
  return compose(
    resolution,
    COMPARE_CLAIMS,
    input,
    options.operationName,
    options.shadowLog,
  );
}
