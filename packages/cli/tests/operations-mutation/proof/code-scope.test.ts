import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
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
  contractCodeSymbolIds,
  contractSources,
  currentReceiptBinding,
  currentReceiptBindingHash,
  currentReceiptBindingHashes,
  loadCoveredBySymbolsByTest,
  receiptBindingContract,
  receiptCodeScopeSymbolIds,
} from "../../../src/operations/proof/code-scope.js";
import { receiptBindingHash } from "../../../src/public/proof-fingerprint.js";
import type { ProofContract } from "../../../src/public/proof-protocol.js";
import { sourceDependencies } from "../../../src/public/proof-sources.js";

describe("receipt code scope", () => {
  test("joins required proofs, declared bindings and covered_by symbols, sorted once", () => {
    expect(
      receiptCodeScopeSymbolIds(
        {
          required_proofs: [
            { symbol_id: "SYM-c" },
            { symbol_id: "SYM-a" },
            null,
            3,
            { symbol_id: 4 },
            { symbol_id: "" },
            {},
          ],
        },
        [{ symbol_id: "SYM-b" }, { symbol_id: "SYM-a" }, "SYM-z", null],
        ["SYM-d", "SYM-b"],
      ),
    ).toEqual(["SYM-a", "SYM-b", "SYM-c", "SYM-d"]);
  });

  test("reads nothing from a contract or bindings of the wrong shape", () => {
    for (const contract of [
      null,
      undefined,
      "x",
      3,
      [],
      {},
      { required_proofs: "SYM-a" },
      { required_proofs: { symbol_id: "SYM-a" } },
    ])
      expect(
        receiptCodeScopeSymbolIds(contract, { symbol_id: "SYM-b" }, []),
      ).toEqual([]);
    expect(receiptCodeScopeSymbolIds(null, null, ["SYM-x"])).toEqual(["SYM-x"]);
  });
});

describe("covered_by symbols by test", () => {
  const port = (answer: unknown, goals: string[] = []) => ({
    query: async (goal: string) => {
      goals.push(goal);
      return answer as never;
    },
  });

  test("group each symbol under the test it is covered by", async () => {
    const goals: string[] = [];
    const map = await loadCoveredBySymbolsByTest(
      port(
        {
          success: true,
          bindings: {
            Rels: "[['file:///w/SYM-a','TEST-1',covered_by],[sym_b,'TEST-1',covered_by],['SYM-c','file:///w/TEST-2',covered_by]]",
          },
        },
        goals,
      ),
    );
    expect([...map.entries()]).toEqual([
      ["TEST-1", ["SYM-a", "sym_b"]],
      ["TEST-2", ["SYM-c"]],
    ]);
    expect(goals).toEqual([
      "findall([From,To,'covered_by'], kb_relationship(covered_by, From, To), Rels)",
    ]);
  });

  test("read no relationships from an answer without them", async () => {
    expect(
      (await loadCoveredBySymbolsByTest(port({ success: true, bindings: {} })))
        .size,
    ).toBe(0);
  });

  test("throw the store's error, or name an unknown one", async () => {
    await expect(
      loadCoveredBySymbolsByTest(
        port({ success: false, bindings: {}, error: "busy" }),
      ),
    ).rejects.toThrow("covered_by relationship query failed: busy");
    await expect(
      loadCoveredBySymbolsByTest(port({ success: false, bindings: {} })),
    ).rejects.toThrow("covered_by relationship query failed: Unknown error");
  });
});

describe("receipt binding contract", () => {
  test("refuse anything but an object", () => {
    for (const raw of [null, undefined, "x", 3, [], [{ version: 1 }]])
      expect(receiptBindingContract(raw)).toBeNull();
  });

  test("project only the fields a binding hashes", () => {
    expect(
      receiptBindingContract({
        version: 2,
        integration: "bun",
        required_proofs: [
          { symbol_id: "SYM-a", target: "t", extra: 1 },
          { symbol_id: 3 },
          null,
          "x",
        ],
        success_policy: "all",
        cosmetic: "dropped",
        kind: "exhaustive",
      }) as unknown,
    ).toStrictEqual({
      version: 2,
      integration: "bun",
      required_proofs: [
        { symbol_id: "SYM-a", target: "t" },
        { symbol_id: "3", target: "" },
        { symbol_id: "", target: "" },
        { symbol_id: "", target: "" },
      ],
      success_policy: "all",
      kind: "exhaustive",
    });
  });

  test("default a missing integration and required proofs", () => {
    expect(
      receiptBindingContract({ required_proofs: "SYM-a" }) as unknown,
    ).toStrictEqual({
      version: undefined,
      integration: "",
      required_proofs: [],
      success_policy: undefined,
    });
  });
});

const contract = (fields: Record<string, unknown>) =>
  fields as unknown as ProofContract;

describe("contract code symbols", () => {
  test("list every symbol a certificate loads, sorted once", () => {
    expect(
      contractCodeSymbolIds(
        contract({
          domain_source: { symbol_id: "SYM-e" },
          initial_source: { symbol_id: "SYM-d" },
          pattern_source: { symbol_id: "SYM-c" },
          value_source: [
            { symbol_id: "SYM-b" },
            { source: { reader: "x" } },
            { symbol_id: "" },
          ],
          domains: { a: { symbol_id: "SYM-a" }, b: { symbol_id: 7 } },
          predicate_source: {
            p: { symbol_id: "SYM-f" },
            q: { symbol_id: "SYM-g" },
          },
        }),
      ),
    ).toEqual(["SYM-a", "SYM-b", "SYM-c", "SYM-d", "SYM-e", "SYM-f", "SYM-g"]);
  });

  test("list none for a contract without symbols", () => {
    expect(contractCodeSymbolIds(contract({}))).toEqual([]);
    expect(
      contractCodeSymbolIds(
        contract({ domain_source: null, value_source: [null, "x"] }),
      ),
    ).toEqual([]);
  });
});

describe("contract sources", () => {
  test("list the contract's source, then value and domain sources", () => {
    const own = { reader: "json", file: "a.json" };
    const value = { reader: "yaml", file: "b.yaml" };
    const domain = { reader: "csv", file: "c.csv" };
    expect(
      contractSources(
        contract({
          source: own,
          value_source: [{ symbol_id: "SYM-a" }, { source: value }],
          domains: { a: { symbol_id: "SYM-b" }, b: { source: domain } },
        }),
      ) as unknown,
    ).toEqual([own, value, domain]);
    expect(contractSources(contract({}))).toEqual([]);
  });
});

describe("current receipt binding hashes", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0))
      rmSync(root, { recursive: true, force: true });
  });

  const base = {
    version: "kibi.proof-contract.v1",
    integration: "self-proof",
    required_proofs: [{ symbol_id: "SYM-flow", target: "default" }],
    success_policy: "all_required_first_attempt",
  };

  /** A checkout with one symbol, a data file and a test document. */
  function checkout(files: Readonly<Record<string, string>> = {}): string {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-code-scope-"));
    roots.push(root);
    const all = {
      ".kb/symbols.yaml":
        "symbols:\n  - id: SYM-flow\n    title: flow\n    sourceFile: src/flow.ts\n  - id: SYM-other\n    title: other\n    sourceFile: src/other.ts\n",
      "src/flow.ts": "export const flow = 1;\n",
      "src/other.ts": "export const other = 1;\n",
      "data.json": '{"a":1}\n',
      ".kb/tests/TEST-flow.md": "---\nid: TEST-flow\n---\nBody\n",
      ...files,
    };
    for (const [relative, body] of Object.entries(all)) {
      mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      writeFileSync(path.join(root, relative), body);
    }
    return root;
  }

  const hashes = (
    root: string,
    test: Record<string, unknown> = {},
    coveredBySymbols: string[] = [],
  ) =>
    currentReceiptBindingHashes({
      workspaceRoot: root,
      readFile: async (absolute) => readFileSync(absolute, "utf8"),
      test: { source: ".kb/tests/TEST-flow.md", proof_contract: base, ...test },
      coveredBySymbols,
    });

  test("bind only a contract on a markdown document inside the repository", async () => {
    const root = checkout({
      "notes.md.txt": "x\n",
      ".kb/tests/TEST-flow.MDX": "---\nid: TEST-flow\n---\n",
    });
    // The hash written now, then the one written before.
    expect(await hashes(root)).toHaveLength(2);
    expect(
      await hashes(root, { source: ".kb/tests/TEST-flow.MDX" }),
    ).toHaveLength(2);
    for (const test of [
      { proof_contract: null },
      { source: 5 },
      { source: undefined },
      { source: [".kb/tests/TEST-flow.md"] },
      { source: "notes.md.txt" },
      { source: "../outside.md" },
      { source: ".kb/tests/missing.md" },
    ])
      expect(await hashes(root, test)).toBeUndefined();
  });

  test("keep the hash written before links left the binding", async () => {
    const plain = await hashes(checkout());
    const linked = await hashes(
      checkout({
        ".kb/tests/TEST-flow.md":
          "---\nid: TEST-flow\nlinks:\n  - REQ-1\n---\nBody\n",
      }),
    );
    expect(linked).toHaveLength(3);
    // The hashes without links match the unlinked document's.
    expect(linked?.slice(0, 2)).toEqual(plain as string[]);
    expect(plain).not.toContain(linked?.[2]);
    // Receipts never enter either hash.
    expect(
      await hashes(
        checkout({
          ".kb/tests/TEST-flow.md":
            "---\nid: TEST-flow\nproof_receipts:\n  - receipt_id: R\n---\nBody\n",
        }),
      ),
    ).toEqual(plain);
  });

  test("change when a bound symbol's file or a source the contract reads changes", async () => {
    const scoped = async (
      files: Record<string, string>,
      test: Record<string, unknown>,
      covered: string[] = [],
    ) => (await hashes(checkout(files), test, covered))?.[0];
    const edited = { "src/other.ts": "export const other = 2;\n" };
    const cases: [Record<string, unknown>, string[]][] = [
      [{ proof_bindings: [{ symbol_id: "SYM-other" }] }, []],
      [{}, ["SYM-other"]],
      [
        {
          proof_contract: {
            ...base,
            kind: "exhaustive",
            domain_source: { symbol_id: "SYM-other" },
          },
        },
        [],
      ],
    ];
    for (const [test, covered] of cases)
      expect(await scoped(edited, test, covered)).not.toBe(
        await scoped({}, test, covered),
      );
    expect(await scoped(edited, {})).toBe(await scoped({}, {}));
    const reading = {
      proof_contract: {
        ...base,
        kind: "value",
        source: { reader: "json", file: "data.json", path: "$.a" },
      },
    };
    expect(await scoped({ "data.json": '{"a":2}\n' }, reading)).not.toBe(
      await scoped({}, reading),
    );
  });

  const binding = (
    root: string,
    fields: Record<string, unknown> = {},
    id = "TEST-flow",
  ) =>
    currentReceiptBinding({
      workspaceRoot: root,
      readFile: async (absolute) => readFileSync(absolute, "utf8"),
      test: {
        id,
        source: ".kb/tests/TEST-flow.md",
        proof_contract: { ...base, ...fields },
      },
      coveredBySymbols: [],
    });
  const current = async (
    files: Record<string, string>,
    fields: Record<string, unknown> = {},
  ) => (await binding(checkout(files), fields))?.current[0];
  const loads = {
    kind: "exhaustive",
    domain_source: { symbol_id: "SYM-flow" },
  };
  const importing = {
    "src/flow.ts": 'import { names } from "./names";\n',
    "src/names.ts": "export const names = [1];\n",
  };
  const renamed = {
    ...importing,
    "src/names.ts": "export const names = [2];\n",
  };

  test("cover what the code a contract loads imports, keeping the earlier hashes", async () => {
    const plain = await binding(checkout(), loads);
    expect(plain?.current).toHaveLength(1);
    expect(plain?.earlier).toHaveLength(1);
    expect(plain?.exclusive).toBe(true);
    const imports = await binding(checkout(importing), loads);
    expect(imports?.current).toHaveLength(1);
    expect(imports?.earlier).toHaveLength(1);
    expect(imports?.exclusive).toBe(true);
    const edited = await binding(checkout(renamed), loads);
    expect(edited?.current).not.toEqual(imports?.current);
    // The earlier hash is the one written before imports entered the binding.
    expect(edited?.earlier).toEqual(imports?.earlier as string[]);
    const root = checkout(importing);
    const input = {
      workspaceRoot: root,
      readFile: async (absolute: string) => readFileSync(absolute, "utf8"),
      test: {
        id: "TEST-flow",
        source: ".kb/tests/TEST-flow.md",
        proof_contract: { ...base, ...loads },
      },
      coveredBySymbols: [],
    };
    expect(await currentReceiptBindingHashes(input)).toEqual([
      ...(imports?.current ?? []),
      ...(imports?.earlier ?? []),
    ]);
    expect(await currentReceiptBindingHash(input)).toBe(imports?.current[0]);
  });

  test("leave the imports of merely covered code out", async () => {
    const plain = await binding(checkout(importing));
    // The hash written now and the one written before both count.
    expect(plain?.current).toHaveLength(2);
    expect(plain?.earlier).toEqual([]);
    expect(plain?.exclusive).toBe(false);
    const data = {
      kind: "value",
      source: { reader: "json", file: "data.json", path: "$.a" },
    };
    expect((await binding(checkout(), data))?.exclusive).toBe(false);
    expect((await binding(checkout(renamed)))?.current).toEqual(
      plain?.current as string[],
    );
  });

  // Only the closure of the loaded code sees a file named by a path.
  const naming = {
    "src/flow.ts": 'const d = "./extra.json";\n',
    "src/extra.json": "1\n",
  };
  const changed = { ...naming, "src/extra.json": "2\n" };
  const read = (source: Record<string, unknown>) => ({ kind: "value", source });

  test("load a harness's code and a source module beside the symbols", async () => {
    for (const fields of [
      {
        kind: "exhaustive",
        predicate_source: {
          p: {
            symbol_id: "SYM-other",
            harness_for: ["SYM-flow", "SYM-unknown"],
          },
        },
      },
      read({ reader: "routes", file: "src/flow.ts" }),
      read({ reader: "validator", file: "src/flow.ts" }),
      read({ reader: "schema", format: "drizzle", file: "src/flow.ts" }),
    ])
      expect(await current(changed, fields)).not.toBe(
        await current(naming, fields),
      );
    for (const fields of [
      read({ reader: "json", file: "src/flow.ts" }),
      read({ reader: "schema", format: "prisma", file: "src/flow.ts" }),
    ])
      expect(await current(changed, fields)).toBe(
        await current(naming, fields),
      );
  });

  test("name each bound input, and give one current hash once inputs are covered", async () => {
    const steps = [{ argv: ["a"] }];
    const doc = "---\nid: TEST-flow\nlinks:\n  - REQ-1\n---\nBody\n";
    const root = checkout({
      ...importing,
      ".kb/tests/TEST-flow.md": doc,
      "proof/steps.json": JSON.stringify({ test_id: "TEST-flow", steps }),
    });
    const sha = (text: string) =>
      createHash("sha256").update(text).digest("hex");
    const fields = { ...base, ...loads };
    const expected = receiptBindingHash(
      receiptBindingContract(fields) as ProofContract,
      "---\nid: TEST-flow\n---\nBody\n",
      [
        { symbolId: "binding-version", sourceHash: "2" },
        { symbolId: "SYM-flow", sourceHash: sha(importing["src/flow.ts"]) },
        {
          symbolId: "dependency:src/names.ts",
          sourceHash: sha(importing["src/names.ts"]),
        },
        { symbolId: "proof-steps", sourceHash: sha(JSON.stringify(steps)) },
      ],
    );
    expect((await binding(root, loads))?.current).toEqual([expected]);
  });

  test("hash a file the contract also reads as a source once", async () => {
    const both = {
      ...loads,
      value_source: [
        { source: { reader: "json", file: "data.json", path: "$.a" } },
      ],
    };
    const flow = 'const data = "../data.json";\n';
    const root = checkout({ "src/flow.ts": flow });
    const sources = sourceDependencies(
      root,
      both.value_source[0]?.source as never,
    );
    const expected = receiptBindingHash(
      receiptBindingContract({ ...base, ...both }) as ProofContract,
      readFileSync(path.join(root, ".kb/tests/TEST-flow.md"), "utf8"),
      [
        { symbolId: "binding-version", sourceHash: "2" },
        {
          symbolId: "SYM-flow",
          sourceHash: createHash("sha256").update(flow).digest("hex"),
        },
        ...sources.map((entry) => ({
          symbolId: entry.id,
          sourceHash: entry.hash,
        })),
      ],
    );
    expect((await binding(root, both))?.current).toEqual([expected]);
  });

  // What a later change adds to the binding must stale a receipt written now.
  test("never give a receipt written now the hash of the earlier binding", async () => {
    const flow = { "src/flow.ts": 'const p = "./limits.json";\n' };
    const appeared = { ...flow, "src/limits.json": "1\n" };
    const stepped = {
      "proof/steps.json": JSON.stringify({
        test_id: "TEST-flow",
        steps: [{ argv: ["a"] }],
      }),
    };
    for (const [before, after, fields] of [
      [flow, appeared, loads],
      [{}, stepped, {}],
    ] as const) {
      const written = (await current(before, fields)) as string;
      const later = await binding(checkout(after), fields);
      expect(later?.earlier).toHaveLength(1);
      expect([
        ...(later?.current ?? []),
        ...(later?.earlier ?? []),
      ]).not.toContain(written);
    }
  });

  test("read type-only imports for a typecheck alone", async () => {
    const typed = {
      "src/flow.ts": 'import type { N } from "./names";\n',
      "src/names.ts": "export type N = 1;\n",
    };
    const widened = { ...typed, "src/names.ts": "export type N = 2;\n" };
    expect(await current(widened, loads)).toBe(await current(typed, loads));
    const typecheck = {
      kind: "typecheck",
      domain_source: { symbol_id: "SYM-flow" },
    };
    expect(await current(widened, typecheck)).not.toBe(
      await current(typed, typecheck),
    );
  });

  test("cover the test's proof steps, wherever its integration reads them", async () => {
    const steps = (file: string, value: string) => ({
      [file]: JSON.stringify({
        test_id: "TEST-flow",
        steps: [{ argv: [value] }],
      }),
    });
    const standard = await binding(checkout(steps("proof/steps.json", "a")));
    expect(standard).toMatchObject({ exclusive: true });
    expect(standard?.current).toHaveLength(1);
    expect(standard?.earlier).toHaveLength(1);
    expect(await current(steps("proof/steps.json", "b"))).not.toBe(
      standard?.current[0],
    );

    const named = (value: string) => ({
      ...steps("custom.json", value),
      ".kb/proof/integrations.json": JSON.stringify({
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: "self-proof",
            producer: "command",
            command: ["kibi", "proof", "run-steps", "custom.json"],
          },
        ],
      }),
    });
    expect(await current(named("a"))).not.toBe(await current(named("b")));
  });
});
