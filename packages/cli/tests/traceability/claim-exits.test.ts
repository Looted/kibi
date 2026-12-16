import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { signalTokens } from "@getkibi/agent-core/retrieval-tokens";
import { coverageCommand } from "../../src/commands/coverage.js";
import {
  classifyRead,
  requirementSchemaFields,
} from "../../src/traceability/claim-exit-discharge.js";
import {
  type AuditedExit,
  auditClaimExits,
  emptinessOf,
} from "../../src/traceability/claim-exits.js";

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

interface FixtureSymbol {
  id: string;
  title: string;
  file: string;
  implements: string[];
}

/** A one-requirement project: sources, symbols and the claim text. */
function fixture(options: {
  files: Record<string, string>;
  symbols: FixtureSymbol[];
  claim?: string;
  facts?: Record<string, string>;
}): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-claim-exits-"));
  roots.push(root);
  const write = (name: string, text: string): void => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  };
  write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "bundler",
        strict: true,
      },
    }),
  );
  for (const [name, text] of Object.entries(options.files)) write(name, text);
  const claim =
    options.claim ??
    "The importer must reject every invoice whose total is negative";
  const reqs = new Set(options.symbols.flatMap((s) => s.implements));
  for (const req of reqs)
    write(
      `.kb/requirements/${req}.md`,
      `---\nid: ${req}\ntitle: Invoice import\nstatus: open\nsemantic_text: ${claim}\nsemantic_inventory:\n  - claim_key: CLAIM-1\n    claim_text: ${claim}\n    role: normative\n    status: modeled\n---\n`,
    );
  for (const [id, keys] of Object.entries(options.facts ?? {}))
    write(
      `.kb/facts/${id}.md`,
      `---\nid: ${id}\ntype: fact\ntext_ref: REQ-a\nclaim_key: CLAIM-1\n${keys}\n---\n`,
    );
  const yaml = options.symbols
    .map(
      (s) =>
        `  - id: ${s.id}\n    title: ${s.title}\n    sourceFile: ${s.file}\n    status: active\n    relationships:\n${s.implements.map((r) => `      - type: implements\n        target: ${r}`).join("\n")}\n`,
    )
    .join("");
  write(".kb/symbols.yaml", `symbols:\n${yaml}`);
  return root;
}

function rows(root: string, req = "REQ-a"): AuditedExit[] {
  const audit = auditClaimExits(root);
  return [
    ...(audit.requirements.find((r) => r.requirement === req)?.rows ?? []),
  ];
}

const SINGLE = (title: string, file = "src/a.ts"): FixtureSymbol[] => [
  { id: "SYM-a", title, file, implements: ["REQ-a"] },
];

describe("claim exits: kinds", () => {
  test("skip: a guarded constant return, a guarded continue and a filter drop", () => {
    const root = fixture({
      files: {
        "src/a.ts": `export function importAll(items: Array<{ label: string; total: number; kept: boolean }>): string[] {
  if (items.length > 100) return [];
  const out: string[] = [];
  for (const item of items) {
    if (item.label === "draft") continue;
    out.push(item.label);
  }
  return out.filter((label) => label !== "void");
}
`,
      },
      symbols: SINGLE("importAll"),
    });
    const skips = rows(root).filter((r) => r.kind === "skip");
    expect(skips.map((r) => r.shape).sort()).toEqual([
      "continue",
      "filter",
      "return-constant",
    ]);
    const ret = skips.find((r) => r.shape === "return-constant");
    expect(ret?.predicate).toBe("items.length > 100");
    expect(ret?.line).toBe(2);
    expect(ret?.reads.map((r) => r.text)).toContain("length");
    expect(skips.find((r) => r.shape === "continue")?.predicate).toBe(
      'item.label === "draft"',
    );
    expect(skips.find((r) => r.shape === "filter")?.predicate).toBe(
      'label !== "void"',
    );
  });

  test("a return of a computed value is not an exit", () => {
    const root = fixture({
      files: {
        "src/a.ts": `export function pick(a: number[], fallback: number[]): number[] {
  if (a.length > 3) return fallback;
  return a;
}
`,
      },
      symbols: SINGLE("pick"),
    });
    expect(rows(root)).toEqual([]);
  });

  test("abort: a throw under a guard and a process exit", () => {
    const root = fixture({
      files: {
        "src/a.ts": `export function load(path: string): string {
  if (path.endsWith(".tmp")) throw new Error("temporary file");
  if (path === "") process.exit(2);
  return path;
}
`,
      },
      symbols: SINGLE("load"),
    });
    const aborts = rows(root).filter((r) => r.kind === "abort");
    expect(aborts.map((r) => [r.shape, r.predicate])).toEqual(
      expect.arrayContaining([
        ["throw", 'path.endsWith(".tmp")'],
        ["process-exit", 'path === ""'],
      ]),
    );
    const thrown = aborts.find((r) => r.shape === "throw");
    expect(thrown?.reads.map((r) => r.text)).toEqual(
      expect.arrayContaining(["path.endsWith", ".tmp"]),
    );
  });

  test("miss: regex test and match, Set and Map lookups, an in test", () => {
    const root = fixture({
      files: {
        "src/a.ts": `const SHAPE = /^INV-\\d+$/;
const known = new Set<string>(["a"]);
const prices = new Map<string, number>();
export function judge(id: string, bag: Record<string, number>): number {
  if (!SHAPE.test(id)) return 0;
  if (!id.match(/x/)) return 0;
  if (!known.has(id)) return 0;
  const price = prices.get(id);
  if (price === undefined) return 0;
  return "k" in bag ? 1 : 2;
}
`,
      },
      symbols: SINGLE("judge"),
    });
    const miss = rows(root).filter((r) => r.kind === "miss");
    expect(miss.map((r) => r.shape).sort()).toEqual([
      "get",
      "has",
      "in",
      "regex",
      "regex",
    ]);
    const regex = miss.find((r) => r.predicate === "SHAPE.test(id)");
    // the regex literal is followed one definition back
    expect(regex?.reads.map((r) => r.text)).toContain("/^INV-\\d+$/");
  });

  test("a lookup whose result selects no path is not a miss", () => {
    const root = fixture({
      files: {
        "src/a.ts": `export function size(known: Set<string>, id: string): number {
  const present = known.has(id);
  return present ? 1 : 2;
}
export function plain(known: Set<string>, id: string): boolean {
  return known.has(id);
}
`,
      },
      symbols: [
        {
          id: "SYM-a",
          title: "plain",
          file: "src/a.ts",
          implements: ["REQ-a"],
        },
      ],
    });
    expect(rows(root).filter((r) => r.kind === "miss")).toEqual([]);
  });

  test("exit ids survive line moves and differ by predicate", () => {
    const body = (
      pad: string,
    ) => `${pad}export function f(a: string[]): string[] {
  if (a.length === 0) return [];
  if (a.length === 9) return [];
  return a;
}
`;
    const first = rows(
      fixture({ files: { "src/a.ts": body("") }, symbols: SINGLE("f") }),
    );
    const second = rows(
      fixture({
        files: { "src/a.ts": body("\n\n// moved\n") },
        symbols: SINGLE("f"),
      }),
    );
    expect(first.map((r) => r.exitId)).toEqual(second.map((r) => r.exitId));
    expect(new Set(first.map((r) => r.exitId)).size).toBe(2);
    expect(second[0]?.line).toBe(
      first[0]?.line === undefined ? -1 : first[0].line + 3,
    );
  });
});

describe("claim exits: walking callees", () => {
  const files = {
    "src/a.ts": `import { one } from "./b";
export function entry(x: string): string {
  return one(x);
}
`,
    "src/b.ts": `import { two } from "./c";
export function one(x: string): string {
  if (x === "b") return "";
  return two(x);
}
`,
    "src/c.ts": `import { three } from "./d";
export function two(x: string): string {
  if (x === "c") throw new Error("c");
  return three(x);
}
`,
    "src/d.ts": `import { four } from "./e";
export function three(x: string): string {
  if (x === "d") return "";
  return four(x);
}
`,
    "src/e.ts": `export function four(x: string): string {
  if (x === "e") throw new Error("e");
  return x;
}
`,
  };

  test("follows callees three hops and no further", () => {
    const root = fixture({ files, symbols: SINGLE("entry") });
    const found = rows(root);
    expect(found.map((r) => [r.file, r.depth]).sort()).toEqual([
      ["src/b.ts", 1],
      ["src/c.ts", 2],
      ["src/d.ts", 3],
    ]);
    expect(found.find((r) => r.file === "src/d.ts")?.via).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  test("stops at a callee that implements a requirement", () => {
    const root = fixture({
      files,
      symbols: [
        ...SINGLE("entry"),
        {
          id: "SYM-two",
          title: "two",
          file: "src/c.ts",
          implements: ["REQ-b"],
        },
      ],
    });
    const mine = rows(root).map((r) => r.file);
    expect(mine).toEqual(["src/b.ts"]);
    const other = rows(root, "REQ-b").map((r) => r.file);
    expect(other).toEqual(expect.arrayContaining(["src/c.ts", "src/d.ts"]));
  });
});

describe("claim exits: mechanical discharges", () => {
  test("vacuous: emptiness of the collection the claim quantifies over", () => {
    const root = fixture({
      claim: "The importer must reject every invoice whose total is negative",
      files: {
        "src/a.ts": `export function importAll(invoices: number[], other: string[]): number[] {
  if (invoices.length === 0) return [];
  if (other.length === 0) return [];
  return invoices;
}
`,
      },
      symbols: SINGLE("importAll"),
    });
    const found = rows(root);
    expect(
      found.find((r) => r.predicate === "invoices.length === 0")?.discharge
        ?.rule,
    ).toBe("vacuous");
    expect(
      found.find((r) => r.predicate === "other.length === 0")?.discharge,
    ).toBeUndefined();
  });

  test("owned elsewhere: the guard is a symbol implementing another requirement", () => {
    const root = fixture({
      files: {
        "src/a.ts": `import { isSettled } from "./b";
export function importAll(invoice: string): string {
  if (!isSettled(invoice)) return "";
  return invoice;
}
`,
        "src/b.ts": `export function isSettled(invoice: string): boolean {
  return invoice.startsWith("S-");
}
`,
      },
      symbols: [
        ...SINGLE("importAll"),
        {
          id: "SYM-b",
          title: "isSettled",
          file: "src/b.ts",
          implements: ["REQ-b"],
        },
      ],
    });
    const guard = rows(root).find((r) => r.shape === "return-constant");
    expect(guard?.discharge?.rule).toBe("owned_elsewhere");
    expect(guard?.discharge?.detail).toContain("REQ-b");
    // the same guard on a symbol of the owning requirement is not discharged by it
    expect(
      rows(root, "REQ-b").some((r) => r.discharge?.rule === "owned_elsewhere"),
    ).toBe(false);
  });

  test("claim condition: every read maps to claim text, fact keys or schema fields", () => {
    const root = fixture({
      claim: "The importer must reject every invoice whose total is negative",
      facts: {
        "FACT-total":
          "subject_key: importer.invoice\nproperty_key: ceiling_cents",
      },
      files: {
        "src/a.ts": `export function importAll(invoice: { total: number; ceilingCents: number; region: string }): string {
  if (invoice.total < 0) return "";
  if (invoice.ceilingCents > 5) return "";
  if (invoice.region === "eu-west") return "";
  return "ok";
}
`,
      },
      symbols: SINGLE("importAll"),
    });
    const by = (predicate: string) =>
      rows(root).find((r) => r.predicate === predicate);
    expect(by("invoice.total < 0")?.discharge?.rule).toBe("claim_condition");
    expect(by("invoice.ceilingCents > 5")?.discharge?.rule).toBe(
      "claim_condition",
    );
    const region = by('invoice.region === "eu-west"');
    expect(region?.discharge).toBeUndefined();
    expect(region?.unmatchedReads).toEqual(
      expect.arrayContaining(["region", "eu-west"]),
    );
  });

  test("unaccounted exits rank abort and miss above skip, and unmatched reads first", () => {
    const root = fixture({
      files: {
        "src/a.ts": `const SHAPE = /^[a-z]+\\.md$/;
export function importAll(invoice: string, flag: boolean): string {
  if (flag) return "";
  if (!SHAPE.test(invoice)) throw new Error("shape");
  if (invoice.startsWith("zz")) return "";
  return invoice;
}
`,
      },
      symbols: SINGLE("importAll"),
    });
    const open = rows(root).filter((r) => !r.discharge);
    expect(open.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(open[0]?.kind).toBe("abort");
    expect(open.at(-1)?.kind).toBe("skip");
  });

  test("a draft case in the cases shape, with the outcome the claim predicts", () => {
    const root = fixture({
      claim: "The importer must reject every invoice whose total is negative",
      files: {
        "src/a.ts": `export function importAll(invoice: string): string {
  if (invoice.startsWith("zz")) return "";
  return invoice;
}
`,
      },
      symbols: SINGLE("importAll"),
    });
    const report = auditClaimExits(root).requirements[0];
    expect(report?.unaccounted).toBe(1);
    const draft = report?.cases[0];
    expect(draft).toMatchObject({
      generator: "exit_pair",
      predicted: "rejection",
      coverage: "uncovered",
      claimKey: "CLAIM-1",
    });
    expect(draft?.constraint).toBe(
      'claim condition holds and (invoice.startsWith("zz")) is true',
    );
    expect(draft?.caseId).toMatch(/^CASE-[0-9a-f]{16}$/);
  });
});

describe("claim exit helpers", () => {
  test("emptiness forms", async () => {
    const { Project } = await import("ts-morph");
    const project = new Project({ useInMemoryFileSystem: true });
    const check = (code: string, negated: boolean): string | undefined => {
      const file = project.createSourceFile(
        `t${Math.random()}.ts`,
        `const e = ${code};`,
        {
          overwrite: true,
        },
      );
      return emptinessOf(
        file.getVariableDeclarationOrThrow("e").getInitializerOrThrow(),
        negated,
      );
    };
    expect(check("xs.length === 0", false)).toBe("xs");
    expect(check("!xs.length", false)).toBe("xs");
    expect(check("xs.size < 1", false)).toBe("xs");
    expect(check("isEmpty(xs)", false)).toBe("xs");
    expect(check("xs.length > 0", true)).toBe("xs");
    expect(check("xs.length", true)).toBe("xs");
    expect(check("xs.length > 0", false)).toBeUndefined();
    expect(check("xs.length === 3", false)).toBeUndefined();
  });

  test("a read is neutral for built-in vocabulary and matched by a shared stem", () => {
    const terms = new Set(signalTokens("requirement invoice"));
    expect(classifyRead({ kind: "property", text: "length" }, terms)).toBe(
      "neutral",
    );
    expect(classifyRead({ kind: "literal", text: "0" }, terms)).toBe("neutral");
    expect(classifyRead({ kind: "identifier", text: "invoices" }, terms)).toBe(
      "matched",
    );
    expect(classifyRead({ kind: "identifier", text: "basename" }, terms)).toBe(
      "unmatched",
    );
    expect(requirementSchemaFields()).toContain("semantic_text");
  });
});

describe("kibi coverage --exits", () => {
  const cwd = process.cwd();
  afterEach(() => process.chdir(cwd));

  function run(
    root: string,
    exits: boolean | string[],
    format: "json" | "table",
  ): string {
    const logs: string[] = [];
    const spy = spyOn(console, "log").mockImplementation(
      (...args: unknown[]) => {
        logs.push(args.join(" "));
      },
    );
    process.chdir(root);
    return coverageCommand({ exits, format }).then(() => {
      spy.mockRestore();
      return logs.join("\n");
    }) as unknown as string;
  }

  const project = () =>
    fixture({
      files: {
        "src/a.ts": `export function importAll(invoice: string): string {
  if (invoice.startsWith("zz")) return "";
  return invoice;
}
`,
      },
      symbols: SINGLE("importAll"),
    });

  test("json: one report per requirement, unaccounted first", async () => {
    const out = await (run(
      project(),
      ["REQ-a"],
      "json",
    ) as unknown as Promise<string>);
    const report = JSON.parse(out) as {
      requirements: Array<{
        requirement: string;
        unaccounted: number;
        rows: Array<{ rank?: number }>;
      }>;
    };
    expect(report.requirements.map((r) => r.requirement)).toEqual(["REQ-a"]);
    expect(report.requirements[0]?.unaccounted).toBe(1);
    expect(report.requirements[0]?.rows[0]?.rank).toBe(1);
  });

  test("text: one line per requirement and its ranked unaccounted exits", async () => {
    const out = await (run(
      project(),
      true,
      "table",
    ) as unknown as Promise<string>);
    expect(out).toContain("REQ-a: 1 exits, 0 discharged");
    expect(out).toContain("#1 ");
    expect(out).toContain('invoice.startsWith("zz")');
  });

  test("naming a requirement without symbols reports nothing for it", async () => {
    const out = await (run(
      project(),
      ["REQ-none"],
      "json",
    ) as unknown as Promise<string>);
    expect(
      (JSON.parse(out) as { requirements: unknown[] }).requirements,
    ).toEqual([]);
  });
});
