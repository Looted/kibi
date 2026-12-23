import { describe, expect, test } from "bun:test";
import { KIBI_PLUGIN_API_VERSION } from "../src/protocol.js";
import { validateKibiPlugin } from "../src/validate.js";

class ClassSemanticClassifier {
  readonly id = "class-classifier";
  private readonly key = "CLAIM-1";
  async classify() {
    return {
      decisions: [
        {
          claimKey: this.key,
          lane: "property_value" as const,
          confidence: 0.9,
        },
      ],
    };
  }
}

class ClassOntologyPack {
  readonly id = "class-ontology";
  private readonly ns = "custom";
  schemas() {
    return [
      {
        predicateName: `${this.ns}_pred`,
        arity: 1,
        argumentNames: ["x"],
        argumentTypes: ["string"],
      },
    ];
  }
  match() {
    return [{ predicateName: `${this.ns}_pred`, score: 1 }];
  }
}

class ClassSymbolExtractor {
  readonly id = "class-sym-v1";
  private readonly ext = ".ts";
  supports(input: { filePath: string }) {
    return input.filePath.endsWith(this.ext);
  }
  analyze() {
    return { symbols: [] };
  }
}

class ClassSymbolExtractorV2 {
  readonly id = "class-sym-v2";
  private readonly ext = ".ts";
  supports(input: { filePath: string }) {
    return input.filePath.endsWith(this.ext);
  }
  analyze() {
    return {
      contractVersion: "kibi.symbol-extractor.v2" as const,
      status: "ok" as const,
      language: "typescript",
      sourceFile: `a${this.ext}`,
      symbols: [],
      diagnostics: [],
      uncoveredRanges: [],
    };
  }
}

class ClassVocabularyAlignment {
  readonly id = "class-vocab";
  private readonly choice = "SUBJ-1";
  async rankSubjects() {
    return {
      decisions: [
        {
          claimKey: "CLAIM-1",
          choice: this.choice,
          confidence: 1,
        },
      ],
    };
  }
  async compareClaims() {
    return {
      judgments: [
        {
          pairKey: this.choice,
          relation: "unrelated" as const,
          confidence: 1,
        },
      ],
    };
  }
}

class ClassPropertyAlignment {
  readonly id = "class-property";
  private readonly choice = "PROP-1";
  async rankProperties() {
    return {
      decisions: [{ claimKey: "CLAIM-1", choice: this.choice, confidence: 1 }],
    };
  }
}

class ClassSearchHints {
  readonly id = "class-hints";
  readonly model = "test-model";
  private readonly topId = "REQ-1";
  async hint() {
    return { hints: [{ id: this.topId, score: 0.8 }] };
  }
}

class ClassOnboardingHarvester {
  readonly id = "class-harvester";
  private readonly spanKey = "SPAN-1";
  async harvest() {
    return {
      docDecisions: [
        { spanKey: this.spanKey, kind: "requirement" as const, confidence: 1 },
      ],
      symbolDecisions: [],
      testDecisions: [],
    };
  }
}

describe("validateKibiPlugin class-instance capability this-binding", () => {
  test("preserves `this` across every method-bearing capability class instance", async () => {
    const plugin = validateKibiPlugin({
      apiVersion: KIBI_PLUGIN_API_VERSION,
      id: "class-based-plugin",
      version: "1.0.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: {
        semanticClassifier: new ClassSemanticClassifier(),
        ontologyPack: new ClassOntologyPack(),
        symbolExtractor: new ClassSymbolExtractor(),
        symbolExtractorV2: new ClassSymbolExtractorV2(),
        vocabularyAlignment: new ClassVocabularyAlignment(),
        propertyAlignment: new ClassPropertyAlignment(),
        searchHints: new ClassSearchHints(),
        onboardingHarvester: new ClassOnboardingHarvester(),
      },
    });

    // The plugin declares every one of these, so each is present.
    const capabilities = plugin.capabilities as Required<
      typeof plugin.capabilities
    >;

    const classified = await capabilities.semanticClassifier.classify({
      clauses: ["x"],
    } as never);
    expect(classified.decisions[0]?.claimKey).toBe("CLAIM-1");

    expect(capabilities.ontologyPack.schemas()[0]?.predicateName).toBe(
      "custom_pred",
    );
    expect(capabilities.ontologyPack.match({} as never)[0]?.predicateName).toBe(
      "custom_pred",
    );

    expect(
      capabilities.symbolExtractor.supports({
        filePath: "foo.ts",
      } as never),
    ).toBe(true);
    expect(
      capabilities.symbolExtractorV2.supports({
        filePath: "foo.ts",
      } as never),
    ).toBe(true);
    expect(
      (await capabilities.symbolExtractorV2.analyze({} as never)).sourceFile,
    ).toBe("a.ts");

    const ranked = await capabilities.vocabularyAlignment.rankSubjects(
      {} as never,
    );
    expect(ranked.decisions[0]?.choice).toBe("SUBJ-1");
    const compared = await capabilities.vocabularyAlignment.compareClaims(
      {} as never,
    );
    expect(compared.judgments[0]?.pairKey).toBe("SUBJ-1");

    const properties = await capabilities.propertyAlignment.rankProperties(
      {} as never,
    );
    expect(properties.decisions[0]?.choice).toBe("PROP-1");

    const hints = await capabilities.searchHints.hint({} as never);
    expect(hints.hints[0]?.id).toBe("REQ-1");

    const harvested = await capabilities.onboardingHarvester.harvest(
      {} as never,
    );
    expect(harvested.docDecisions[0]?.spanKey).toBe("SPAN-1");
  });
});
