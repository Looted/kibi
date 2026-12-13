import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  InputError,
  KbRejection,
  OperationError,
} from "../../../src/cli-errors.js";
import {
  type FileDeclarations,
  WRITTEN_REQUIREMENT,
} from "../../../src/operations/mutation/implemented-by.js";
import {
  RECORD_DEPS,
  type RecordDeps,
  authoredRequirementIds,
  executeRecord,
} from "../../../src/operations/mutation/record-execute.js";
import type { RecordInput } from "../../../src/operations/mutation/record.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import { checkSpec } from "../../../src/public/operations/specs/check.js";
import { upsertSpec } from "../../../src/public/operations/specs/upsert.js";

const CONTEXT = { workspaceRoot: "/kibi-record-none" } as OperationContext;

const INPUT: RecordInput = {
  statement: "Keys rotate yearly.",
  why: "Auditors asked for it.",
  saidBy: "agent",
  code: [
    { file: "src/keys.ts", symbol: "rotate" },
    { file: "src/keys.ts", symbol: "expire" },
    { file: "src/audit.ts", symbol: "log" },
  ],
};

const VERDICT = {
  changed: true,
  commitAllowed: false,
  violations: [{ rule: "claim-subject-missing", blocks: "commit" }],
  count: 1,
  diagnostics: [],
  qualityDiagnostics: [],
  messages: ["Found 1 blocking violation(s)"],
};

type Calls = {
  upserts: UpsertInput[];
  checks: unknown[];
  asked: string[];
  declared: string[];
};

/** The declarations the fake file reader offers, by file. */
const DECLARATIONS: Record<string, readonly string[]> = {
  "src/one.ts": ["only"],
  "src/many.ts": ["alpha", "beta"],
  "src/none.ts": [],
};

function declarationsOf(file: string): FileDeclarations {
  const names = DECLARATIONS[file] ?? [];
  return { file, names, resolves: (symbol) => names.includes(symbol) };
}

function deps(
  overrides: Partial<RecordDeps> = {},
  written: Record<string, unknown> = {
    created: 1,
    updated: 0,
    relationships_created: 3,
    warnings: [],
    nextActions: [{ operation: "kb_upsert", reason: "scenario" }],
  },
): { deps: RecordDeps; calls: Calls } {
  const calls: Calls = { upserts: [], checks: [], asked: [], declared: [] };
  return {
    calls,
    deps: {
      exists: (context) => {
        expect(context).toBe(CONTEXT);
        return async (id) => {
          calls.asked.push(id);
          return id === "REQ-keys-rotate-yearly";
        };
      },
      upsert: async (input, context) => {
        expect(context).toBe(CONTEXT);
        calls.upserts.push(input);
        return {
          content: [{ type: "text", text: "Upserted." }],
          structuredContent: written as never,
        };
      },
      check: async (input, context) => {
        expect(context).toBe(CONTEXT);
        calls.checks.push(input);
        return {
          content: [
            { type: "text", text: "✗ refused" },
            { type: "image" },
            { type: "text", text: "detail" },
          ],
          structuredContent: VERDICT as never,
        };
      },
      currentRequirements: async () => [],
      declarations: async (file, requirementId, context) => {
        expect(context).toBe(CONTEXT);
        calls.declared.push(`${file} for ${requirementId}`);
        if (file === "src/missing.ts")
          throw new KbRejection("VALIDATION_FAILED", "cannot be read", [
            { rule: "implemented_by_unresolved", field: "implementedBy" },
          ]);
        if (file === "src/broken.ts") throw new Error("engine down");
        return declarationsOf(file);
      },
      ...overrides,
    },
  };
}

describe("kb_record runs its one payload through kb_upsert, then kb_check changed", () => {
  test("the default deps are kb_upsert's and kb_check's own executors", () => {
    expect(RECORD_DEPS.upsert).toBe(upsertSpec.execute);
    expect(RECORD_DEPS.check).toBe(checkSpec.execute as never);
    const goals: string[] = [];
    const exists = RECORD_DEPS.exists({
      ...CONTEXT,
      prolog: {
        query: async (goal: string) => {
          goals.push(goal);
          return { success: true, bindings: {} };
        },
      },
    } as unknown as OperationContext);
    return exists("REQ-a").then((found) => {
      expect(found).toBe(true);
      expect(goals).toEqual(["once((kb_entity('REQ-a', _, _)))"]);
    });
  });

  test("the default deps read the current requirements and a file's declarations", async () => {
    const goals: string[] = [];
    const current = await RECORD_DEPS.currentRequirements({
      ...CONTEXT,
      prolog: {
        query: async (goal: string) => {
          goals.push(goal);
          return { success: true, bindings: { Ids: "[]" } };
        },
      },
    } as unknown as OperationContext);
    expect(current).toEqual([]);
    expect(goals).toEqual(["findall(R, kb:current_req(R), Ids)"]);
    const declared = await RECORD_DEPS.declarations("src/one.ts", "REQ-x", {
      ...CONTEXT,
      fs: {
        readFile: async () => "export function only() {}\n",
      },
    } as unknown as OperationContext);
    expect(declared.names).toEqual(["only"]);
    expect(declared.resolves("only")).toBe(true);
  });

  test("an id whose requirement file exists is taken, compiled or not", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-record-exists-"));
    try {
      mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
      writeFileSync(
        path.join(root, ".kb", "requirements", "REQ-on-disk.md"),
        "---\nid: REQ-on-disk\n---\n",
      );
      const goals: string[] = [];
      const exists = RECORD_DEPS.exists({
        workspaceRoot: root,
        prolog: {
          query: async (goal: string) => {
            goals.push(goal);
            return { success: false, bindings: {} };
          },
        },
      } as unknown as OperationContext);
      expect(await exists("REQ-on-disk")).toBe(true);
      expect(goals).toEqual([]);
      expect(await exists("REQ-elsewhere")).toBe(false);
      expect(goals).toEqual(["once((kb_entity('REQ-elsewhere', _, _)))"]);
      // A document filed in a subdirectory, under another name, holds its id
      // in its front matter.
      mkdirSync(path.join(root, ".kb", "requirements", "billing"));
      writeFileSync(
        path.join(root, ".kb", "requirements", "billing", "other.md"),
        "---\ntitle: x\nid: 'REQ-other-return-one'\n---\n\nbody\n",
      );
      writeFileSync(
        path.join(root, ".kb", "requirements", "billing", "notes.txt"),
        "id: REQ-not-markdown\n",
      );
      const fresh = RECORD_DEPS.exists({
        workspaceRoot: root,
        prolog: { query: async () => ({ success: false, bindings: {} }) },
      } as unknown as OperationContext);
      expect(await fresh("REQ-other-return-one")).toBe(true);
      expect(await fresh("REQ-not-markdown")).toBe(false);
      expect(authoredRequirementIds(root)).toEqual(
        new Set(["REQ-on-disk", "REQ-other-return-one"]),
      );
      expect(authoredRequirementIds(path.join(root, "missing"))).toEqual(
        new Set(),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a write returns the payload, kb_upsert's result and the verdict", async () => {
    const { deps: fake, calls } = deps();
    const result = await executeRecord(INPUT, CONTEXT, fake);
    expect(calls.asked).toEqual([
      "REQ-keys-rotate-yearly",
      "REQ-keys-rotate-yearly-2",
    ]);
    const payload = {
      type: "req",
      id: "REQ-keys-rotate-yearly-2",
      properties: {
        title: "Keys rotate yearly",
        status: "open",
        firmness: "default",
        origin: { kind: "agent" },
      },
      document: { body: "Keys rotate yearly.\n" },
      why: "Auditors asked for it.",
      implementedBy: [
        { sourceFile: "src/keys.ts", symbol: "rotate" },
        { sourceFile: "src/keys.ts", symbol: "expire" },
        { sourceFile: "src/audit.ts", symbol: "log" },
      ],
    };
    // kb_upsert's schema validation passes it through unchanged.
    expect(calls.upserts).toEqual([payload]);
    // Each file once, in the order the code names them.
    expect(calls.checks).toEqual([
      { changed: true, sourceFiles: ["src/keys.ts", "src/audit.ts"] },
    ]);
    expect(result.structuredContent).toEqual({
      id: "REQ-keys-rotate-yearly-2",
      upsert: payload,
      // The steps are the result's own, once, not also in `written`.
      written: {
        created: 1,
        updated: 0,
        relationships_created: 3,
        warnings: [],
      },
      verdict: VERDICT,
      commitAllowed: false,
      nextActions: [{ operation: "kb_upsert", reason: "scenario" }],
    } as never);
    expect(result.content).toEqual([
      {
        type: "text",
        text: "Recorded REQ-keys-rotate-yearly-2 through kb_upsert.",
      },
      { type: "text", text: "Upserted." },
      { type: "text", text: "✗ refused\ndetail" },
    ]);
  });

  test("a write that needs repair keeps its status; one without steps has none", async () => {
    const { deps: fake } = deps(
      {},
      {
        created: 1,
        updated: 0,
        relationships_created: 0,
        warnings: [],
        status: "committed_with_repairs",
      },
    );
    const result = await executeRecord(
      { ...INPUT, code: [{ file: "src/keys.ts", symbol: "rotate" }] },
      CONTEXT,
      fake,
    );
    expect(result.structuredContent?.status).toBe("committed_with_repairs");
    expect(result.structuredContent?.nextActions).toEqual([]);
    expect(result.structuredContent).not.toHaveProperty("dryRun");
  });

  test("a status-less write carries no status", async () => {
    const { deps: fake } = deps();
    const result = await executeRecord(INPUT, CONTEXT, fake);
    expect(result.structuredContent).not.toHaveProperty("status");
  });

  test("dryRun returns the payload and kb_upsert's dry run, and never checks", async () => {
    const preview = {
      valid: false,
      errors: ["firm needs origin.ref"],
      dryRun: true,
    };
    const { deps: fake, calls } = deps({}, preview);
    const result = await executeRecord(
      { ...INPUT, saidBy: "user", quote: "their words", dryRun: true },
      CONTEXT,
      fake,
    );
    expect(calls.upserts).toHaveLength(1);
    expect(calls.upserts[0]?.dryRun).toBe(true);
    expect(calls.checks).toEqual([]);
    const { dryRun: _dryRun, ...payload } = calls.upserts[0] as UpsertInput;
    expect(result.structuredContent).toEqual({
      id: "REQ-keys-rotate-yearly-2",
      upsert: payload,
      dryRun: true,
      preview,
      valid: false,
      errors: ["firm needs origin.ref"],
      skippedEffects: ["kb-write", "workspace-write"],
    } as never);
    expect(result.content).toEqual([
      {
        type: "text",
        text: `kb_record REQ-keys-rotate-yearly-2 is this kb_upsert payload: ${JSON.stringify(payload)}`,
      },
      { type: "text", text: "Upserted." },
    ]);
  });

  test("a valid dry run without errors says so", async () => {
    const { deps: fake } = deps({}, { valid: true, dryRun: true });
    const result = await executeRecord(
      { ...INPUT, dryRun: true },
      CONTEXT,
      fake,
    );
    expect(result.structuredContent?.valid).toBe(true);
    expect(result.structuredContent).not.toHaveProperty("errors");
    const unset = await executeRecord(
      { ...INPUT, dryRun: true },
      CONTEXT,
      deps({}, { dryRun: true }).deps,
    );
    expect(unset.structuredContent?.valid).toBe(true);
  });

  test("a field it does not take is refused before anything is read", async () => {
    const { deps: fake, calls } = deps();
    await expect(
      executeRecord(
        { ...INPUT, facts: [] } as unknown as RecordInput,
        CONTEXT,
        fake,
      ),
    ).rejects.toBeInstanceOf(KbRejection);
    expect(calls.asked).toEqual([]);
    expect(calls.upserts).toEqual([]);
  });

  test("a payload kb_upsert's schema refuses is refused as kb_upsert would", async () => {
    const { deps: fake, calls } = deps();
    const error = await executeRecord(
      {
        ...INPUT,
        code: [
          { file: "", symbol: "rotate" },
          { file: "", symbol: "expire" },
        ],
      },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(InputError);
    expect((error as InputError).code).toBe("VALIDATION_FAILED");
    expect((error as InputError).message).toContain(
      "kb_upsert refuses the payload kb_record built from this input: ",
    );
    expect((error as InputError).message).toMatch(
      /\/implementedBy\/0\/sourceFile[^;]*; [^;]*\/implementedBy\/1\/sourceFile/,
    );
    expect(calls.upserts).toEqual([]);
  });

  test("a symbol link that fails after the requirement was written is never retryable", async () => {
    const partial = (error: Error) => {
      Object.defineProperty(error, WRITTEN_REQUIREMENT, {
        value: "REQ-keys-rotate-yearly-2",
      });
      return deps({
        upsert: async () => {
          throw error;
        },
      }).deps;
    };
    const run = (error: Error) =>
      executeRecord(INPUT, CONTEXT, partial(error)).catch(
        (caught: unknown) => caught,
      );
    for (const cause of [
      new OperationError("SOURCE_HELD", "held.", true),
      new Error("broken yaml."),
    ]) {
      const error = (await run(cause)) as OperationError;
      expect(error).toBeInstanceOf(OperationError);
      expect(error.retryable).toBe(false);
      expect(error.code).toBe(
        cause instanceof OperationError ? "SOURCE_HELD" : "OPERATION_FAILED",
      );
      expect(error.detail).toEndWith(
        "Do not run kb_record again: it would record REQ-keys-rotate-yearly-2 a second time under a new id.",
      );
      expect(error.cause).toBe(cause);
    }
    // A refusal, a failure already not retryable, and one before any write
    // pass through as they are.
    const refusal = new KbRejection("VALIDATION_FAILED", "no", []);
    expect(await run(refusal)).toBe(refusal);
    const final = new OperationError("SOURCE_HELD", "held.", false);
    expect(await run(final)).toBe(final);
    const before = new OperationError("SOURCE_HELD", "held.", true);
    expect(
      await executeRecord(
        INPUT,
        CONTEXT,
        deps({
          upsert: async () => {
            throw before;
          },
        }).deps,
      ).catch((caught: unknown) => caught),
    ).toBe(before);
  });

  test("a check that fails after the write returns the write and says not to record it again", async () => {
    const { deps: fake, calls } = deps({
      check: async () => {
        throw new Error("no git index");
      },
    });
    const result = await executeRecord(INPUT, CONTEXT, fake);
    const verdictError =
      "REQ-keys-rotate-yearly-2 was written by kb_upsert; kb_check changed:true failed after it: no git index. Do not record the rule again; run kb_check with changed:true for src/keys.ts, src/audit.ts to get the verdict.";
    expect(result.structuredContent).toMatchObject({
      id: "REQ-keys-rotate-yearly-2",
      verdictError,
    });
    expect(result.structuredContent?.verdict).toBeUndefined();
    expect(result.structuredContent?.commitAllowed).toBeUndefined();
    expect(result.content.at(-1)).toEqual({ type: "text", text: verdictError });
    expect(calls.upserts).toHaveLength(1);
    const plain = await executeRecord(
      INPUT,
      CONTEXT,
      deps({
        check: async () => {
          throw "plain";
        },
      }).deps,
    );
    expect(plain.structuredContent?.verdictError).toContain(
      "failed after it: plain.",
    );
  });

  test("code written in another shape records what the canonical input records", async () => {
    const canonical = deps();
    await executeRecord(
      {
        ...INPUT,
        saidBy: "user",
        quote: "their words",
        code: [{ file: "src/one.ts", symbol: "only" }],
      },
      CONTEXT,
      canonical.deps,
    );
    const { deps: fake, calls } = deps();
    const result = await executeRecord(
      {
        statement: INPUT.statement,
        rationale: INPUT.why,
        type: "req",
        title: "Keys",
        tags: ["keys"],
        origin: { kind: "human", ref: "their words" },
        code: "src/one.ts",
      } as unknown as RecordInput,
      CONTEXT,
      fake,
    );
    expect(calls.upserts).toEqual(canonical.calls.upserts);
    expect(calls.declared).toEqual(["src/one.ts for REQ-keys-rotate-yearly-2"]);
    const shown = {
      statement: INPUT.statement,
      why: INPUT.why,
      code: [{ file: "src/one.ts", symbol: "only" }],
      saidBy: "user",
      quote: "their words",
    };
    expect(result.structuredContent?.normalizedInput).toEqual(shown);
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "type, title, tags ignored: Kibi derives it",
      "rationale read as why",
      "code: one entry read as a list of one",
      'code[0]: "src/one.ts" read as {file}',
      "origin.kind human read as saidBy user (a maintainer records the same requirement)",
      "origin.ref read as quote",
      "code[0]: src/one.ts declares only only, so that is the symbol",
    ]);
  });

  test("canonical input shows no normalizedInput and reads no file", async () => {
    const { deps: fake, calls } = deps();
    const result = await executeRecord(INPUT, CONTEXT, fake);
    expect(result.structuredContent).not.toHaveProperty("normalizedInput");
    expect(result.structuredContent).not.toHaveProperty("aliasesApplied");
    expect(calls.declared).toEqual([]);
  });

  test("a dry run of another shape shows the canonical input too", async () => {
    const { deps: fake } = deps({}, { valid: true, dryRun: true });
    const result = await executeRecord(
      {
        ...INPUT,
        code: { file: "src/keys.ts", symbol: "rotate" },
        dryRun: true,
      } as never,
      CONTEXT,
      fake,
    );
    expect(result.structuredContent?.normalizedInput).toMatchObject({
      code: [{ file: "src/keys.ts", symbol: "rotate" }],
    });
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "code: one entry read as a list of one",
    ]);
  });

  test("a file with several declarations is refused with its candidates and a retry that names them", async () => {
    const { deps: fake, calls } = deps();
    const error = (await executeRecord(
      { ...INPUT, code: [{ file: "src/many.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.message).toBe(
      "kb_record code[0] names src/many.ts without a symbol, and it has 2 declarations kb_upsert accepts as an implementedBy link; name the one that implements the rule. Candidates: alpha, beta.",
    );
    expect(error.retry?.operation).toBe("kb_record");
    expect(error.retry?.input).toEqual({
      ...INPUT,
      code: [{ file: "src/many.ts", symbol: "<one of alpha, beta>" }],
    });
    expect(calls.upserts).toEqual([]);
    const none = (await executeRecord(
      { ...INPUT, code: [{ file: "src/none.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(none.message).toBe(
      "kb_record code[0] names src/none.ts without a symbol, and it has no declaration kb_upsert accepts as an implementedBy link.",
    );
    expect((none.retry?.input.code as { symbol: string }[])[0]?.symbol).toBe(
      "<a declaration in that file that implements it>",
    );
  });

  test("a file that cannot be read is refused with a retry that asks for another", async () => {
    const { deps: fake } = deps();
    const error = (await executeRecord(
      { ...INPUT, code: [{ file: "src/missing.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message).toBe("cannot be read");
    expect(error.retry?.input.code).toEqual([
      {
        file: "<a file in the workspace that implements it>",
        symbol: "<the declaration that implements it>",
      },
    ]);
    // Anything else that goes wrong reading the file is not a refusal.
    await expect(
      executeRecord(
        { ...INPUT, code: [{ file: "src/broken.ts" }] },
        CONTEXT,
        fake,
      ),
    ).rejects.toThrow("engine down");
  });

  test("a rule a person stated without their words is refused, with a retry that asks for them", async () => {
    const { deps: fake, calls } = deps();
    for (const saidBy of ["user", "maintainer"] as const) {
      const error = (await executeRecord(
        { ...INPUT, saidBy },
        CONTEXT,
        fake,
      ).catch((failure: unknown) => failure)) as KbRejection;
      expect(error).toBeInstanceOf(KbRejection);
      expect(error.message).toStartWith(
        `kb_record: a rule stated by the ${saidBy} is firm and needs their words as quote`,
      );
      expect(error.issues).toEqual([
        { rule: "record_quote_required", field: "quote" },
      ]);
      expect(error.retry?.input).toEqual({
        ...INPUT,
        saidBy,
        quote: "<the person's words>",
      });
    }
    expect(calls.upserts).toEqual([]);
    expect(calls.asked).toEqual([]);
  });

  test("kb_upsert's refusal of a symbol carries a retry with the file's only declaration or its candidates", async () => {
    const refusal = new KbRejection("VALIDATION_FAILED", "no such symbol", [
      { rule: "implemented_by_unresolved", field: "implementedBy" },
    ]);
    const { deps: fake } = deps({
      upsert: async () => {
        throw refusal;
      },
    });
    const error = (await executeRecord(
      {
        ...INPUT,
        code: [
          { file: "src/one.ts", symbol: "wrong" },
          { file: "src/one.ts", symbol: "only" },
          { file: "src/many.ts", symbol: "gamma" },
        ],
      },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message).toBe("no such symbol");
    expect(error.retry?.input.code).toEqual([
      { file: "src/one.ts", symbol: "only" },
      { file: "src/one.ts", symbol: "only" },
      { file: "src/many.ts", symbol: "<one of alpha, beta>" },
    ]);
    // The refusal as kb_upsert gave it when the declarations cannot be read.
    const unreadable = await executeRecord(
      { ...INPUT, code: [{ file: "src/broken.ts", symbol: "x" }] },
      CONTEXT,
      deps({
        upsert: async () => {
          throw refusal;
        },
      }).deps,
    ).catch((failure: unknown) => failure);
    expect(unreadable).toBe(refusal);
  });

  test("a retry kb_upsert attached is dropped: it is for a payload the caller did not send", async () => {
    const withRetry = new KbRejection("VALIDATION_FAILED", "firm", [], {
      operation: "kb_upsert",
      input: {},
      reason: "r",
    });
    const error = (await executeRecord(
      INPUT,
      CONTEXT,
      deps({
        upsert: async () => {
          throw withRetry;
        },
      }).deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error).not.toBe(withRetry);
    expect(error.message).toBe("firm");
    expect(error.retry).toBeUndefined();
  });

  test("a statement a current requirement already states is returned and nothing is written", async () => {
    const current = [
      { id: "REQ-a", title: "Other rule", semanticText: "Other rule." },
      {
        id: "REQ-keys",
        title: "Keys rotate yearly",
        semanticText: "  keys   ROTATE yearly ",
      },
    ];
    const { deps: fake, calls } = deps({
      currentRequirements: async () => current,
    });
    for (const dryRun of [false, true]) {
      const result = await executeRecord({ ...INPUT, dryRun }, CONTEXT, fake);
      expect(result.structuredContent).toEqual({
        id: "REQ-keys",
        status: "already_recorded",
        preview: {
          id: "REQ-keys",
          title: "Keys rotate yearly",
          statement: "  keys   ROTATE yearly ",
        },
      });
      expect(result.content).toEqual([
        {
          type: "text",
          text: "REQ-keys already records this statement; nothing was written. To link more code to it or change it, use kb_upsert on REQ-keys; to replace it with a different rule, add a supersedes link from the new requirement.",
        },
      ]);
    }
    expect(calls.upserts).toEqual([]);
    expect(calls.checks).toEqual([]);
    expect(calls.asked).toEqual([]);
    // A requirement without semantic text is read by its title; the aliases
    // applied to the call are still reported.
    const byTitle = await executeRecord(
      { ...INPUT, why: undefined, rationale: INPUT.why } as never,
      CONTEXT,
      deps({
        currentRequirements: async () => [
          { id: "REQ-t", title: "Keys rotate yearly.", semanticText: "" },
        ],
      }).deps,
    );
    expect(byTitle.structuredContent).toMatchObject({
      id: "REQ-t",
      status: "already_recorded",
      preview: { statement: "Keys rotate yearly." },
      aliasesApplied: ["rationale read as why"],
    });
  });

  test("a failed read of the current requirements records the rule", async () => {
    const { deps: fake, calls } = deps({
      currentRequirements: async () => {
        throw new Error("engine down");
      },
    });
    await executeRecord(INPUT, CONTEXT, fake);
    expect(calls.upserts).toHaveLength(1);
  });

  test("a blank statement matches no requirement", async () => {
    const { deps: fake, calls } = deps({
      currentRequirements: async () => [
        { id: "REQ-blank", title: "", semanticText: "" },
      ],
    });
    await executeRecord({ ...INPUT, statement: " . " }, CONTEXT, fake);
    expect(calls.upserts).toHaveLength(1);
  });

  test("approvals a write needs are the result's own, once", async () => {
    const approvals = [{ ask: "Approve it?" }];
    const { deps: fake } = deps(
      {},
      {
        created: 1,
        updated: 0,
        relationships_created: 0,
        warnings: [],
        approvalsNeeded: approvals,
        nextActions: [{ operation: "kb_upsert", reason: "scenario" }],
      },
    );
    const result = await executeRecord(INPUT, CONTEXT, fake);
    expect(result.structuredContent?.approvalsNeeded).toEqual(approvals);
    expect(result.structuredContent?.written).not.toHaveProperty(
      "approvalsNeeded",
    );
    expect(result.structuredContent?.written).not.toHaveProperty("nextActions");
  });
});
