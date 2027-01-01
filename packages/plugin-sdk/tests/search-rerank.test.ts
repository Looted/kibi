import { describe, expect, test } from "bun:test";
import {
  KIBI_PLUGIN_API_VERSION,
  PluginValidationError,
  SEARCH_CONFIDENCE_BANDS,
  SEARCH_RERANK_CAPABILITY_ID,
  isCapabilityId,
  validateKibiPlugin,
  validateProjectKibiConfig,
  validateSearchRerank,
  validateSearchRerankResult,
} from "../src/index.js";

function expectCode(run: () => unknown, code: string): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(PluginValidationError);
    expect((error as PluginValidationError).code).toBe(code);
    return;
  }
  throw new Error("expected a PluginValidationError");
}

const reranker = {
  id: "test.rerank",
  model: "test-model",
  rerank: async () => ({ state: "unavailable", reason: "none" }),
  status: async () => ({ state: "ready" }),
};

function activate(mode: string) {
  return validateProjectKibiConfig({
    plugins: [
      {
        package: "kibi-plugin-search-rerank",
        capabilities: { [SEARCH_RERANK_CAPABILITY_ID]: { mode } },
      },
    ],
  });
}

describe("kibi.search-rerank.v1 protocol", () => {
  test("is a known capability id activated in replace mode only", () => {
    expect(isCapabilityId(SEARCH_RERANK_CAPABILITY_ID)).toBe(true);
    expect(activate("replace").plugins?.[0]?.capabilities).toEqual({
      [SEARCH_RERANK_CAPABILITY_ID]: { mode: "replace" },
    });
    for (const mode of ["augment", "shadow"])
      expectCode(() => activate(mode), "INVALID_MODE");
  });

  test("a plugin's reranker needs an id, a model, rerank() and status()", async () => {
    const plugin = validateKibiPlugin({
      apiVersion: KIBI_PLUGIN_API_VERSION,
      id: "rerank-only",
      version: "0.1.0",
      permissions: { network: true, metered: false, secrets: [] },
      capabilities: { searchRerank: reranker },
    });
    expect(plugin.capabilities.searchRerank?.model).toBe("test-model");
    expect((await validateSearchRerank(reranker).status()).state).toBe("ready");
    for (const broken of [
      null,
      { ...reranker, rerank: undefined },
      { ...reranker, status: undefined },
      { ...reranker, model: " " },
      { ...reranker, id: 1 },
    ])
      expectCode(() => validateSearchRerank(broken), "INVALID_CAPABILITY");
  });

  test("an order names every candidate exactly once", () => {
    const ids = ["a", "b"];
    expect(
      validateSearchRerankResult({ state: "kept", order: ids }, ids),
    ).toEqual({ state: "kept", order: ids });
    for (const confidence of SEARCH_CONFIDENCE_BANDS)
      expect(
        validateSearchRerankResult(
          { state: "reranked", order: ["b", "a"], confidence },
          ids,
        ),
      ).toEqual({ state: "reranked", order: ["b", "a"], confidence });
    expect(
      validateSearchRerankResult({ state: "unavailable", reason: "r" }, ids),
    ).toEqual({ state: "unavailable", reason: "r" });
    for (const broken of [
      null,
      { state: "unavailable" },
      { state: "other", order: ids },
      { state: "reranked" },
      { state: "reranked", order: ["a"] },
      { state: "reranked", order: ["a", "a"] },
      { state: "reranked", order: ["a", "c"] },
      { state: "kept", order: ids, confidence: "certain" },
    ])
      expectCode(
        () => validateSearchRerankResult(broken, ids),
        "INVALID_CAPABILITY_RESULT",
      );
  });
});

describe("kibi.search-rerank.v1 refusals", () => {
  const messageOf = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return (error as Error).message;
    }
    return "";
  };

  test("name what is wrong with a capability", () => {
    const method = "searchRerank must expose rerank() and status()";
    expect(messageOf(() => validateSearchRerank(null))).toBe(method);
    expect(
      messageOf(() => validateSearchRerank(Object.assign([], reranker))),
    ).toBe(method);
    expect(messageOf(() => validateSearchRerank({ ...reranker, id: "" }))).toBe(
      "searchRerank.id must be a non-empty string",
    );
    expect(
      messageOf(() => validateSearchRerank({ ...reranker, model: "" })),
    ).toBe("searchRerank.model must be a non-empty string");
    const callable = Object.assign(() => {}, reranker);
    expect(messageOf(() => validateSearchRerank(callable))).toBe(method);
    expect(validateSearchRerank({ ...reranker, id: " x " }).id).toBe("x");
  });

  test("name what is wrong with a result", () => {
    const why = (value: unknown) =>
      messageOf(() => validateSearchRerankResult(value, ["a"]));
    expect(why(null)).toBe("searchRerank result must be an object");
    expect(why({ state: "unavailable" })).toBe(
      "an unavailable searchRerank result must give a reason",
    );
    expect(why({ state: "x" })).toBe(
      "searchRerank result has an unknown state",
    );
    expect(why({ state: "reranked", order: [] })).toBe(
      "searchRerank order must name every candidate exactly once",
    );
    expect(why({ state: "kept", order: ["a"], confidence: "x" })).toBe(
      "searchRerank confidence is not a known band",
    );
    expect(
      validateSearchRerankResult({ state: "kept", order: ["a"] }, ["a"]),
    ).toStrictEqual({ state: "kept", order: ["a"] });
  });

  test("name the only mode a reranker has", () => {
    expect(messageOf(() => activate("shadow"))).toBe(
      `${SEARCH_RERANK_CAPABILITY_ID} supports only mode 'replace'`,
    );
  });
});

describe("kibi.search-rerank.v1 reach", () => {
  const ids = Array.from({ length: 13 }, (_, at) => `c${at}`);
  const swapped = (a: number, b: number) => {
    const order = [...ids];
    [order[a], order[b]] = [ids[b] as string, ids[a] as string];
    return order;
  };
  const reranked = (order: string[], limit?: number) =>
    validateSearchRerankResult({ state: "reranked", order }, ids, limit);

  test("a kept answer has the order that was sent, whatever it names", () => {
    for (const order of [[...ids].reverse(), ["nobody"], undefined])
      expect(
        validateSearchRerankResult(
          { state: "kept", order, confidence: "weak" },
          ids,
        ),
      ).toEqual({ state: "kept", order: ids, confidence: "weak" });
  });

  test("only the leading ten move unless the provider declares more", () => {
    expect(reranked(swapped(0, 9))).toMatchObject({ order: swapped(0, 9) });
    for (const order of [swapped(9, 10), swapped(11, 12)])
      expect(() => reranked(order)).toThrow(
        "leave every candidate after the first 10 in place",
      );
    expect(reranked(swapped(11, 12), 13)).toMatchObject({
      order: swapped(11, 12),
    });
    expect(() => reranked(swapped(0, 2), 2)).toThrow("after the first 2");
  });

  test("a declared limit is a whole number of candidates a host can send", () => {
    expect(validateSearchRerank({ ...reranker, limit: 30 }).limit).toBe(30);
    expect(validateSearchRerank({ ...reranker, limit: 1 }).limit).toBe(1);
    expect("limit" in validateSearchRerank(reranker)).toBe(false);
    for (const limit of [0, 31, 1.5, "10", null])
      expectCode(
        () => validateSearchRerank({ ...reranker, limit }),
        "INVALID_CAPABILITY",
      );
    expect(() => validateSearchRerank({ ...reranker, limit: 0 })).toThrow(
      "searchRerank.limit must be a whole number from 1 to 30",
    );
  });
});
