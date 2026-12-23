import {
  HARVESTED_DOC_SPAN_KINDS,
  HARVESTED_SYMBOL_ROLES,
  type HarvestOnboardingInput,
  type HarvestOnboardingResult,
  type HarvestedDocSpanKind,
  type HarvestedSymbolRole,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingDocDecision,
  type OnboardingHarvesterV1,
  type OnboardingSymbolDecision,
  type OnboardingTestDecision,
} from "./capabilities/onboarding-harvester.js";
import { PluginValidationError } from "./validation-error.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string, code: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PluginValidationError(
      code,
      `${field} must be a non-empty string`,
    );
  }
  return value.trim();
}

function requireUnitInterval(value: unknown, field: string): number {
  if (typeof value !== "number" || !(value >= 0 && value <= 1)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} must be a number in [0, 1]`,
    );
  }
  return value;
}

export function validateOnboardingHarvester(
  value: unknown,
): OnboardingHarvesterV1 {
  if (!isRecord(value) || typeof value.harvest !== "function") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "onboardingHarvester must expose harvest()",
    );
  }
  let model: string | undefined;
  if (value.model !== undefined) {
    if (typeof value.model !== "string" || value.model.trim() === "") {
      throw new PluginValidationError(
        "INVALID_CAPABILITY",
        "onboardingHarvester.model must be a non-empty string when provided",
      );
    }
    model = value.model.trim();
  }
  const harvest = value.harvest as OnboardingHarvesterV1["harvest"];
  return {
    id: requireString(value.id, "onboardingHarvester.id", "INVALID_CAPABILITY"),
    harvest: (input) => harvest.call(value, input),
    ...(model !== undefined ? { model } : {}),
  };
}

export function validateHarvestOnboardingResult(
  value: unknown,
  input: HarvestOnboardingInput,
): HarvestOnboardingResult {
  if (
    !isRecord(value) ||
    !Array.isArray(value.docDecisions) ||
    !Array.isArray(value.symbolDecisions) ||
    !Array.isArray(value.testDecisions)
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "harvest result must include docDecisions[], symbolDecisions[], and testDecisions[]",
    );
  }

  const allowedSpans = new Set(input.docSpans?.map((s) => s.spanKey));
  const allowedSymbols = new Set(input.symbols?.map((s) => s.symbolKey));
  const allowedTests = new Set(input.testBlocks?.map((t) => t.testKey));
  const allowedReqs = new Set(
    input.requirementTargets?.map((r) => r.requirementKey),
  );

  const seenSpans = new Set<string>();
  const docDecisions: OnboardingDocDecision[] = value.docDecisions.map(
    (raw, index) => {
      if (!isRecord(raw)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `docDecisions[${index}] must be an object`,
        );
      }
      const spanKey = requireString(
        raw.spanKey,
        `docDecisions[${index}].spanKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!allowedSpans.has(spanKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `foreign spanKey '${spanKey}' is not in the supplied docSpans`,
        );
      }
      if (seenSpans.has(spanKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `duplicate decision for spanKey '${spanKey}'`,
        );
      }
      seenSpans.add(spanKey);
      const kind = requireString(
        raw.kind,
        `docDecisions[${index}].kind`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!(HARVESTED_DOC_SPAN_KINDS as readonly string[]).includes(kind)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `docDecisions[${index}].kind '${kind}' is not a valid HarvestedDocSpanKind`,
        );
      }
      return {
        spanKey,
        kind: kind as HarvestedDocSpanKind,
        confidence: requireUnitInterval(
          raw.confidence,
          `docDecisions[${index}].confidence`,
        ),
      };
    },
  );

  const seenSymbols = new Set<string>();
  const symbolDecisions: OnboardingSymbolDecision[] = value.symbolDecisions.map(
    (raw, index) => {
      if (!isRecord(raw)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbolDecisions[${index}] must be an object`,
        );
      }
      const symbolKey = requireString(
        raw.symbolKey,
        `symbolDecisions[${index}].symbolKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!allowedSymbols.has(symbolKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `foreign symbolKey '${symbolKey}' is not in the supplied symbols`,
        );
      }
      if (seenSymbols.has(symbolKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `duplicate decision for symbolKey '${symbolKey}'`,
        );
      }
      seenSymbols.add(symbolKey);
      const role = requireString(
        raw.role,
        `symbolDecisions[${index}].role`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!(HARVESTED_SYMBOL_ROLES as readonly string[]).includes(role)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbolDecisions[${index}].role '${role}' is not a valid HarvestedSymbolRole`,
        );
      }
      const matchedRequirementKey = requireString(
        raw.matchedRequirementKey,
        `symbolDecisions[${index}].matchedRequirementKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (
        matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE &&
        !allowedReqs.has(matchedRequirementKey)
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbolDecisions[${index}].matchedRequirementKey '${matchedRequirementKey}' is neither a supplied requirementKey nor ${ONBOARDING_NO_MATCH_CHOICE}`,
        );
      }
      return {
        symbolKey,
        role: role as HarvestedSymbolRole,
        matchedRequirementKey,
        confidence: requireUnitInterval(
          raw.confidence,
          `symbolDecisions[${index}].confidence`,
        ),
      };
    },
  );

  const seenTests = new Set<string>();
  const testDecisions: OnboardingTestDecision[] = value.testDecisions.map(
    (raw, index) => {
      if (!isRecord(raw)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `testDecisions[${index}] must be an object`,
        );
      }
      const testKey = requireString(
        raw.testKey,
        `testDecisions[${index}].testKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!allowedTests.has(testKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `foreign testKey '${testKey}' is not in the supplied testBlocks`,
        );
      }
      if (seenTests.has(testKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `duplicate decision for testKey '${testKey}'`,
        );
      }
      seenTests.add(testKey);
      const matchedRequirementKey = requireString(
        raw.matchedRequirementKey,
        `testDecisions[${index}].matchedRequirementKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (
        matchedRequirementKey !== ONBOARDING_NO_MATCH_CHOICE &&
        !allowedReqs.has(matchedRequirementKey)
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `testDecisions[${index}].matchedRequirementKey '${matchedRequirementKey}' is neither a supplied requirementKey nor ${ONBOARDING_NO_MATCH_CHOICE}`,
        );
      }
      return {
        testKey,
        matchedRequirementKey,
        confidence: requireUnitInterval(
          raw.confidence,
          `testDecisions[${index}].confidence`,
        ),
      };
    },
  );

  return { docDecisions, symbolDecisions, testDecisions };
}
