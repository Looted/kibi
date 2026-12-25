import {
  type HarvestOnboardingInput,
  type HarvestOnboardingResult,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingHarvesterV1,
  type PluginProviderStamp,
  validateHarvestOnboardingResult,
} from "@getkibi/plugin-sdk";

import {
  type SemanticClassifierDiagnostic,
  diagnosticFromError,
  withFallback,
} from "./compose-semantic-classifier.js";
import {
  allowsExternalOnboardingHarvester,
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

export type OnboardingHarvesterDiagnostic = SemanticClassifierDiagnostic;

export type ComposedOnboardingHarvestResult = Readonly<{
  result: HarvestOnboardingResult;
  stamps: readonly PluginProviderStamp[];
  shadowComparisons: readonly {
    readonly stamp: PluginProviderStamp;
    readonly result: HarvestOnboardingResult;
  }[];
  fallbackUsed: boolean;
  diagnostics: readonly OnboardingHarvesterDiagnostic[];
  notConsulted: readonly ProviderNotConsulted[];
}>;

type Attempt =
  | { readonly ok: true; readonly result: HarvestOnboardingResult }
  | { readonly ok: false; readonly diagnostic: OnboardingHarvesterDiagnostic };

const EMPTY_RESULT: HarvestOnboardingResult = {
  docDecisions: [],
  symbolDecisions: [],
  testDecisions: [],
};

async function attemptHarvest(
  binding: CapabilityProviderBinding<OnboardingHarvesterV1>,
  input: HarvestOnboardingInput,
  calls: ProviderCalls,
): Promise<Attempt> {
  try {
    const raw = await binding.capability.harvest(input);
    const validated = validateHarvestOnboardingResult(raw, input);
    calls.set(binding, null);
    return { ok: true, result: validated };
  } catch (error) {
    const diagnostic = diagnosticFromError(binding, error);
    calls.set(binding, diagnostic);
    return { ok: false, diagnostic };
  }
}

function mergeHarvestResults(
  input: HarvestOnboardingInput,
  primary: HarvestOnboardingResult,
  fallback: HarvestOnboardingResult,
): HarvestOnboardingResult {
  const docPrimary = new Map(primary.docDecisions.map((d) => [d.spanKey, d]));
  const docFallback = new Map(fallback.docDecisions.map((d) => [d.spanKey, d]));
  const docDecisions = (input.docSpans ?? []).flatMap((s) => {
    const d = docPrimary.get(s.spanKey) ?? docFallback.get(s.spanKey);
    return d ? [d] : [];
  });

  const symPrimary = new Map(
    primary.symbolDecisions.map((d) => [d.symbolKey, d]),
  );
  const symFallback = new Map(
    fallback.symbolDecisions.map((d) => [d.symbolKey, d]),
  );
  const symbolDecisions = (input.symbols ?? []).flatMap((s) => {
    const d = symPrimary.get(s.symbolKey) ?? symFallback.get(s.symbolKey);
    return d ? [d] : [];
  });

  const testPrimary = new Map(primary.testDecisions.map((d) => [d.testKey, d]));
  const testFallback = new Map(
    fallback.testDecisions.map((d) => [d.testKey, d]),
  );
  const testDecisions = (input.testBlocks ?? []).flatMap((t) => {
    const d = testPrimary.get(t.testKey) ?? testFallback.get(t.testKey);
    return d ? [d] : [];
  });

  return { docDecisions, symbolDecisions, testDecisions };
}

/**
 * Compose kibi.onboarding-harvester.v1 providers with replace / augment / shadow
 * semantics, closed-set validation, and offline-only filtering on bootstrap.
 */
export async function composeOnboardingHarvest(
  rawResolution: CapabilityModeResolution<OnboardingHarvesterV1>,
  input: HarvestOnboardingInput,
  options: Readonly<{ operationName: string }>,
): Promise<ComposedOnboardingHarvestResult> {
  const allowExternal = allowsExternalOnboardingHarvester(
    options.operationName,
  );
  const resolution = filterResolutionForOperation(
    rawResolution,
    options.operationName,
  );
  const stamps: PluginProviderStamp[] = [];
  const diagnostics: OnboardingHarvesterDiagnostic[] = [];
  const shadowComparisons: Array<{
    readonly stamp: PluginProviderStamp;
    readonly result: HarvestOnboardingResult;
  }> = [];
  let fallbackUsed = false;
  let current: HarvestOnboardingResult = EMPTY_RESULT;

  const calls: ProviderCalls = new Map();

  const builtin = await attemptHarvest(resolution.builtin, input, calls);

  if (allowExternal && resolution.replace) {
    const replaced = await attemptHarvest(resolution.replace, input, calls);
    if (replaced.ok) {
      current = mergeHarvestResults(
        input,
        replaced.result,
        builtin.ok ? builtin.result : EMPTY_RESULT,
      );
      stamps.push(resolution.replace.stamp);
    } else {
      diagnostics.push(replaced.diagnostic);
      fallbackUsed = true;
      if (builtin.ok) {
        current = builtin.result;
        stamps.push(withFallback(resolution.builtin.stamp, true));
      } else {
        diagnostics.push(builtin.diagnostic);
      }
    }
  } else {
    if (builtin.ok) {
      current = builtin.result;
      stamps.push(resolution.builtin.stamp);
    } else {
      diagnostics.push(builtin.diagnostic);
    }
    if (allowExternal) {
      for (const augment of resolution.augment) {
        const unresolvedDocs = new Set(
          current.docDecisions
            .filter((d) => d.kind === "ignore")
            .map((d) => d.spanKey),
        );
        const unresolvedSyms = new Set(
          current.symbolDecisions
            .filter(
              (d) =>
                d.matchedRequirementKey === ONBOARDING_NO_MATCH_CHOICE &&
                !(d.role === "config_invariant" && d.confidence >= 0.7),
            )
            .map((d) => d.symbolKey),
        );
        const unresolvedTests = new Set(
          current.testDecisions
            .filter(
              (d) => d.matchedRequirementKey === ONBOARDING_NO_MATCH_CHOICE,
            )
            .map((d) => d.testKey),
        );
        if (
          unresolvedDocs.size === 0 &&
          unresolvedSyms.size === 0 &&
          unresolvedTests.size === 0
        ) {
          break;
        }
        const subsetInput: HarvestOnboardingInput = {
          docSpans: (input.docSpans ?? []).filter((s) =>
            unresolvedDocs.has(s.spanKey),
          ),
          symbols: (input.symbols ?? []).filter((s) =>
            unresolvedSyms.has(s.symbolKey),
          ),
          testBlocks: (input.testBlocks ?? []).filter((t) =>
            unresolvedTests.has(t.testKey),
          ),
          ...(input.requirementTargets !== undefined
            ? { requirementTargets: input.requirementTargets }
            : {}),
        };
        const augmented = await attemptHarvest(augment, subsetInput, calls);
        if (!augmented.ok) {
          diagnostics.push(augmented.diagnostic);
          continue;
        }
        stamps.push(augment.stamp);
        const prevSym = new Map(
          current.symbolDecisions.map((d) => [d.symbolKey, d]),
        );
        const improvements: HarvestOnboardingResult = {
          docDecisions: augmented.result.docDecisions.filter(
            (d) => d.kind !== "ignore",
          ),
          symbolDecisions: augmented.result.symbolDecisions.filter((d) => {
            const prev = prevSym.get(d.symbolKey);
            return (
              d.matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE ||
              d.role === "config_invariant" ||
              (prev?.role === "config_invariant" &&
                d.confidence > prev.confidence)
            );
          }),
          testDecisions: augmented.result.testDecisions.filter(
            (d) => d.matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE,
          ),
        };
        current = mergeHarvestResults(input, improvements, current);
      }
    }
  }

  if (allowExternal) {
    for (const shadow of resolution.shadow) {
      const shadowed = await attemptHarvest(shadow, input, calls);
      if (!shadowed.ok) {
        diagnostics.push(shadowed.diagnostic);
        continue;
      }
      stamps.push(shadow.stamp);
      shadowComparisons.push({
        stamp: shadow.stamp,
        result: shadowed.result,
      });
    }
  }

  return {
    result: current,
    stamps,
    shadowComparisons,
    fallbackUsed,
    diagnostics,
    notConsulted: notConsultedProviders(rawResolution, {
      calls,
      capability: ONBOARDING_HARVESTER_CAPABILITY_ID,
      operationName: options.operationName,
      allowed: allowExternal,
    }),
  };
}
