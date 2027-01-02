// executable_for TEST-search-rerank-order
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  type PluginProviderStamp,
  SEARCH_HINTS_CAPABILITY_ID,
  SEARCH_RERANK_CAPABILITY_ID,
  type SearchRerankInput,
  type SearchRerankResult,
  type SearchRerankV1,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";

import { checkSearchRerank } from "../src/commands/doctor.js";
import {
  cardSubjectsNote,
  rerankRequirements,
  searchDecisions,
} from "../src/decision-search.js";
import { composeSearchRerank } from "../src/plugins/compose-search-rerank.js";
import { allowsExternalSearchRerank } from "../src/plugins/external-allowlist.js";
import type { LoadedPlugin } from "../src/plugins/load-plugin.js";
import {
  BUNDLED_SEARCH_RERANK_PACKAGE,
  type CapabilityModeResolution,
  type CapabilityProviderBinding,
  CapabilityRegistry,
  NO_SEARCH_HINTS,
  NO_SEARCH_RERANK,
} from "../src/plugins/registry.js";
import * as pluginRegistry from "../src/plugins/registry.js";
import { executeSearch } from "../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../src/public/operations/node-ports.js";
import type { OperationContext } from "../src/public/operations/runtime-types.js";
import {
  providerDecisionReranker,
  searchConfidenceNote,
} from "../src/search-rerank.js";

let root: string;
let runtime: string;
const previousRuntime = process.env.KIBI_RUNTIME_DIR;

function requirement(id: string, title: string, body: string): void {
  writeFileSync(
    path.join(root, ".kb", "requirements", `${id}.md`),
    `---\nid: ${id}\ntitle: ${title}\nstatus: open\nfirmness: firm\n---\n${body}\n`,
  );
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-rerank-"));
  runtime = mkdtempSync(path.join(tmpdir(), "kibi-rerank-rt-"));
  process.env.KIBI_RUNTIME_DIR = runtime;
  for (const dir of ["requirements", "scenarios", "relationships"])
    mkdirSync(path.join(root, ".kb", dir), { recursive: true });
  requirement("REQ-alpha", "Export writes PDF files", "Export writes a PDF.");
  requirement("REQ-beta", "Export keeps a log", "Export writes a log line.");
  for (const id of ["SCEN-one", "SCEN-two"])
    writeFileSync(
      path.join(root, ".kb", "scenarios", `${id}.md`),
      `---\nid: ${id}\ntitle: ${id} ${"x".repeat(450)}\nstatus: active\n---\nBody.\n`,
    );
  writeFileSync(
    path.join(root, ".kb", "relationships", "r.yaml"),
    [
      "relationships:",
      "  - type: specified_by",
      "    from: REQ-alpha",
      "    to: SCEN-one",
      "  - type: specified_by",
      "    from: REQ-alpha",
      "    to: SCEN-two",
    ].join("\n"),
  );
});

afterAll(() => {
  if (previousRuntime === undefined)
    Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
  else process.env.KIBI_RUNTIME_DIR = previousRuntime;
  rmSync(root, { recursive: true, force: true });
  rmSync(runtime, { recursive: true, force: true });
});

const stamp: PluginProviderStamp = {
  pluginId: "fake",
  pluginVersion: "1.0.0",
  capability: SEARCH_RERANK_CAPABILITY_ID,
  mode: "replace",
  external: false,
  network: true,
  metered: false,
};

function provider(
  answer: (
    input: SearchRerankInput,
  ) => SearchRerankResult | Promise<SearchRerankResult>,
): SearchRerankV1 {
  return {
    id: "fake",
    model: "fake-model",
    rerank: async (input) => answer(input),
    status: async () => ({ state: "ready" }),
  };
}

const reversed = (input: SearchRerankInput) =>
  input.candidates.map((candidate) => candidate.id).reverse();

function resolution(
  replace: SearchRerankV1 | null,
): CapabilityModeResolution<SearchRerankV1> {
  const binding = (
    capability: SearchRerankV1,
  ): CapabilityProviderBinding<SearchRerankV1> => ({
    pluginId: "fake",
    pluginVersion: "1.0.0",
    packageName: "fake-pkg",
    mode: "replace",
    permissions: { network: true, metered: false, secrets: [] },
    external: false,
    capability,
    stamp,
  });
  return {
    builtin: binding(NO_SEARCH_RERANK),
    replace: replace === null ? null : binding(replace),
    augment: [],
    shadow: [],
  };
}

const request: SearchRerankInput = {
  query: "q",
  corpusFingerprint: "f",
  workspaceRoot: "/repo",
  candidates: ["REQ-a", "REQ-b"].map((id) => ({
    id,
    text: id,
    score: 0.5,
    coverage: 0.5,
    scope: "in" as const,
    nearFile: false,
    superseded: false,
  })),
  requirements: () => [],
};

describe("search rerank composition", () => {
  test("a provider's order is returned with its stamp", async () => {
    const composed = await composeSearchRerank(
      resolution(
        provider((input) => ({ state: "reranked", order: reversed(input) })),
      ),
      request,
      "kb_search",
    );
    expect(composed.result?.order).toEqual(["REQ-b", "REQ-a"]);
    expect(composed.stamp).toBe(stamp);
    expect(composed.diagnostics).toEqual([]);
  });

  test("an unavailable provider, no provider or another operation is silent", async () => {
    let calls = 0;
    const counting = provider(() => {
      calls += 1;
      return { state: "unavailable", reason: "no model" };
    });
    expect(
      await composeSearchRerank(resolution(counting), request, "kb_search"),
    ).toEqual({ diagnostics: [] });
    expect(
      await composeSearchRerank(resolution(null), request, "kb_search"),
    ).toEqual({ diagnostics: [] });
    expect(
      await composeSearchRerank(resolution(counting), request, "kb_check"),
    ).toEqual({ diagnostics: [] });
    expect(calls).toBe(1);
    expect(allowsExternalSearchRerank("kb_search")).toBe(true);
    expect(allowsExternalSearchRerank("kb_query")).toBe(false);
  });

  test("a throwing, invalid or late provider gives a diagnostic and no order", async () => {
    const failing: SearchRerankV1[] = [
      provider(() => {
        throw Object.assign(new Error("boom"), { code: "model_broken" });
      }),
      provider(() => ({ state: "reranked", order: ["REQ-a"] })),
      provider(() => new Promise<SearchRerankResult>(() => {})),
    ];
    const codes: string[] = [];
    for (const capability of failing) {
      const composed = await composeSearchRerank(
        resolution(capability),
        request,
        "kb_search",
        20,
      );
      expect(composed.result).toBeUndefined();
      codes.push(composed.diagnostics[0]?.code ?? "");
    }
    expect(codes).toEqual([
      "model_broken",
      "INVALID_CAPABILITY_RESULT",
      "timeout",
    ]);
  });
});

describe("search rerank reach", () => {
  const many: SearchRerankInput = {
    ...request,
    candidates: Array.from({ length: 12 }, (_, at) => ({
      ...(request.candidates[0] as SearchRerankInput["candidates"][number]),
      id: `REQ-${at}`,
    })),
  };
  const sent = many.candidates.map((candidate) => candidate.id);

  test("an order that moves a card past the limit is refused with a diagnostic", async () => {
    const all = provider((input) => ({
      state: "reranked",
      order: reversed(input),
    }));
    const refused = await composeSearchRerank(
      resolution(all),
      many,
      "kb_search",
    );
    expect(refused.result).toBeUndefined();
    expect(refused.diagnostics[0]?.code).toBe("INVALID_CAPABILITY_RESULT");
    const declared = await composeSearchRerank(
      resolution({ ...all, limit: 12 }),
      many,
      "kb_search",
    );
    expect(declared.result?.order).toEqual([...sent].reverse());
  });

  test("a kept answer's order is ignored", async () => {
    const composed = await composeSearchRerank(
      resolution(
        provider((input) => ({ state: "kept", order: reversed(input) })),
      ),
      many,
      "kb_search",
    );
    expect(composed.result?.order).toEqual(sent);
  });
});

describe("decision reranker report", () => {
  test("says nothing when the provider left the answer alone", async () => {
    for (const result of [
      { state: "unavailable", reason: "no model" },
      { state: "kept", order: ["REQ-a", "REQ-b"] },
    ] as const) {
      const reranker = providerDecisionReranker(
        resolution(provider(() => result)),
      );
      await reranker.rerank(request);
      expect(reranker.analysis()).toBeUndefined();
    }
  });

  test("reports an order, a label and a failure", async () => {
    const ordered = providerDecisionReranker(
      resolution(
        provider((input) => ({ state: "reranked", order: reversed(input) })),
      ),
    );
    await ordered.rerank(request);
    expect(ordered.analysis()).toEqual({ provider: stamp, applied: true });
    expect(ordered.analysis("weak")).toEqual({
      provider: stamp,
      applied: true,
      confidence: "weak",
    });

    const labelled = providerDecisionReranker(
      resolution(
        provider(() => ({
          state: "kept",
          order: ["REQ-a", "REQ-b"],
          confidence: "governing",
        })),
      ),
    );
    await labelled.rerank(request);
    expect(labelled.analysis("governing")).toEqual({
      provider: stamp,
      applied: false,
      confidence: "governing",
    });

    const failed = providerDecisionReranker(
      resolution(
        provider(() => {
          throw new Error("boom");
        }),
      ),
    );
    expect(await failed.rerank(request)).toBeUndefined();
    expect(failed.analysis()?.applied).toBe(false);
    expect(failed.analysis()?.diagnostics).toHaveLength(1);
  });

  test("the text names the label only when there is one", () => {
    expect(searchConfidenceNote(undefined)).toBe("");
    expect(searchConfidenceNote("low confidence")).toBe(
      " Confidence (advisory): low confidence.",
    );
  });
});

const flat = async (_query: string, entities: readonly { id: string }[]) =>
  new Map(entities.map((entity) => [entity.id, 0.5] as const));

describe("decision search with a reranker", () => {
  test("its order rearranges the cards, and its label is on the first page only", async () => {
    const seen: SearchRerankInput[] = [];
    const reranker = {
      async rerank(input: SearchRerankInput) {
        seen.push(input);
        return {
          order: reversed(input),
          confidence: "weak" as const,
        };
      },
    };
    const query = "export writes files";
    const plain = await searchDecisions(root, { query, meaning: flat });
    const reordered = await searchDecisions(root, {
      query,
      meaning: flat,
      reranker,
    });
    expect(reordered.cards.map((card) => card.id)).toEqual(
      plain.cards.map((card) => card.id).reverse(),
    );
    expect(reordered.confidence).toBe("weak");
    expect(plain.confidence).toBeUndefined();
    const later = await searchDecisions(root, {
      query,
      meaning: flat,
      reranker,
      offset: 1,
    });
    expect(later.confidence).toBeUndefined();

    const input = seen[0] as SearchRerankInput;
    expect(input.query).toBe(query);
    expect(input.corpusFingerprint).not.toBe("");
    const alpha = input.candidates.find((c) => c.id === "REQ-alpha");
    expect(alpha?.nearFile).toBe(false);
    expect(alpha?.superseded).toBe(false);
    // Title, statement and linked titles, capped.
    expect(alpha?.text.startsWith("Export writes PDF files\n")).toBe(true);
    expect(alpha?.text).toContain("SCEN-one");
    expect(alpha?.text).not.toContain("SCEN-two");
    expect(alpha?.text.length).toBeLessThanOrEqual(900);

    expect(alpha?.folded).toEqual([]);
    expect(input.contextPaths).toBeUndefined();
    const listed = input.requirements();
    expect(listed.map((r) => r.id)).toContain("REQ-alpha");
  });

  test("it is told the files the search is about", async () => {
    const seen: SearchRerankInput[] = [];
    const reranker = {
      async rerank(input: SearchRerankInput) {
        seen.push(input);
        return undefined;
      },
    };
    const query = "export writes files";
    await searchDecisions(root, {
      query,
      meaning: flat,
      reranker,
      paths: ["src/export.ts"],
    });
    await searchDecisions(root, {
      query,
      meaning: flat,
      reranker,
      paths: [],
    });
    expect(seen.map((input) => input.contextPaths)).toEqual([
      ["src/export.ts"],
      undefined,
    ]);
  });

  test("it names the workspace and builds the requirements once", async () => {
    const seen: SearchRerankInput[] = [];
    const reranker = {
      async rerank(input: SearchRerankInput) {
        seen.push(input);
        return undefined;
      },
    };
    for (const query of ["export writes files", "export keeps a log"])
      await searchDecisions(root, { query, meaning: flat, reranker });
    const [first, second] = seen as [SearchRerankInput, SearchRerankInput];
    expect(first.workspaceRoot).toBe(path.resolve(root));
    expect(first.requirements()).toBe(second.requirements());
    expect(second.corpusFingerprint).toBe(first.corpusFingerprint);
  });

  test("its fingerprint changes with what decides which requirements count", async () => {
    let fingerprint = "";
    const reranker = {
      async rerank(input: SearchRerankInput) {
        fingerprint = input.corpusFingerprint;
        return undefined;
      },
    };
    const seen = async () => {
      await searchDecisions(root, { query: "export", meaning: flat, reranker });
      return fingerprint;
    };
    const links = path.join(root, ".kb", "relationships", "extra.yaml");
    const relate = (type: string, from: string, to: string) =>
      writeFileSync(
        links,
        `relationships:\n  - type: ${type}\n    from: ${from}\n    to: ${to}\n`,
      );
    const beta = path.join(root, ".kb", "requirements", "REQ-beta.md");
    const original = readFileSync(beta, "utf8");
    try {
      const before = await seen();
      writeFileSync(beta, original.replace("status: open", "status: rejected"));
      expect(await seen()).not.toBe(before);
      writeFileSync(beta, original);
      expect(await seen()).toBe(before);
      relate("supersedes", "REQ-alpha", "REQ-beta");
      expect(await seen()).not.toBe(before);
      relate("constrains", "REQ-alpha", "FACT-gone");
      expect(await seen()).not.toBe(before);
      relate("implements", "SYM-gone", "REQ-alpha");
      expect(await seen()).toBe(before);
    } finally {
      writeFileSync(beta, original);
      rmSync(links, { force: true });
    }
  });

  test("it calibrates on every requirement with its links", () => {
    const entity = (id: string, type: string, fields: object = {}) => ({
      id,
      type,
      title: `${id} title`,
      ...fields,
    });
    const listed = rerankRequirements(
      [
        entity("REQ-new", "req", {
          semantic_text: " Stated. ",
          body: "Body.",
          status: " Open ",
        }),
        entity("REQ-old", "req", { body: "Old body.", status: "retired" }),
        entity("REQ-bare", "req"),
        entity("ADR-1", "adr"),
        entity("FACT-s", "fact", { subject_key: "billing.tax" }),
        entity("FACT-p", "fact", { subject_key: "" }),
        entity("SYM-a", "symbol", { sourceFile: "src/a.ts" }),
        entity("SYM-b", "symbol", { sourceFile: "src/a.ts" }),
        entity("SYM-none", "symbol"),
      ],
      [
        { relationship: "constrains", from: "REQ-new", to: "FACT-s" },
        { relationship: "constrains", from: "REQ-new", to: "FACT-p" },
        { relationship: "constrains", from: "REQ-new", to: "FACT-gone" },
        { relationship: "requires_property", from: "REQ-old", to: "FACT-s" },
        { relationship: "supersedes", from: "REQ-new", to: "REQ-old" },
        { relationship: "implements", from: "SYM-a", to: "REQ-new" },
        { relationship: "implements", from: "SYM-b", to: "REQ-new" },
        { relationship: "implements", from: "SYM-none", to: "REQ-new" },
        { relationship: "implements", from: "SYM-gone", to: "REQ-new" },
        { relationship: "covered_by", from: "SYM-a", to: "REQ-bare" },
      ],
    );
    expect(listed).toEqual([
      {
        id: "REQ-new",
        title: "REQ-new title",
        statement: "Stated.",
        status: "open",
        subjects: ["billing.tax"],
        supersedes: ["REQ-old"],
        sourceFiles: ["src/a.ts"],
      },
      {
        id: "REQ-old",
        title: "REQ-old title",
        statement: "Old body.",
        status: "retired",
        subjects: [],
        supersedes: [],
        sourceFiles: [],
      },
      {
        id: "REQ-bare",
        title: "REQ-bare title",
        statement: "",
        status: "",
        subjects: [],
        supersedes: [],
        sourceFiles: [],
      },
    ]);
  });

  test("it is not asked when no meaning ranking was fused", async () => {
    let calls = 0;
    const reranker = {
      async rerank() {
        calls += 1;
        return undefined;
      },
    };
    await searchDecisions(root, { query: "export", reranker });
    await searchDecisions(root, {
      query: "export",
      meaning: async () => undefined,
      reranker,
    });
    expect(calls).toBe(0);
  });
});

function context(ensurePlugins: () => Promise<unknown>): OperationContext {
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    ensurePlugins,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    },
  } as unknown as OperationContext;
}

const hints = {
  id: "h",
  model: "h",
  hint: (input: { entities: readonly { id: string }[] }) => ({
    hints: input.entities
      .map((entity) => ({ id: entity.id, score: 0.5 }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  }),
};

function registryOf(rerank: () => Promise<unknown>) {
  return async () => ({
    resolveSearchHints: async () => ({
      builtin: { capability: NO_SEARCH_HINTS },
      replace: {
        pluginId: "h",
        pluginVersion: "1.0.0",
        mode: "replace",
        external: false,
        permissions: { network: false, metered: false, secrets: [] },
        capability: hints,
        stamp: { ...stamp, capability: SEARCH_HINTS_CAPABILITY_ID },
      },
      augment: [],
      shadow: [],
    }),
    resolveSearchRerank: rerank,
  });
}

async function search(ensurePlugins: () => Promise<unknown>) {
  const result = await executeSearch(
    { query: "export writes files", answer: false } as never,
    context(ensurePlugins),
  );
  return {
    text: result.content.map((part) => part.text).join("\n"),
    structured: result.structuredContent as unknown as {
      results: Array<{ entity: { id: string } }>;
      queryAnalysis: { rerank?: Record<string, unknown> };
      notes?: string[];
    },
  };
}

describe("kb_search with a reranker", () => {
  test("says what it did and labels the answer", async () => {
    const answered = await search(
      registryOf(async () =>
        resolution(
          provider((input) => ({
            state: "reranked",
            order: reversed(input),
            confidence: "weak",
          })),
        ),
      ),
    );
    expect(answered.structured.queryAnalysis.rerank).toEqual({
      provider: stamp,
      applied: true,
      confidence: "weak",
    });
    expect(answered.text).toContain("Confidence (advisory): weak.");
  });

  test("names the cards' subject keys in a low confidence answer only", async () => {
    const files = {
      [path.join(root, ".kb", "facts", "FACT-export.md")]:
        "---\nid: FACT-export\ntitle: Export format\nstatus: active\nfact_kind: subject\nsubject_key: export.file_format\ncanonical_key: export.file_format\n---\nThe format of an export.\n",
      [path.join(root, ".kb", "relationships", "subject.yaml")]:
        "relationships:\n  - type: constrains\n    from: REQ-alpha\n    to: FACT-export\n",
    };
    mkdirSync(path.join(root, ".kb", "facts"), { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(file, text);
    const labelled = (confidence: "governing" | "low confidence") =>
      search(
        registryOf(async () =>
          resolution(
            provider((input) => ({
              state: "kept",
              order: input.candidates.map(({ id }) => id),
              confidence,
            })),
          ),
        ),
      );
    try {
      const note = cardSubjectsNote(["export.file_format"]);
      const low = await labelled("low confidence");
      expect(low.text).toContain(note);
      expect(low.structured.notes).toContain(note);
      const sure = await labelled("governing");
      expect(sure.text).not.toContain("export.file_format");
      expect(sure.structured.notes ?? []).not.toContain(note);
    } finally {
      for (const file of Object.keys(files)) rmSync(file, { force: true });
    }
  });

  test("an unavailable or unloadable reranker leaves the answer as it was", async () => {
    const without = await search(registryOf(async () => resolution(null)));
    const unavailable = await search(
      registryOf(async () =>
        resolution(
          provider(() => ({ state: "unavailable", reason: "no model" })),
        ),
      ),
    );
    const unloadable = await search(
      registryOf(async () => {
        throw new Error("cannot load");
      }),
    );
    for (const answered of [unavailable, unloadable]) {
      expect(answered.text).toBe(without.text);
      expect(answered.structured.results).toEqual(without.structured.results);
      expect(answered.structured.queryAnalysis.rerank).toBeUndefined();
    }
  });
});

function rerankPlugin(id: string): KibiPluginV1 {
  return defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id,
    version: "1.0.0",
    permissions: { network: true, metered: false, secrets: [] },
    capabilities: {
      searchRerank: provider(() => ({
        state: "unavailable",
        reason: "test",
      })),
    },
  } as KibiPluginV1);
}

describe("the bundled reranker", () => {
  const registry = (
    projectConfig: ConstructorParameters<
      typeof CapabilityRegistry
    >[0]["projectConfig"],
    bundled: () => KibiPluginV1 = () => rerankPlugin("bundled"),
  ) =>
    new CapabilityRegistry({
      workspaceRoot: "/workspace",
      projectConfig,
      bundledSearchRerank: bundled,
      loadPlugin: async (_root, packageName) =>
        ({
          packageName,
          plugin: rerankPlugin("other"),
        }) as unknown as LoadedPlugin,
    });

  test("answers when the project names no provider", async () => {
    const { replace } = await registry({}).resolveSearchRerank();
    expect(replace?.pluginId).toBe("bundled");
    expect(replace?.packageName).toBe(BUNDLED_SEARCH_RERANK_PACKAGE);
    expect(replace?.packageName).toBe("@getkibi/plugin-search-rerank");
    expect(replace?.external).toBe(false);
  });

  test("is the shipped package by default", async () => {
    const { replace } = await new CapabilityRegistry({
      workspaceRoot: "/workspace",
      projectConfig: {},
    }).resolveSearchRerank();
    expect(replace?.pluginId).toBe("kibi-plugin-search-rerank");
  });

  test("stays off when declined, and gives way to a configured provider", async () => {
    const declined = await registry({
      declinedPlugins: [BUNDLED_SEARCH_RERANK_PACKAGE],
    }).resolveSearchRerank();
    expect(declined.replace).toBeNull();
    const configured = await registry({
      plugins: [
        {
          package: "pkg-other",
          capabilities: { [SEARCH_RERANK_CAPABILITY_ID]: { mode: "replace" } },
        },
      ],
    }).resolveSearchRerank();
    expect(configured.replace?.pluginId).toBe("other");
  });

  test("fails when the bundled plugin lacks the capability", async () => {
    const failure = await registry({}, () =>
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "empty",
        version: "1.0.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          semanticClassifier: {
            id: "empty.classifier",
            classify: () => ({ decisions: [] }),
          },
        },
      } as KibiPluginV1),
    )
      .resolveSearchRerank()
      .catch((error: unknown) => error);
    expect((failure as { code?: string }).code).toBe(
      "PLUGIN_MISSING_CAPABILITY",
    );
  });

  test("the empty slot orders nothing and says it is off", async () => {
    expect(NO_SEARCH_RERANK.id).toBe("kibi-host.search-rerank.none");
    expect(NO_SEARCH_RERANK.model).toBe("none");
    expect(await NO_SEARCH_RERANK.rerank(request)).toEqual({
      state: "unavailable",
      reason: "no reranker",
    });
    expect(await NO_SEARCH_RERANK.status()).toEqual({
      state: "disabled",
      detail: "no reranker",
    });
  });
});

describe("kibi doctor search reranker check", () => {
  test("states the reranker's state and never fails", async () => {
    expect(await checkSearchRerank(async () => undefined)).toEqual({
      passed: true,
      message: "Declined; search keeps its own order",
    });
    expect(
      await checkSearchRerank(async () => ({
        ...NO_SEARCH_RERANK,
        status: async () => ({ state: "ready" }),
      })),
    ).toEqual({ passed: true, message: "ready", details: { state: "ready" } });
    expect(
      (await checkSearchRerank(async () => NO_SEARCH_RERANK)).message,
    ).toBe("disabled: no reranker");
    expect(
      await checkSearchRerank(async () => {
        throw new Error("bad config");
      }),
    ).toEqual({ passed: true, warning: true, message: "bad config" });
    const registry = spyOn(
      pluginRegistry,
      "ensureCapabilityRegistry",
    ).mockReturnValue({
      resolveSearchRerank: async () => resolution(null),
    } as never);
    try {
      expect((await checkSearchRerank()).message).toBe(
        "Declined; search keeps its own order",
      );
    } finally {
      registry.mockRestore();
    }
  });
});
