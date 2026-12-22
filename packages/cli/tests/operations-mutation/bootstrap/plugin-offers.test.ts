import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { pluginOffers } from "../../../src/operations/bootstrap/plugin-offers.js";
import * as suggestion from "../../../src/plugins/reference-language-suggestion.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";

type Suggestion = ReturnType<typeof suggestion.referenceLanguageSuggestion>;

const spies: { mockRestore(): void }[] = [];
let suggest: ReturnType<
  typeof spyOn<typeof suggestion, "referenceLanguageSuggestion">
>;
let relevance: ReturnType<
  typeof spyOn<typeof suggestion, "workspacePackRelevance">
>;
let declares: ReturnType<typeof spyOn<typeof suggestion, "manifestDeclares">>;

beforeEach(() => {
  suggest = spyOn(suggestion, "referenceLanguageSuggestion").mockReturnValue(
    null,
  );
  relevance = spyOn(suggestion, "workspacePackRelevance").mockReturnValue(
    "relevance" as never,
  );
  declares = spyOn(suggestion, "manifestDeclares").mockReturnValue(
    "declares" as never,
  );
  spies.push(
    suggest,
    relevance,
    declares,
    spyOn(suggestion, "workspaceInstalledVersion").mockReturnValue(
      "installed" as never,
    ),
    spyOn(suggestion, "pinnedPackVersions").mockReturnValue("pinned" as never),
    spyOn(suggestion, "describeReferenceLanguageSuggestion").mockReturnValue(
      "described",
    ),
  );
});
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

function context(
  manifest: unknown,
  requirements: number | Error = 0,
  options: { fs?: boolean; glob?: boolean } = {},
): OperationContext {
  const reads: string[] = [];
  const fs = {
    readFile: async (file: string) => {
      reads.push(file);
      if (manifest instanceof Error) throw manifest;
      return typeof manifest === "string" ? manifest : JSON.stringify(manifest);
    },
    ...(options.glob === false
      ? {}
      : {
          glob: async (patterns: string[], opts: { cwd: string }) => {
            if (requirements instanceof Error) throw requirements;
            expect(patterns).toStrictEqual([".kb/requirements/**/*.md"]);
            expect(opts).toStrictEqual({ cwd: "/ws" });
            return Array.from(
              { length: requirements },
              (_, i) =>
                `.kb/requirements/R${String(requirements - i).padStart(3, "0")}.md`,
            );
          },
        }),
  };
  return {
    workspaceRoot: "/ws",
    ...(options.fs === false ? {} : { fs }),
    reads,
  } as unknown as OperationContext;
}

const UI = ["src/App.tsx", "src/b.jsx", "src/c.component.ts"];

describe("search hints", () => {
  test("are never offered: the bundled plugin is already active", async () => {
    for (const requirements of [0, 1, 60])
      expect(await pluginOffers(context({}, requirements), [])).toStrictEqual(
        [],
      );
  });
});

describe("UI plugin offer", () => {
  test("offers @getkibi/plugin-ui for production component files", async () => {
    const files = [
      ...UI,
      "src/d.TSX",
      "src/e.tsx",
      "src/f.tsx",
      "node_modules/x/a.tsx",
      "dist/a.tsx",
      "build/a.tsx",
      "coverage/a.tsx",
      "test/a.tsx",
      "tests/a.tsx",
      "__tests__/a.tsx",
      "e2e/a.tsx",
      "pkg/tests/a.tsx",
      "src/a.test.tsx",
      "src/a.spec.tsx",
      "src/a.stories.tsx",
      "src/a.ts",
      "src/component.ts",
      "src/a.tsx.bak",
    ];
    expect(await pluginOffers(context({}), files)).toStrictEqual([
      {
        package: "@getkibi/plugin-ui",
        capability: "kibi.check-policy.v1",
        mode: "augment",
        reason: "6 UI component file(s) found",
        fileCount: 6,
        evidence: [
          "src/App.tsx",
          "src/b.jsx",
          "src/c.component.ts",
          "src/d.TSX",
          "src/e.tsx",
        ],
      },
    ]);
    expect(suggest).not.toHaveBeenCalled();
  });

  test("keeps production files whose names only contain test words", async () => {
    const files = [
      "src/a.test.x/b.tsx",
      "src/latest/a.tsx",
      "src/contest.tsx",
      "src/mytests/a.tsx",
      "src/a.testing.tsx",
    ];
    const [offer] = await pluginOffers(context({}), files);
    expect(offer?.evidence).toStrictEqual(files);
  });

  test("is not offered once activated or declined", async () => {
    for (const kibi of [
      { plugins: [{ package: "@getkibi/plugin-ui" }] },
      { declinedPlugins: ["@getkibi/plugin-ui"] },
    ])
      expect(await pluginOffers(context({ kibi }), UI)).toStrictEqual([]);
    for (const kibi of [
      { plugins: [null, 5, "@getkibi/plugin-ui", { package: 3 }] },
      { declinedPlugins: [5], plugins: "x" },
      { declinedPlugins: "@getkibi/plugin-ui" },
      {},
    ])
      expect(await pluginOffers(context({ kibi }), UI)).toHaveLength(1);
  });

  test("is offered when package.json is absent, unreadable or not an object", async () => {
    for (const manifest of [new Error("ENOENT"), "not json", null, 5, '"text"'])
      expect(await pluginOffers(context(manifest), UI)).toHaveLength(1);
    expect(await pluginOffers(context({}, 0, { fs: false }), UI)).toHaveLength(
      1,
    );
  });

  test("reads the package.json at the workspace root", async () => {
    const ctx = context({});
    await pluginOffers(ctx, UI);
    expect((ctx as unknown as { reads: string[] }).reads).toStrictEqual([
      "/ws/package.json",
    ]);
  });

  test("offers nothing into a malformed kibi block", async () => {
    for (const kibi of [null, "x", 5, ["a"]])
      expect(await pluginOffers(context({ kibi }), UI)).toStrictEqual([]);
  });
});

describe("reference plugin offer", () => {
  const references = (overrides: Partial<NonNullable<Suggestion>> = {}) =>
    ({
      package: "@getkibi/plugin-treesitter",
      capabilities: ["cap.a"],
      languages: [
        { name: "Go", files: 2 },
        { name: "Ruby", files: 3 },
      ],
      evidence: ["cmd/a.go"],
      packs: [],
      ...overrides,
    }) as unknown as Suggestion;

  test("passes the workspace and kibi block to the suggestion", async () => {
    const manifest = {
      kibi: {
        plugins: [
          { package: "p", capabilities: { c: "augment" } },
          { package: "q", capabilities: "x" },
          { package: "r", capabilities: null },
          { package: "s" },
          { package: 3 },
          null,
        ],
        declinedPlugins: ["d", 1],
        declinedLanguagePacks: ["@getkibi/lang-ruby", 7],
        generatedPaths: ["gen/**"],
      },
    };
    await pluginOffers(context(manifest), ["cmd/a.go"]);
    const config = {
      plugins: [
        { package: "p", capabilities: { c: "augment" } },
        { package: "q", capabilities: {} },
        { package: "r", capabilities: {} },
        { package: "s", capabilities: {} },
      ],
      declinedPlugins: ["d"],
      declinedLanguagePacks: ["@getkibi/lang-ruby", 7],
      generatedPaths: ["gen/**"],
    };
    expect(suggest.mock.calls).toStrictEqual([
      [
        ["cmd/a.go"],
        config,
        "installed",
        "pinned",
        undefined,
        "declares",
        "relevance",
      ] as never,
    ]);
    expect(relevance.mock.calls).toStrictEqual([
      ["/ws", ["cmd/a.go"], config] as never,
    ]);
    expect(declares.mock.calls).toStrictEqual([
      [manifest, "@getkibi/plugin-treesitter"] as never,
    ]);
  });

  test("reads lists that are not lists as empty", async () => {
    await pluginOffers(
      context({ kibi: { declinedLanguagePacks: 5, generatedPaths: "x" } }),
      ["cmd/a.go"],
    );
    expect(suggest.mock.calls[0]?.[1]).toStrictEqual({
      plugins: [],
      declinedPlugins: [],
    });
    await pluginOffers(context({}), ["cmd/a.go"]);
    expect(suggest.mock.calls[1]?.[1]).toStrictEqual({
      plugins: [],
      declinedPlugins: [],
    });
  });

  test("asks for the files of any language the plugin reads", async () => {
    for (const file of ["cmd/a.go", "src/x.tf", "lib/b.rb", "include/a.h"]) {
      suggest.mockClear();
      await pluginOffers(context({}), [file]);
      expect(suggest).toHaveBeenCalledTimes(1);
    }
    suggest.mockClear();
    const quiet = context({}, 0);
    expect(await pluginOffers(quiet, ["README.md", "src/a.ts"])).toStrictEqual(
      [],
    );
    expect(suggest).not.toHaveBeenCalled();
    expect((quiet as unknown as { reads: string[] }).reads).toStrictEqual([]);
  });

  test("offers the first capability and activates the rest", async () => {
    suggest.mockReturnValue(
      references({
        capabilities: ["cap.a", "cap.b", "cap.c"],
        packs: ["@getkibi/lang-go"],
      }),
    );
    expect(await pluginOffers(context({}), ["cmd/a.go"])).toStrictEqual([
      {
        package: "@getkibi/plugin-treesitter",
        capability: "cap.a",
        mode: "augment",
        reason: "described",
        fileCount: 5,
        evidence: ["cmd/a.go"],
        alsoInstall: ["@getkibi/lang-go"],
        alsoActivate: { "cap.b": "augment", "cap.c": "augment" },
      },
    ]);
    suggest.mockReturnValue(references());
    expect(await pluginOffers(context({}), ["cmd/a.go", ...UI])).toStrictEqual([
      {
        package: "@getkibi/plugin-treesitter",
        capability: "cap.a",
        mode: "augment",
        reason: "described",
        fileCount: 5,
        evidence: ["cmd/a.go"],
      },
      {
        package: "@getkibi/plugin-ui",
        capability: "kibi.check-policy.v1",
        mode: "augment",
        reason: "3 UI component file(s) found",
        fileCount: 3,
        evidence: UI,
      },
    ]);
  });

  test("offers nothing without a capability to activate", async () => {
    suggest.mockReturnValue(references({ capabilities: [] }));
    expect(await pluginOffers(context({}), ["cmd/a.go"])).toStrictEqual([]);
  });
});

describe("offline semantic and onboarding plugin offers", () => {
  test("offers @getkibi/plugin-local-semantic for dedicated doc directories or >=2 repo Markdown docs, ignoring .kb, documentation, and build/vendor dirs", async () => {
    // Dedicated doc paths (single doc is enough)
    for (const dedicated of [
      "docs/guide.md",
      "doc/overview.MD",
      "specs/api.md",
      "spec/v1.md",
      "specifications/auth.md",
      "specification/auth.md",
      "adr/001.md",
      "adrs/001.md",
      "decisions/001.md",
      "decision/001.md",
      "architecture/system.md",
      "rfcs/001.md",
      "rfc/001.md",
      "ADR-001.md",
      "sub/SPEC-auth.md",
      "sub/RFC-rate.md",
    ]) {
      const offers = await pluginOffers(context({}), [dedicated, "src/a.ts"]);
      expect(offers).toStrictEqual([
        {
          package: "@getkibi/plugin-local-semantic",
          capability: "kibi.semantic-classifier.v1",
          mode: "replace",
          alsoActivate: {
            "kibi.vocabulary-alignment.v1": "augment",
            "kibi.property-alignment.v1": "augment",
            "kibi.ontology-pack.v1": "augment",
          },
          reason:
            "1 repository documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching",
          fileCount: 1,
          evidence: [dedicated],
        },
      ]);
    }

    // Typed KB and ignored artifact dirs never count as repo docs or code
    const ignoredOnly = [
      "README.md",
      ".kb/requirements/REQ-a.md",
      "documentation/requirements/REQ-b.md",
      "node_modules/pkg/README.md",
      "dist/docs/a.md",
      "build/docs/a.md",
      "coverage/docs/a.md",
      "vendor/docs/a.md",
      "vendors/docs/a.md",
      "third_party/docs/a.md",
      "third-party/docs/a.md",
      ".venv/docs/a.md",
      "venv/docs/a.md",
      "target/docs/a.md",
      "docs/not-markdown.txt",
    ];
    expect(await pluginOffers(context({}), ignoredOnly)).toStrictEqual([]);
    expect(
      await pluginOffers(context({}), [
        "ADR.md",
        "docs/a.md.bak",
        "ADR-001.txt",
      ]),
    ).toStrictEqual([]);

    // Exact boundary: 2 non-dedicated repo Markdown files trigger local-semantic; nested documentation/ outside root is kept
    expect(
      (await pluginOffers(context({}), ["README.md", "CONTRIBUTING.md"])).map(
        (o) => o.package,
      ),
    ).toStrictEqual(["@getkibi/plugin-local-semantic"]);
    expect(
      (
        await pluginOffers(context({}), [
          "packages/api/documentation/guide.md",
          "README.md",
        ])
      )[0]?.fileCount,
    ).toBe(2);

    // >= 2 non-dedicated repo Markdown files trigger local-semantic; >5 caps evidence at 5
    const sixDocs = [
      "README.md",
      "CONTRIBUTING.md",
      "SECURITY.md",
      "DESIGN.md",
      "NOTES.md",
      "FAQ.md",
    ];
    expect(await pluginOffers(context({}), sixDocs)).toStrictEqual([
      {
        package: "@getkibi/plugin-local-semantic",
        capability: "kibi.semantic-classifier.v1",
        mode: "replace",
        alsoActivate: {
          "kibi.vocabulary-alignment.v1": "augment",
          "kibi.property-alignment.v1": "augment",
          "kibi.ontology-pack.v1": "augment",
        },
        reason:
          "6 repository documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching",
        fileCount: 6,
        evidence: sixDocs.slice(0, 5),
      },
    ]);
  });

  test("suppresses @getkibi/plugin-local-semantic when configured, declined, or when @getkibi/plugin-jev is configured or declined", async () => {
    const files = ["docs/spec.md"];
    for (const kibi of [
      { plugins: [{ package: "@getkibi/plugin-local-semantic" }] },
      { declinedPlugins: ["@getkibi/plugin-local-semantic"] },
      { plugins: [{ package: "@getkibi/plugin-jev" }] },
      { plugins: [{ package: "kibi-plugin-jev" }] },
      { declinedPlugins: ["@getkibi/plugin-jev"] },
    ]) {
      expect(await pluginOffers(context({ kibi }), files)).toStrictEqual([]);
    }
  });

  test("offers @getkibi/plugin-onboarding when docs and >=2 non-ignored code/test files exist, and respects configuration/decline", async () => {
    const files = [
      "docs/spec.md",
      "docs/arch.md",
      "docs/extra.md",
      "src/a.ts",
      "src/b.py",
      "src/c.rs",
      "src/d.go",
      "vendor/ignored.ts",
      "node_modules/pkg/index.js",
      "assets/logo.png",
    ];
    const offers = await pluginOffers(context({}), files);
    const onboarding = offers.find(
      (o) => o.package === "@getkibi/plugin-onboarding",
    );
    expect(onboarding).toStrictEqual({
      package: "@getkibi/plugin-onboarding",
      capability: "kibi.onboarding-harvester.v1",
      mode: "augment",
      reason:
        "3 documentation and 4 code/test file(s) found for offline onboarding span harvesting and code/test linking",
      fileCount: 7,
      evidence: [
        "docs/spec.md",
        "docs/arch.md",
        "src/a.ts",
        "src/b.py",
        "src/c.rs",
      ],
    });

    // Not offered with fewer than 2 code/test files (or .ts.bak non-code files) or without docs
    expect(
      (
        await pluginOffers(context({}), [
          "docs/spec.md",
          "src/only-one.ts",
          "src/backup.ts.bak",
          "vendor/two.ts",
        ])
      ).some((o) => o.package === "@getkibi/plugin-onboarding"),
    ).toBe(false);
    expect(
      await pluginOffers(context({}), ["README.md", "src/a.ts", "src/b.ts"]),
    ).toStrictEqual([]);

    // Onboarding still offered when local-semantic or jev is already configured, unless onboarding itself is configured or declined
    const withLocalSemantic = await pluginOffers(
      context({
        kibi: { plugins: [{ package: "@getkibi/plugin-local-semantic" }] },
      }),
      ["docs/spec.md", "src/a.ts", "tests/a.test.ts"],
    );
    expect(withLocalSemantic.map((o) => o.package)).toStrictEqual([
      "@getkibi/plugin-onboarding",
    ]);

    for (const kibi of [
      { plugins: [{ package: "@getkibi/plugin-onboarding" }] },
      { declinedPlugins: ["@getkibi/plugin-onboarding"] },
    ]) {
      expect(
        (
          await pluginOffers(context({ kibi }), [
            "docs/spec.md",
            "src/a.ts",
            "tests/a.test.ts",
          ])
        ).some((o) => o.package === "@getkibi/plugin-onboarding"),
      ).toBe(false);
    }

    // Recognizes supported code extensions case-insensitively
    for (const ext of [
      "ts",
      "tsx",
      "mts",
      "cts",
      "js",
      "jsx",
      "mjs",
      "cjs",
      "py",
      "rb",
      "go",
      "rs",
      "java",
      "kt",
      "swift",
      "php",
      "c",
      "cc",
      "cpp",
      "cs",
    ]) {
      const res = await pluginOffers(context({}), [
        "docs/spec.md",
        `a.${ext}`,
        `b.${ext.toUpperCase()}`,
      ]);
      expect(res.some((o) => o.package === "@getkibi/plugin-onboarding")).toBe(
        true,
      );
    }
  });
});
