import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { searchDecisions } from "../src/decision-search.js";
import { readKbDependencyLock } from "../src/dependencies/kb-dependencies.js";
import { buildSuggestion } from "../src/operations/modeling/predicate-applyplan.js";
import { evaluateRuleModel } from "../src/operations/proof/code-models.js";
import { detectConditionalRule } from "../src/operations/semantic-advisor/conditional-rules.js";
import { quantityValue } from "../src/public/operations/quantity-layer.js";
import { ruleCertificate } from "../src/public/proof-certificates.js";
import type { ProofContract } from "../src/public/proof-protocol.js";
import { resolveStagedLoads } from "../src/traceability/staged-code-resolver.js";
import { context, scratch } from "./operations-coverage/helpers.js";

// Words every plain object answers to without holding them.
const INHERITED = [
  "constructor",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "__proto__",
];

async function inWorkspace(run: (root: string) => unknown): Promise<void> {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-inherited-"));
  const previous = process.env.KIBI_RUNTIME_DIR;
  process.env.KIBI_RUNTIME_DIR = path.join(root, "runtime");
  try {
    await run(root);
  } finally {
    if (previous === undefined)
      Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
    else process.env.KIBI_RUNTIME_DIR = previous;
    rmSync(root, { recursive: true, force: true });
  }
}

describe("words that name inherited keys", () => {
  test("search answers in a project whose requirements use them", async () => {
    await inWorkspace(async (root) => {
      const directory = path.join(root, ".kb", "requirements");
      mkdirSync(directory, { recursive: true });
      for (const [id, title] of [
        ["REQ-order", "An order constructor must reject a negative quantity"],
        ["REQ-text", "toString and valueOf must agree for a money amount"],
        ["REQ-own", "hasOwnProperty and __proto__ are never read from a row"],
      ])
        writeFileSync(
          path.join(directory, `${id}.md`),
          `---\nid: ${id}\ntitle: ${title}\nstatus: open\n---\n${title}.\n`,
        );
      for (const [query, id] of [
        ["constructor", "REQ-order"],
        ["toString", "REQ-text"],
        ["valueOf", "REQ-text"],
        ["hasOwnProperty", "REQ-own"],
        ["__proto__", "REQ-own"],
      ]) {
        const answer = await searchDecisions(root, { query: query as string });
        expect(answer.cards[0]?.id).toBe(id as string);
      }
    });
  });

  test.each(INHERITED)("%s is a unit of its own, with no scale", (unit) => {
    expect(quantityValue({ value_type: "int", value_int: 3, unit })).toEqual({
      kind: "number",
      value: 3,
      unit: unit.toLowerCase(),
    });
  });

  test("a rule's state named constructor is compared as a word", () => {
    const rule = detectConditionalRule(
      "A widget must be registered only when its kind is constructor.",
    );
    expect(JSON.stringify(rule)).toContain(
      '"operator":"eq","left":{"kind":"var","name":"V","type":"string"},"right":{"kind":"const","value":"constructor","type":"string"}',
    );
  });

  test.each(["one constructor", "five constructor", "constructor"])(
    "a rule's count of %s is no duration",
    (count) => {
      const rule = detectConditionalRule(
        `A widget must be registered only when its argument count is ${count}.`,
      );
      expect(JSON.stringify(rule)).not.toContain('"duration"');
    },
  );

  test.each(INHERITED)(
    "no dependency is pinned as %s unasked",
    async (name) => {
      await inWorkspace((root) => {
        expect(readKbDependencyLock(root)[name]).toBeUndefined();
        mkdirSync(path.join(root, ".kb"));
        writeFileSync(
          path.join(root, ".kb", "dependencies.lock.json"),
          JSON.stringify({ lockVersion: 1, dependencies: {} }),
        );
        expect(readKbDependencyLock(root)[name]).toBeUndefined();
      });
    },
  );

  test("an import of a module named constructor follows the path pattern", () => {
    const files: Record<string, string> = {
      "tsconfig.json": '{"compilerOptions":{"paths":{"*":["./lib/*"]}}}',
      "src/a.ts": 'import make from "constructor";\nexport default make;\n',
      "lib/constructor.ts": "export default 1;\n",
    };
    const loads = resolveStagedLoads(
      {
        entry: (file) =>
          Object.hasOwn(files, file)
            ? { mode: "100644", type: "blob", oid: file }
            : ["src", "lib"].includes(file)
              ? { mode: "040000", type: "tree", oid: file }
              : undefined,
        read: (file) => Buffer.from(files[file] as string),
        names: () => [],
      },
      "/nowhere",
      "src/a.ts",
    );
    expect(loads.files).toContain("lib/constructor.ts");
    expect(loads.unbounded).toBe(false);
  });
});

describe("a proof contract whose types or predicates use those names", () => {
  test.each(INHERITED)(
    "a rule certificate ranges over a type %s",
    async (type) => {
      const certificate = await ruleCertificate({
        testId: "TEST-a",
        domains: Object.fromEntries([
          [type, { symbolId: "SYM-d", members: ["a"] }],
        ]),
        predicates: Object.fromEntries([
          [type, { symbolId: "SYM-p", argTypes: [type], decide: () => true }],
        ]),
      });
      const kind = certificate as unknown as {
        domains: Record<string, { members: string[] }>;
        predicates: Record<string, { rows: unknown[] }>;
      };
      expect(Object.keys(kind.domains)).toEqual([type]);
      expect(Object.keys(kind.predicates)).toEqual([type]);
      expect(kind.domains[type]?.members).toEqual(["a"]);
      expect(kind.predicates[type]?.rows).toEqual([
        { args: ["a"], value: true },
      ]);
    },
  );

  test.each(INHERITED)(
    "an argument type %s without a domain is refused",
    async (type) => {
      await expect(
        ruleCertificate({
          testId: "TEST-a",
          domains: {},
          predicates: {
            can: { symbolId: "SYM-p", argTypes: [type], decide: () => true },
          },
        }),
      ).rejects.toThrow(`no domain for argument type ${type} of can`);
    },
  );

  test("Kibi reads such types and predicates from the code", async () => {
    const workspace = scratch({
      "src/rules.ts":
        'export const ROLES = ["admin"];\nexport const can = (role: string) => role === "admin";\n',
    });
    try {
      const symbol = (id: string, title: string) => ({
        id,
        type: "symbol",
        title,
        source_file: "src/rules.ts",
      });
      const ctx = context(workspace.root, [
        symbol("SYM-roles", "ROLES"),
        symbol("SYM-can", "can"),
      ]);
      const contract = JSON.parse(
        '{"domains":{"constructor":{"symbol_id":"SYM-roles"},"__proto__":{"symbol_id":"SYM-roles"}},"predicate_source":{"toString":{"symbol_id":"SYM-can"}}}',
      ) as ProofContract;
      const read = await evaluateRuleModel(ctx, contract, {
        toString: ["constructor"],
      });
      expect(JSON.stringify(read)).toBe(
        '{"ok":true,"model":{"domains":{"constructor":["admin"],"__proto__":["admin"]},"predicates":{"toString":[{"args":["admin"],"value":true}]}}}',
      );
      // A type no domain has, and a predicate the certificate has no table for.
      const bare = JSON.parse(
        '{"predicate_source":{"constructor":{"symbol_id":"SYM-can"}}}',
      ) as ProofContract;
      expect(await evaluateRuleModel(ctx, bare, {})).toEqual({
        ok: false,
        reason: "the certificate has no table for the predicate constructor",
      });
      const unknown = await evaluateRuleModel(ctx, bare, {
        constructor: ["valueOf"],
      } as never);
      expect(JSON.stringify(unknown)).toContain(
        "no domain for argument type valueOf of constructor",
      );
    } finally {
      workspace.cleanup();
    }
  });
});

describe("a predicate schema with an argument named constructor", () => {
  test("has no constants for it unless the schema declares them", () => {
    const suggestion = buildSuggestion(
      {
        id: "FACT-SCHEMA-CLASS-RULE",
        predicate_name: "class_rule",
        title: "Class rule",
        description: "A class declares a member at a severity.",
        argument_names: ["subject", "constructor", "severity"],
        argument_types: ["entity", "member", "severity"],
        argument_constants: { severity: ["warning"] },
        keywords: [],
        examples: [],
        tags: [],
      },
      "An order constructor must warn.",
      "order",
      1,
      {},
    );
    expect(JSON.stringify(suggestion.predicate_args)).not.toContain(
      "native code",
    );
    expect(suggestion.predicate_args).toHaveLength(3);
  });
});
