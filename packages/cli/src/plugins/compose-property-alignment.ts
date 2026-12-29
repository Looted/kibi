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
  NEW_PROPERTY_CHOICE,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PluginProviderStamp,
  type PropertyAlignmentV1,
  type PropertyRankingDecision,
  type RankPropertiesInput,
  validateRankPropertiesResult,
} from "@getkibi/plugin-sdk";

import {
  type SemanticClassifierDiagnostic,
  diagnosticFromError,
  withFallback,
} from "./compose-semantic-classifier.js";
import {
  allowsExternalPropertyAlignment,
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
import type { ShadowLog } from "./shadow-log.js";

type PropertyAlignmentDiagnostic = SemanticClassifierDiagnostic;

type ComposedPropertyAlignmentResult = Readonly<{
  results: readonly PropertyRankingDecision[];
  stamps: readonly PluginProviderStamp[];
  shadowComparisons: readonly {
    readonly stamp: PluginProviderStamp;
    readonly results: readonly PropertyRankingDecision[];
  }[];
  fallbackUsed: boolean;
  diagnostics: readonly PropertyAlignmentDiagnostic[];
  notConsulted: readonly ProviderNotConsulted[];
}>;

type Attempt =
  | { readonly ok: true; readonly results: readonly PropertyRankingDecision[] }
  | { readonly ok: false; readonly diagnostic: PropertyAlignmentDiagnostic };

async function attemptRankProperties(
  binding: CapabilityProviderBinding<PropertyAlignmentV1>,
  input: RankPropertiesInput,
  calls: ProviderCalls,
): Promise<Attempt> {
  try {
    const raw = await binding.capability.rankProperties(input);
    const validated = validateRankPropertiesResult(raw, input.clauses);
    calls.set(binding, null);
    return { ok: true, results: validated.decisions };
  } catch (error) {
    const diagnostic = diagnosticFromError(binding, error);
    calls.set(binding, diagnostic);
    return { ok: false, diagnostic };
  }
}

function mergePropertyDecisions(
  input: RankPropertiesInput,
  primary: readonly PropertyRankingDecision[],
  fallback: readonly PropertyRankingDecision[] | undefined,
): PropertyRankingDecision[] {
  const primaryByKey = new Map(primary.map((d) => [d.claimKey, d]));
  const fallbackByKey = new Map(fallback?.map((d) => [d.claimKey, d]));
  return input.clauses.flatMap((clause) => {
    const decision =
      primaryByKey.get(clause.claimKey) ?? fallbackByKey.get(clause.claimKey);
    return decision === undefined ? [] : [decision];
  });
}

/**
 * Compose kibi.property-alignment.v1 providers with replace / augment / shadow
 * semantics and host-side containment + physical-dimension validation.
 */
export async function composePropertyRanking(
  rawResolution: CapabilityModeResolution<PropertyAlignmentV1>,
  input: RankPropertiesInput,
  options: Readonly<{ operationName: string; shadowLog?: ShadowLog }>,
): Promise<ComposedPropertyAlignmentResult> {
  const allowExternal = allowsExternalPropertyAlignment(options.operationName);
  const resolution = filterResolutionForOperation(
    rawResolution,
    options.operationName,
  );
  const stamps: PluginProviderStamp[] = [];
  const diagnostics: PropertyAlignmentDiagnostic[] = [];
  const shadowComparisons: Array<{
    readonly stamp: PluginProviderStamp;
    readonly results: readonly PropertyRankingDecision[];
  }> = [];
  let fallbackUsed = false;
  let results: PropertyRankingDecision[] = [];

  const calls: ProviderCalls = new Map();

  const builtin = await attemptRankProperties(resolution.builtin, input, calls);

  if (allowExternal && resolution.replace) {
    const replaced = await attemptRankProperties(
      resolution.replace,
      input,
      calls,
    );
    if (replaced.ok) {
      results = mergePropertyDecisions(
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
          results
            .filter((decision) => decision.choice === NEW_PROPERTY_CHOICE)
            .map((decision) => decision.claimKey),
        );
        if (unresolved.size === 0) break;
        const subsetInput: RankPropertiesInput = {
          clauses: input.clauses.filter((clause) =>
            unresolved.has(clause.claimKey),
          ),
        };
        const augmented = await attemptRankProperties(
          augment,
          subsetInput,
          calls,
        );
        if (!augmented.ok) {
          diagnostics.push(augmented.diagnostic);
          continue;
        }
        stamps.push(augment.stamp);
        const improvements = augmented.results.filter(
          (decision) => decision.choice !== NEW_PROPERTY_CHOICE,
        );
        results = mergePropertyDecisions(input, improvements, results);
      }
    }
  }

  if (allowExternal) {
    for (const shadow of resolution.shadow) {
      const shadowed = await attemptRankProperties(shadow, input, calls);
      if (!shadowed.ok) {
        diagnostics.push(shadowed.diagnostic);
        continue;
      }
      stamps.push(shadow.stamp);
      shadowComparisons.push({
        stamp: shadow.stamp,
        results: shadowed.results,
      });
      options.shadowLog?.(
        shadow.stamp,
        shadowed.results.map((decision) => ({
          itemId: decision.claimKey,
          input: input.clauses.find((c) => c.claimKey === decision.claimKey),
          builtin:
            (builtin.ok &&
              builtin.results.find((d) => d.claimKey === decision.claimKey)
                ?.choice) ||
            null,
          shadow: decision.choice,
          confidence: decision.confidence,
        })),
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
      capability: PROPERTY_ALIGNMENT_CAPABILITY_ID,
      operationName: options.operationName,
      allowed: allowExternal,
    }),
  };
}
