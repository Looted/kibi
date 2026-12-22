import { describe, expect, test } from "bun:test";
import {
  EXTERNAL_OFFLINE_ONLY_OPERATIONS,
  EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS,
  EXTERNAL_PROPERTY_ALIGNMENT_OPERATIONS,
  EXTERNAL_SEARCH_HINTS_OPERATIONS,
  EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS,
  EXTERNAL_VOCABULARY_ALIGNMENT_OPERATIONS,
  allowsExternalOnboardingHarvester,
  allowsExternalPropertyAlignment,
  allowsExternalSearchHints,
  allowsExternalSemanticClassifier,
  allowsExternalVocabularyAlignment,
  filterResolutionForOperation,
  requiresOfflineExternalProvider,
} from "../../src/plugins/external-allowlist.js";

describe("external capability allowlists", () => {
  test("list exactly the operation boundaries that may import plugins", () => {
    expect([...EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS]).toStrictEqual([
      "kb_semantic_advisor",
      "kb_compile_intent",
      "kb_plan_bootstrap",
    ]);
    expect([...EXTERNAL_VOCABULARY_ALIGNMENT_OPERATIONS]).toStrictEqual([
      "kb_model_requirement",
      "kb_plan_bootstrap",
    ]);
    expect([...EXTERNAL_PROPERTY_ALIGNMENT_OPERATIONS]).toStrictEqual([
      "kb_model_requirement",
      "kb_plan_bootstrap",
    ]);
    expect([...EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS]).toStrictEqual([
      "kb_plan_bootstrap",
    ]);
    expect([...EXTERNAL_OFFLINE_ONLY_OPERATIONS]).toStrictEqual([
      "kb_plan_bootstrap",
    ]);
    expect([...EXTERNAL_SEARCH_HINTS_OPERATIONS]).toStrictEqual(["kb_search"]);
  });

  test("semantic classifier allows advisor, compile-intent, and offline bootstrap planning", () => {
    expect(allowsExternalSemanticClassifier("kb_semantic_advisor")).toBe(true);
    expect(allowsExternalSemanticClassifier("kb_compile_intent")).toBe(true);
    expect(allowsExternalSemanticClassifier("kb_plan_bootstrap")).toBe(true);
    expect(allowsExternalSemanticClassifier("kb_check")).toBe(false);
    expect(allowsExternalSemanticClassifier("")).toBe(false);
  });

  test("vocabulary alignment allows requirement modeling and offline bootstrap planning", () => {
    expect(allowsExternalVocabularyAlignment("kb_model_requirement")).toBe(
      true,
    );
    expect(allowsExternalVocabularyAlignment("kb_plan_bootstrap")).toBe(true);
    expect(allowsExternalVocabularyAlignment("kb_check")).toBe(false);
    expect(allowsExternalVocabularyAlignment("kb_search")).toBe(false);
  });

  test("property alignment allows requirement modeling and offline bootstrap planning", () => {
    expect(allowsExternalPropertyAlignment("kb_model_requirement")).toBe(true);
    expect(allowsExternalPropertyAlignment("kb_plan_bootstrap")).toBe(true);
    expect(allowsExternalPropertyAlignment("kb_check")).toBe(false);
    expect(allowsExternalPropertyAlignment("kb_search")).toBe(false);
  });

  test("onboarding harvester allows only kb_plan_bootstrap", () => {
    expect(allowsExternalOnboardingHarvester("kb_plan_bootstrap")).toBe(true);
    expect(allowsExternalOnboardingHarvester("kb_model_requirement")).toBe(
      false,
    );
    expect(allowsExternalOnboardingHarvester("kb_check")).toBe(false);
  });

  test("offline-only filter strips networked replace, augment, and shadow bindings on kb_plan_bootstrap", () => {
    expect(requiresOfflineExternalProvider("kb_plan_bootstrap")).toBe(true);
    expect(requiresOfflineExternalProvider("kb_model_requirement")).toBe(false);
    expect(requiresOfflineExternalProvider("kb_semantic_advisor")).toBe(false);

    const builtin = { id: "builtin", permissions: { network: false } };
    const netProvider = { id: "jev", permissions: { network: true } };
    const localProvider = { id: "klsm", permissions: { network: false } };

    const withNetworkReplace = {
      builtin,
      replace: netProvider,
      augment: [netProvider, localProvider],
      shadow: [netProvider, localProvider],
    };

    // Unchanged on operations that permit networked external providers
    expect(
      filterResolutionForOperation(withNetworkReplace, "kb_model_requirement"),
    ).toBe(withNetworkReplace);

    // Strips network: true bindings on kb_plan_bootstrap
    expect(
      filterResolutionForOperation(withNetworkReplace, "kb_plan_bootstrap"),
    ).toStrictEqual({
      builtin,
      replace: null,
      augment: [localProvider],
      shadow: [localProvider],
    });

    // Preserves offline replace provider on kb_plan_bootstrap
    const withOfflineReplace = {
      builtin,
      replace: localProvider,
      augment: [],
      shadow: [],
    };
    expect(
      filterResolutionForOperation(withOfflineReplace, "kb_plan_bootstrap"),
    ).toStrictEqual({
      builtin,
      replace: localProvider,
      augment: [],
      shadow: [],
    });

    // Handles null replace on kb_plan_bootstrap
    const withNullReplace = {
      builtin,
      replace: null,
      augment: [netProvider],
      shadow: [netProvider],
    };
    expect(
      filterResolutionForOperation(withNullReplace, "kb_plan_bootstrap"),
    ).toStrictEqual({
      builtin,
      replace: null,
      augment: [],
      shadow: [],
    });
  });

  test("search hints allow only kb_search", () => {
    expect(allowsExternalSearchHints("kb_search")).toBe(true);
    expect(allowsExternalSearchHints("kb_check")).toBe(false);
    expect(allowsExternalSearchHints("kb_model_requirement")).toBe(false);
  });
});
