import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { chmodSync, writeFileSync } from "node:fs";
import type { CodeTrace } from "../../../src/operations/proof/code-trace.js";
import {
  DOMAIN_COVERAGE_SCHEMA_VERSION,
  DOMAIN_MEMBER_UNCOVERED_RULE,
  type DomainFactRow,
  type DomainRead,
  type DomainReaders,
  type DomainRequirementRow,
  collectDomainCoverageViolations,
  domainCoverageViolations,
  domainGaps,
  domainMembersBinding,
  judgeDomainCoverage,
  readDomainCoverageRows,
  readDomainMembers,
} from "../../../src/public/operations/domain-coverage.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import {
  defaultKbManifest,
  writeKbManifest,
} from "../../../src/utils/kb-manifest.js";
import { context, scratch } from "../../operations-coverage/helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function fact(over: Partial<DomainFactRow> = {}): DomainFactRow {
  return {
    factId: "FACT-HOSTS",
    subject: "kibi.hosts",
    property: "supported",
    source: "SYM-hosts",
    field: "",
    named: ["claude", "codex"],
    tests: [{ testId: "TEST-hosts", state: "passed" }],
    witnessed: [
      {
        member: "claude",
        outcome: "success",
        testId: "TEST-hosts",
        state: "passed",
      },
      {
        member: "codex",
        outcome: "success",
        testId: "TEST-hosts",
        state: "passed",
      },
    ],
    ...over,
  };
}

const NONE = { notNamed: [], notInDomain: [], unwitnessed: [] };

describe("domainGaps", () => {
  test("a fact that names and witnesses every member has no gap", () => {
    expect(domainGaps(fact(), ["claude", "codex"], false)).toStrictEqual({
      ...NONE,
      witnessDeferred: false,
    });
  });

  test("a member the code gained is neither named nor witnessed", () => {
    expect(
      domainGaps(fact(), ["claude", "codex", "cursor"], false),
    ).toStrictEqual({
      notNamed: ["cursor"],
      notInDomain: [],
      unwitnessed: ["cursor"],
      witnessDeferred: false,
    });
  });

  test("a name the code no longer has is reported", () => {
    expect(domainGaps(fact(), ["claude"], false)).toMatchObject({
      notInDomain: ["codex"],
      unwitnessed: [],
    });
  });

  test("an error outcome and a stale receipt witness nothing", () => {
    const gaps = domainGaps(
      fact({
        witnessed: [
          {
            member: "claude",
            outcome: "error",
            testId: "TEST-hosts",
            state: "passed",
          },
          {
            member: "codex",
            outcome: "rejection",
            testId: "TEST-old",
            state: "stale",
          },
        ],
      }),
      ["claude", "codex"],
      false,
    );
    expect(gaps.unwitnessed).toStrictEqual(["claude", "codex"]);
  });

  test("receipts older than the code defer the witness check, unless fresh evidence is asked for", () => {
    const stale = fact({
      tests: [{ testId: "TEST-hosts", state: "stale" }],
      witnessed: [],
    });
    expect(domainGaps(stale, ["claude", "codex"], false)).toMatchObject({
      unwitnessed: [],
      witnessDeferred: true,
    });
    expect(domainGaps(stale, ["claude", "codex"], true)).toMatchObject({
      unwitnessed: ["claude", "codex"],
      witnessDeferred: false,
    });
    // The names are judged either way.
    expect(
      domainGaps(stale, ["claude", "codex", "cursor"], false).notNamed,
    ).toStrictEqual(["cursor"]);
  });

  test("no test at all is not a pending re-proof", () => {
    expect(
      domainGaps(fact({ tests: [], witnessed: [] }), ["claude"], false),
    ).toMatchObject({ unwitnessed: ["claude"], witnessDeferred: false });
  });

  test("a stale test beside a passed one still judges the passed receipt", () => {
    const mixed = fact({
      tests: [
        { testId: "TEST-a", state: "stale" },
        { testId: "TEST-b", state: "passed" },
      ],
      witnessed: [],
    });
    expect(domainGaps(mixed, ["claude"], false).unwitnessed).toStrictEqual([
      "claude",
    ]);
  });
});

describe("domainCoverageViolations", () => {
  const ok = (members: readonly string[]): DomainRead => ({
    ok: true,
    members,
  });

  test("a covered domain yields nothing", () => {
    expect(
      domainCoverageViolations("REQ-H", fact(), ok(["claude", "codex"]), false),
    ).toStrictEqual([]);
  });

  test("names every kind of gap and how to close it", () => {
    const [finding, ...rest] = domainCoverageViolations(
      "REQ-H",
      fact({ field: "name" }),
      ok(["a", "b", "c", "claude", "cursor", "d", "e", "f", "g", "zcode"]),
      false,
    );
    expect(rest).toStrictEqual([]);
    expect(finding?.rule).toBe(DOMAIN_MEMBER_UNCOVERED_RULE);
    expect(finding?.entityId).toBe("REQ-H");
    expect(finding?.description).toContain(
      "REQ-H names the members of SYM-hosts (name) in FACT-HOSTS",
    );
    expect(finding?.description).toContain(
      "the code also has a, b, c, cursor, d, e, f, g (+1 more), which the fact does not name",
    );
    expect(finding?.description).toContain(
      "the fact names codex, which the code no longer has",
    );
    expect(finding?.description).toContain(
      "no passing test records a case witness for",
    );
    expect(finding?.suggestion).toContain(
      'subject: "kibi.hosts", property: "supported"',
    );
    expect(finding?.evidence).toMatchObject({
      factId: "FACT-HOSTS",
      notInDomain: ["codex"],
    });
  });

  test("each part of the message appears only when its gap does", () => {
    const [stale] = domainCoverageViolations(
      "REQ-H",
      fact(),
      ok(["claude"]),
      false,
    );
    expect(stale?.description).toBe(
      "REQ-H names the members of SYM-hosts in FACT-HOSTS; the fact names codex, which the code no longer has",
    );
    const [unwitnessed] = domainCoverageViolations(
      "REQ-H",
      fact({ witnessed: [] }),
      ok(["claude", "codex"]),
      false,
    );
    expect(unwitnessed?.description).toBe(
      "REQ-H names the members of SYM-hosts in FACT-HOSTS; no passing test records a case witness for claude, codex",
    );
  });

  test("a domain that cannot be read is a finding, not a pass", () => {
    const [finding] = domainCoverageViolations(
      "REQ-H",
      fact(),
      { ok: false, reason: "HOSTS is not a list" },
      false,
    );
    expect(finding?.description).toBe(
      "REQ-H names the members of SYM-hosts in FACT-HOSTS, but the domain cannot be read: HOSTS is not a list",
    );
    expect(finding?.evidence).toMatchObject({ reason: "HOSTS is not a list" });
  });
});

describe("judgeDomainCoverage", () => {
  const rows: DomainRequirementRow[] = [
    { requirementId: "REQ-A", facts: [fact(), fact({ factId: "FACT-2" })] },
    {
      requirementId: "REQ-B",
      facts: [fact({ source: "SYM-other", field: "id" })],
    },
  ];

  function readers() {
    const reads: string[] = [];
    const sourceFiles: string[] = [];
    const value: DomainReaders = {
      async members(source, field) {
        reads.push(`${source}/${field}`);
        return {
          ok: true,
          members: ["claude", "codex", "cursor"],
          // What the read opened, as observed: the file and its list.
          trace: {
            files:
              source === "SYM-other"
                ? ["src/other.ts", "src/other-list.ts"]
                : ["src/hosts.ts", "src/hosts-list.ts"],
            directories: [],
            opaque: false,
          },
        };
      },
      async sourceFiles(source) {
        sourceFiles.push(source);
        return source === "SYM-other"
          ? ["src/other.ts", "src/other-list.ts"]
          : ["src/hosts.ts", "src/hosts-list.ts"];
      },
    };
    return { reads, sourceFiles, value };
  }

  test("reads each export once however many facts name it", async () => {
    const { reads, value } = readers();
    const findings = await judgeDomainCoverage(rows, value);
    expect(findings).toHaveLength(3);
    expect(reads).toStrictEqual(["SYM-hosts/", "SYM-other/id"]);
  });

  test("fresh evidence reaches the witness check", async () => {
    const stale = [
      {
        requirementId: "REQ-A",
        facts: [
          fact({ tests: [{ testId: "T", state: "stale" }], witnessed: [] }),
        ],
      },
    ];
    const { value } = readers();
    const plain = await judgeDomainCoverage(stale, value);
    const fresh = await judgeDomainCoverage(stale, value, {
      freshEvidence: true,
    });
    expect(plain[0]?.description).not.toContain("case witness");
    expect(fresh[0]?.description).toContain("case witness");
  });

  test("a scope judges its requirements and the domains whose source it touches", async () => {
    const { reads, sourceFiles, value } = readers();
    const scoped = await judgeDomainCoverage(rows, value, {
      scope: {
        requirementIds: new Set(["REQ-A"]),
        files: new Set(["src/other.ts"]),
        factIds: new Set(),
      },
    });
    expect(scoped.map((finding) => finding.entityId)).toStrictEqual([
      "REQ-A",
      "REQ-A",
      "REQ-B",
    ]);
    // REQ-A is staged, so its domain's file is not even looked up.
    expect(sourceFiles).toStrictEqual(["SYM-other"]);
    expect(reads).toStrictEqual(["SYM-hosts/", "SYM-other/id"]);

    // A staged file the domain imports brings it into scope as well.
    const byImport = readers();
    expect(
      (
        await judgeDomainCoverage(rows, byImport.value, {
          scope: {
            requirementIds: new Set(),
            files: new Set(["src/hosts-list.ts"]),
            factIds: new Set(),
          },
        })
      ).map((finding) => finding.entityId),
    ).toStrictEqual(["REQ-A", "REQ-A"]);

    // A staged domain-bound fact brings its requirement into scope.
    const byFact = readers();
    expect(
      (
        await judgeDomainCoverage(rows, byFact.value, {
          scope: {
            requirementIds: new Set(),
            files: new Set(),
            factIds: new Set(["FACT-2"]),
          },
        })
      ).map((finding) => finding.entityId),
    ).toStrictEqual(["REQ-A"]);

    const untouched = readers();
    expect(
      await judgeDomainCoverage(rows, untouched.value, {
        scope: {
          requirementIds: new Set(),
          files: new Set(["README.md"]),
          factIds: new Set(),
        },
      }),
    ).toStrictEqual([]);
    // A domain no staged file reaches is read, to see what it loaded.
    expect(untouched.reads).toStrictEqual(["SYM-hosts/", "SYM-other/id"]);

    // With nothing staged there is nothing to observe.
    const nothing = readers();
    expect(
      await judgeDomainCoverage(rows, nothing.value, {
        scope: {
          requirementIds: new Set(),
          files: new Set(),
          factIds: new Set(),
        },
      }),
    ).toStrictEqual([]);
    expect(nothing.reads).toStrictEqual([]);
  });

  describe("what the read loaded decides a scope the imports do not reach", () => {
    const one: DomainRequirementRow[] = [
      { requirementId: "REQ-A", facts: [fact()] },
    ];
    function judged(read: DomainRead, staged: string[]) {
      return judgeDomainCoverage(
        one,
        {
          members: async () => read,
          sourceFiles: async () => ["src/hosts.ts"],
        },
        {
          scope: {
            requirementIds: new Set(),
            files: new Set(staged),
            factIds: new Set(),
          },
        },
      ).then((findings) => findings.map((finding) => finding.entityId));
    }
    const members = ["claude", "codex", "cursor"];
    const observed = (
      files: string[],
      directories: string[] = [],
      opaque = false,
    ): DomainRead => ({
      ok: true,
      members,
      trace: { files, directories, opaque },
    });

    test("a staged file the read opened", async () => {
      const read = observed(["src/hosts.ts", "data/all.json"]);
      expect(await judged(read, ["data/all.json"])).toStrictEqual(["REQ-A"]);
      expect(await judged(read, ["data/other.json"])).toStrictEqual([]);
    });

    test("a staged file in a directory the read listed", async () => {
      const read = observed(["src/hosts.ts"], ["plugins"]);
      expect(await judged(read, ["plugins/new.ts"])).toStrictEqual(["REQ-A"]);
      expect(await judged(read, ["plugins/deep/new.ts"])).toStrictEqual([
        "REQ-A",
      ]);
      expect(await judged(read, ["plugins.ts", "other/new.ts"])).toStrictEqual(
        [],
      );
      expect(await judged(observed([], [""]), ["README.md"])).toStrictEqual([
        "REQ-A",
      ]);
    });

    test("an opaque read, or one without a trace, may depend on any staged file outside the knowledge base", async () => {
      for (const read of [
        observed([], [], true),
        { ok: true, members } as DomainRead,
        { ok: false, reason: "boom" } as DomainRead,
      ]) {
        expect(await judged(read, ["src/anything.py"])).toStrictEqual([
          "REQ-A",
        ]);
        expect(await judged(read, ["data/all.json"])).toStrictEqual(["REQ-A"]);
        expect(await judged(read, ["README.md"])).toStrictEqual(["REQ-A"]);
        expect(await judged(read, [".kb/facts/F.md"])).toStrictEqual([]);
      }
    });

    test("a domain whose source file is not in the code is not a load", async () => {
      expect(
        await judged(
          { ok: false, missingFile: true, reason: "src/hosts.ts is gone" },
          ["src/anything.py"],
        ),
      ).toStrictEqual([]);
    });
  });
});

describe("readDomainMembers", () => {
  const symbols = [
    {
      id: "SYM-hosts",
      type: "symbol",
      title: "HOSTS",
      sourceFile: "src/hosts.ts",
    },
    {
      id: "SYM-catalog",
      type: "symbol",
      title: "CATALOG",
      sourceFile: "src/catalog.ts",
    },
    { id: "SYM-nofile", type: "symbol", title: "NOFILE" },
    {
      id: "SYM-missing",
      type: "symbol",
      title: "MISSING",
      sourceFile: "src/hosts.ts",
    },
    {
      id: "SYM-moved",
      type: "symbol",
      title: "MOVED",
      sourceFile: "src/gone.ts",
    },
    {
      id: "SYM-mixed",
      type: "symbol",
      title: "MIXED",
      sourceFile: "src/hosts.ts",
    },
  ];

  function project() {
    const dir = scratch({
      "src/hosts.ts":
        'export const HOSTS = ["codex", "claude", "claude"];\nexport const MIXED = [1, {a: 1}];\n',
      "src/catalog.ts":
        'export const CATALOG = [{ name: "kb_check" }, { name: "kb_upsert" }];\n',
    });
    cleanups.push(dir.cleanup);
    return dir.root;
  }

  test("imports the export and returns its sorted, distinct members", async () => {
    const root = project();
    expect(
      await readDomainMembers(context(root, symbols), "SYM-hosts", ""),
    ).toMatchObject({
      ok: true,
      members: ["claude", "codex"],
      trace: { files: ["src/hosts.ts"], opaque: false },
    });
    expect(
      await readDomainMembers(context(root, symbols), "SYM-catalog", "name"),
    ).toMatchObject({ ok: true, members: ["kb_check", "kb_upsert"] });
  });

  describe("a bounded copy that lacks what the code loads", () => {
    const loading = [
      {
        id: "SYM-hosts",
        type: "symbol",
        title: "HOSTS",
        sourceFile: "src/hosts.ts",
      },
    ];
    function copies(copyFiles: Record<string, string>) {
      const copy = scratch(copyFiles);
      const whole = scratch({
        ...copyFiles,
        "src/extra.json": '["cursor"]',
        "src/list.ts": 'export const LIST = ["cursor"];\n',
      });
      cleanups.push(copy.cleanup, whole.cleanup);
      return { copy: copy.root, whole: whole.root };
    }
    const read = (
      roots: { copy: string; whole: string },
      options: {
        complete?: boolean;
        differs?: (trace: CodeTrace, root: string) => boolean;
      } = {},
    ) => {
      const widened: string[] = [];
      return readDomainMembers(context(roots.copy, loading), "SYM-hosts", "", {
        codeRoot: () => roots.copy,
        completeRoot: (file) => {
          widened.push(file);
          return options.complete === false ? null : roots.whole;
        },
        ...(options.differs === undefined ? {} : { differs: options.differs }),
      }).then((result) => ({ result, widened }));
    };

    test("a read that fails is read again from the whole tree", async () => {
      const roots = copies({
        "src/hosts.ts":
          'import { LIST } from `./list.ts`;\nexport const HOSTS = ["claude", ...LIST];\n',
      });
      const { result, widened } = await read(roots);
      expect(result).toMatchObject({ ok: true, members: ["claude", "cursor"] });
      expect(widened).toStrictEqual(["src/hosts.ts"]);
      // The copy could not run it, so what the whole tree read is unseen:
      // no trace is reported, and any staged file outside .kb/ is judged.
      expect(result).not.toHaveProperty("trace");
    });

    test("a read that looked where the copy differs from the tracked code is read again", async () => {
      const roots = copies({
        "src/hosts.ts": [
          'import { readFileSync } from "node:fs";',
          "let extra: string[] = [];",
          'try { extra = JSON.parse(readFileSync(new URL("./extra.json", import.meta.url), "utf8")); } catch {}',
          'export const HOSTS = ["claude", ...extra];',
        ].join("\n"),
      });
      const seen: [boolean, string][] = [];
      const { result, widened } = await read(roots, {
        differs: (trace, root) => {
          seen.push([trace.files.includes("src/extra.json"), root]);
          return trace.files.includes("src/extra.json");
        },
      });
      expect(result).toMatchObject({ ok: true, members: ["claude", "cursor"] });
      expect(widened).toStrictEqual(["src/hosts.ts"]);
      // The copy was compared with its own root.
      expect(seen).toStrictEqual([[true, roots.copy]]);
      // A copy that does not differ is no reason to read the whole tree.
      const untracked = await read(roots, { differs: () => false });
      expect(untracked.result).toMatchObject({ ok: true, members: ["claude"] });
      expect(untracked.widened).toStrictEqual([]);
      // Nor is a read that opened only what the copy has.
      expect((await read(roots)).widened).toStrictEqual([]);
    });

    test("a read that still fails is unreadable, and a copy that is the whole tree is read once", async () => {
      const roots = copies({
        "src/hosts.ts": "export const HOSTS = 1;\nthrow new Error('boom');\n",
      });
      const retried = await read(roots);
      expect(retried.result).toMatchObject({
        ok: false,
        reason: expect.stringContaining(
          "Kibi could not read HOSTS in src/hosts.ts",
        ),
      });
      expect(retried.widened).toStrictEqual(["src/hosts.ts"]);
      const same = await read(roots, { complete: false });
      expect(same.widened).toStrictEqual(["src/hosts.ts"]);
      expect(same.result.ok).toBe(false);
    });
  });

  test("a read that prints no trace has none", async () => {
    const dir = scratch({ "src/hosts.py": "HOSTS = ['a']\n" });
    cleanups.push(dir.cleanup);
    const fake = `${dir.root}/fake-python`;
    writeFileSync(fake, `#!/bin/sh\necho '{"count":1,"members":["a"]}'\n`);
    chmodSync(fake, 0o755);
    const previous = process.env.KIBI_PYTHON;
    process.env.KIBI_PYTHON = fake;
    try {
      expect(
        await readDomainMembers(
          context(dir.root, [
            {
              id: "SYM-hosts",
              type: "symbol",
              title: "HOSTS",
              sourceFile: "src/hosts.py",
            },
          ]),
          "SYM-hosts",
          "",
        ),
      ).toStrictEqual({ ok: true, members: ["a"] });
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_PYTHON");
      else process.env.KIBI_PYTHON = previous;
    }
  });

  test("says why a domain cannot be read", async () => {
    const root = project();
    const ctx = context(root, symbols);
    expect(await readDomainMembers(ctx, "SYM-unknown", "")).toStrictEqual({
      ok: false,
      reason: "SYM-unknown names no symbol with a source file",
    });
    expect(await readDomainMembers(ctx, "SYM-nofile", "")).toMatchObject({
      ok: false,
    });
    // A symbol whose file is not in the code says so, and what to record.
    const moved = await readDomainMembers(ctx, "SYM-moved", "");
    expect(moved).toMatchObject({ ok: false, missingFile: true });
    expect((moved as { reason: string }).reason).toBe(
      "src/gone.ts, the file SYM-moved records for MOVED, is not in the code",
    );
    const [recorded] = domainCoverageViolations(
      "REQ-H",
      fact({ source: "SYM-moved" }),
      moved,
      false,
    );
    expect(recorded?.suggestion).toContain(
      "update its sourceFile in .kb/symbols.yaml",
    );
    const absent = await readDomainMembers(ctx, "SYM-missing", "");
    expect(absent.ok).toBe(false);
    expect((absent as { reason: string }).reason).toContain(
      "Kibi could not read MISSING in src/hosts.ts",
    );
    const mixed = await readDomainMembers(ctx, "SYM-mixed", "");
    expect((mixed as { reason: string }).reason).toContain(
      "holds members that are not plain values",
    );
  });
});

describe("collectDomainCoverageViolations", () => {
  const RULES = new Set([DOMAIN_MEMBER_UNCOVERED_RULE]);
  const ROWS: DomainRequirementRow[] = [
    {
      requirementId: "REQ-H",
      facts: [fact({ named: ["claude"], witnessed: [] })],
    },
  ];

  function workspace(schemaVersion?: number): string {
    const dir = scratch({
      "src/hosts.ts": 'export const HOSTS = ["claude", "codex"];\n',
    });
    cleanups.push(dir.cleanup);
    if (schemaVersion !== undefined)
      writeKbManifest(dir.root, { ...defaultKbManifest(), schemaVersion });
    return dir.root;
  }

  const SYMBOLS = [
    {
      id: "SYM-hosts",
      type: "symbol",
      title: "HOSTS",
      sourceFile: "src/hosts.ts",
    },
  ];

  function rowsContext(root: string, rows: unknown = ROWS) {
    const goals: string[] = [];
    const ctx = context(root, SYMBOLS, (goal) => {
      goals.push(goal);
      if (goal.includes("proof_contract") || goal.includes("kb_entity(_, test"))
        return { success: true, bindings: { Results: "[]" } };
      if (goal.includes("domain_sources_json"))
        return { success: true, bindings: { JsonString: "[]" } };
      return goal.includes("domain_coverage_json")
        ? {
            success: true,
            bindings: {
              JsonString: JSON.stringify({ requirements: rows }),
            },
          }
        : undefined;
    });
    return {
      goals,
      ctx: {
        ...ctx,
        clock: () => new Date("2026-12-18T00:00:00Z"),
      } as OperationContext,
    };
  }

  test("reports from schema 23, reading the rows and the code", async () => {
    const { ctx, goals } = rowsContext(
      workspace(DOMAIN_COVERAGE_SCHEMA_VERSION),
    );
    const findings = await collectDomainCoverageViolations(ctx, RULES);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain(
      "the code also has codex, which the fact does not name",
    );
    const goal = goals.find((entry) => entry.includes("domain_coverage_json"));
    expect(goal).toContain(
      "discovery:domain_coverage_json(all, strict_snapshot, _{}, ",
    );
    expect(goal).toContain("'2026-12-18T00:00:00.000Z'");
  });

  test("a scope limits what is judged; a missing symbol file means no match", async () => {
    const { ctx } = rowsContext(workspace(DOMAIN_COVERAGE_SCHEMA_VERSION));
    expect(
      await collectDomainCoverageViolations(ctx, RULES, {
        scope: {
          requirementIds: new Set(),
          files: new Set(["README.md"]),
          factIds: new Set(),
        },
      }),
    ).toStrictEqual([]);
    expect(
      await collectDomainCoverageViolations(ctx, RULES, {
        scope: {
          requirementIds: new Set(),
          files: new Set(["src/hosts.ts"]),
          factIds: new Set(),
        },
      }),
    ).toHaveLength(1);
    const unknown = rowsContext(workspace(DOMAIN_COVERAGE_SCHEMA_VERSION), [
      { requirementId: "REQ-X", facts: [fact({ source: "SYM-gone" })] },
    ]);
    expect(
      await collectDomainCoverageViolations(unknown.ctx, RULES, {
        scope: {
          requirementIds: new Set(),
          files: new Set([""]),
          factIds: new Set(),
        },
      }),
    ).toHaveLength(1);
  });

  test("takes a symbol from the staged manifest, and judges the files its domain imports", async () => {
    const { ctx } = rowsContext(workspace(DOMAIN_COVERAGE_SCHEMA_VERSION));
    const staged = scratch({
      "src/moved.ts": 'export const RENAMED = ["claude", "codex", "cursor"];\n',
    });
    cleanups.push(staged.cleanup);
    const asked: string[] = [];
    const symbols = new Map([
      ["SYM-hosts", { title: "RENAMED", sourceFile: "src/moved.ts" }],
    ]);
    const findings = await collectDomainCoverageViolations(ctx, RULES, {
      symbols,
      codeRoot: (file) => {
        asked.push(file);
        return staged.root;
      },
      dependencies: (file) => [`${file}.dep`],
      scope: {
        requirementIds: new Set(),
        files: new Set(["src/moved.ts.dep"]),
        factIds: new Set(),
      },
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain(
      "the code also has codex, cursor, which the fact does not name",
    );
    expect(asked).toStrictEqual(["src/moved.ts"]);
    // The store's own path is not the one judged.
    expect(
      await collectDomainCoverageViolations(ctx, RULES, {
        symbols,
        scope: {
          requirementIds: new Set(),
          files: new Set(["src/hosts.ts"]),
          factIds: new Set(),
        },
      }),
    ).toStrictEqual([]);
  });

  test("reads the domain from the code root a caller names", async () => {
    const { ctx } = rowsContext(workspace(DOMAIN_COVERAGE_SCHEMA_VERSION));
    const staged = scratch({
      "src/hosts.ts": 'export const HOSTS = ["claude"];\n',
    });
    cleanups.push(staged.cleanup);
    let asked = 0;
    const findings = await collectDomainCoverageViolations(ctx, RULES, {
      codeRoot: (file) => {
        expect(file).toBe("src/hosts.ts");
        asked += 1;
        return staged.root;
      },
    });
    expect(findings.map((finding) => finding.description).join()).not.toContain(
      "codex",
    );
    expect(asked).toBe(1);
  });

  test("skips older or unknown schemas, an unselected rule and a closed store", async () => {
    for (const root of [
      workspace(DOMAIN_COVERAGE_SCHEMA_VERSION - 1),
      workspace(),
    ]) {
      const { ctx, goals } = rowsContext(root);
      expect(await collectDomainCoverageViolations(ctx, RULES)).toStrictEqual(
        [],
      );
      expect(goals).toStrictEqual([]);
    }
    const { ctx, goals } = rowsContext(
      workspace(DOMAIN_COVERAGE_SCHEMA_VERSION),
    );
    expect(
      await collectDomainCoverageViolations(ctx, new Set(["other"])),
    ).toStrictEqual([]);
    expect(
      await collectDomainCoverageViolations(
        { workspaceRoot: ctx.workspaceRoot } as OperationContext,
        RULES,
      ),
    ).toStrictEqual([]);
    expect(goals).toStrictEqual([]);
  });
});

describe("readDomainCoverageRows", () => {
  test("returns no rows when the store answers none or cannot open", async () => {
    const dir = scratch();
    cleanups.push(dir.cleanup);
    const empty = context(dir.root, [], () => ({
      success: true,
      bindings: { JsonString: "{}" },
    }));
    expect(
      await readDomainCoverageRows({
        ...empty,
        clock: () => new Date(),
      } as OperationContext),
    ).toStrictEqual([]);
    expect(
      await readDomainCoverageRows({
        workspaceRoot: dir.root,
        clock: () => new Date(),
        ensureProlog: async () => undefined,
      } as unknown as OperationContext),
    ).toStrictEqual([]);
    const opened = context(dir.root, [], () => ({
      success: true,
      bindings: {
        JsonString: JSON.stringify({
          requirements: [{ requirementId: "REQ-A", facts: [] }],
        }),
      },
    }));
    const { prolog } = opened;
    expect(
      await readDomainCoverageRows({
        workspaceRoot: dir.root,
        clock: () => new Date(),
        ensureProlog: async () => prolog,
      } as unknown as OperationContext),
    ).toStrictEqual([{ requirementId: "REQ-A", facts: [] }]);
    spyOn(console, "log").mockRestore();
  });
});

describe("domainMembersBinding", () => {
  const symbols = [
    {
      id: "SYM-hosts",
      type: "symbol",
      title: "HOSTS",
      sourceFile: "src/hosts.ts",
    },
    {
      id: "SYM-catalog",
      type: "symbol",
      title: "CATALOG",
      sourceFile: "src/catalog.ts",
    },
    { id: "SYM-nofile", type: "symbol", title: "NOFILE" },
  ];

  function sourcesAnswer(sources: unknown) {
    return (goal: string) =>
      goal.includes("domain_sources_json")
        ? { success: true, bindings: { JsonString: JSON.stringify(sources) } }
        : undefined;
  }

  test("hands the proof the members of every domain, read once", async () => {
    const dir = scratch({
      "src/hosts.ts": 'export const HOSTS = ["codex", "claude"];\n',
      "src/catalog.ts":
        'export const CATALOG = [{ name: "kb_check" }, { name: "kb_upsert" }];\n',
    });
    cleanups.push(dir.cleanup);
    const ctx = context(
      dir.root,
      symbols,
      sourcesAnswer([
        { source: "SYM-hosts", field: "" },
        { source: "SYM-catalog", field: "name" },
        { source: "SYM-nofile", field: "" },
      ]),
    );
    expect(await domainMembersBinding(ctx)).toBe(
      '\'SYM-hosts|\': ["claude", "codex"], \'SYM-catalog|name\': ["kb_check", "kb_upsert"], \'SYM-nofile|\': unreadable',
    );
  });

  test("hands over nothing when no fact names a domain or no engine runs", async () => {
    const dir = scratch();
    cleanups.push(dir.cleanup);
    expect(
      await domainMembersBinding(context(dir.root, symbols, sourcesAnswer([]))),
    ).toBeNull();
    expect(
      await domainMembersBinding(
        context(dir.root, symbols, sourcesAnswer({ not: "a list" })),
      ),
    ).toBeNull();
    expect(
      await domainMembersBinding({
        workspaceRoot: dir.root,
        ensureProlog: async () => undefined,
      } as unknown as OperationContext),
    ).toBeNull();
  });
});
