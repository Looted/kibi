import { afterEach, describe, expect, spyOn, test } from "bun:test";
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
  IMPLEMENTED_BY_DEPS,
  WRITTEN_REQUIREMENT,
  fileDeclarations,
} from "../../../src/operations/mutation/implemented-by.js";
import {
  RECORD_DEPS,
  type RecordDeps,
  type RecordedRequirement,
  authoredRequirementIds,
  closeReplaced,
  executeRecord,
  recordedDifferences,
  refuseProblems,
} from "../../../src/operations/mutation/record-execute.js";
import type { RecordInput } from "../../../src/operations/mutation/record.js";
import * as supersedeReason from "../../../src/operations/mutation/supersede-reason.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import * as discovery from "../../../src/public/operations/discovery-entities.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_REASON,
} from "../../../src/public/operations/input-recovery.js";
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

/** A current requirement that records everything INPUT carries. */
const RECORDED: RecordedRequirement = {
  firmness: "default",
  originKind: "agent",
  why: INPUT.why,
  restsOn: [],
  code: INPUT.code as { file: string; symbol: string }[],
  tests: [],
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
      recorded: async () => RECORDED,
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

  test("the verdict is asked for the files as workspace-relative paths, however the call spelled them", async () => {
    const { deps: fake, calls } = deps();
    await executeRecord(
      {
        ...INPUT,
        code: [
          { file: "./src/keys.ts", symbol: "rotate" },
          { file: "src\\keys.ts", symbol: "expire" },
          { file: "/kibi-record-none/src/audit.ts", symbol: "log" },
          { file: "../elsewhere.ts", symbol: "log" },
        ],
      },
      CONTEXT,
      fake,
    );
    expect(calls.checks).toEqual([
      {
        changed: true,
        sourceFiles: ["src/keys.ts", "src/audit.ts", "../elsewhere.ts"],
      },
    ]);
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

  test("a replaced requirement is closed after the write, the old origin kept", async () => {
    const { deps: fake, calls } = deps();
    const result = await executeRecord(
      { ...INPUT, supersedes: ["REQ-keys-old"] },
      CONTEXT,
      fake,
    );
    expect(calls.upserts.at(-1)).toEqual({
      type: "req",
      id: "REQ-keys-old",
      properties: { status: "closed" },
    });
    expect(
      (result.structuredContent as unknown as { nextActions: unknown[] })
        .nextActions,
    ).toEqual([{ operation: "kb_upsert", reason: "scenario" }]);
  });

  test("closing a firm requirement retries with the person's words when they were given", async () => {
    const { deps: base, calls } = deps();
    let refused = false;
    const fake: RecordDeps = {
      ...base,
      upsert: async (input: UpsertInput, context: OperationContext) => {
        if (input.id === "REQ-keys-old" && !refused) {
          refused = true;
          throw new KbRejection("FIRM_DECISION_LOCKED", "firm\nsecond line");
        }
        return base.upsert(input, context);
      },
    };
    await executeRecord(
      {
        ...INPUT,
        saidBy: "user",
        quote: "end it",
        supersedes: ["REQ-keys-old"],
      },
      CONTEXT,
      fake,
    );
    expect(calls.upserts.at(-1)).toEqual({
      type: "req",
      id: "REQ-keys-old",
      properties: {
        status: "closed",
        origin: { kind: "human", ref: "end it" },
      },
    });
  });

  test("a close that is refused becomes the next step, asking for the person's words", async () => {
    const { deps: base } = deps();
    const fake: RecordDeps = {
      ...base,
      upsert: async (input: UpsertInput, context: OperationContext) => {
        if (input.id === "REQ-keys-old")
          throw new KbRejection("FIRM_DECISION_LOCKED", "firm\nsecond line");
        return base.upsert(input, context);
      },
    };
    const result = await executeRecord(
      { ...INPUT, supersedes: ["REQ-keys-old"] },
      CONTEXT,
      fake,
    );
    const steps = (
      result.structuredContent as unknown as { nextActions: unknown[] }
    ).nextActions;
    expect(steps).toHaveLength(2);
    expect(steps[1]).toMatchObject({
      operation: "kb_upsert",
      required: true,
      input: {
        type: "req",
        id: "REQ-keys-old",
        properties: {
          status: "closed",
          origin: {
            kind: "human",
            ref: "<the person's words that end REQ-keys-old>",
          },
        },
      },
    });
    expect(JSON.stringify(steps[1])).toContain(
      "REQ-keys-old is replaced but stays open: firm",
    );
  });

  test("a failure of the close that is not a refusal is not hidden", async () => {
    const { deps: base } = deps();
    const fake: RecordDeps = {
      ...base,
      upsert: async (input: UpsertInput, context: OperationContext) => {
        if (input.id === "REQ-keys-old") throw new Error("engine down");
        return base.upsert(input, context);
      },
    };
    await expect(
      executeRecord({ ...INPUT, supersedes: ["REQ-keys-old"] }, CONTEXT, fake),
    ).rejects.toThrow("engine down");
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

  test("the id and title come from the title the caller passes", async () => {
    const { deps: fake, calls } = deps();
    await executeRecord(
      { ...INPUT, title: " Yearly key rotation " },
      CONTEXT,
      fake,
    );
    expect(calls.upserts[0]?.id).toBe("REQ-yearly-key-rotation");
    expect(calls.upserts[0]?.properties.title).toBe("Yearly key rotation");
  });

  test("a dry run warns about a title over 100 characters and asks for a short one", async () => {
    const title = `Rotation ${"of keys ".repeat(13)}`.trim();
    const result = await executeRecord(
      { ...INPUT, title, dryRun: true },
      CONTEXT,
      deps({}, { valid: true, dryRun: true }).deps,
    );
    const warning = result.structuredContent?.warnings?.[0] ?? "";
    expect(result.structuredContent?.warnings).toHaveLength(1);
    expect(warning).toContain(
      `is ${title.length} characters, over 100. Pass a short title`,
    );
    expect(result.content[1]).toEqual({ type: "text", text: warning });
    const short = await executeRecord(
      { ...INPUT, dryRun: true },
      CONTEXT,
      deps({}, { valid: true, dryRun: true }).deps,
    );
    expect(short.structuredContent).not.toHaveProperty("warnings");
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
      expect(error.detail).toBe(
        `${cause instanceof OperationError ? "held." : "broken yaml."} Do not run kb_record again: it would record REQ-keys-rotate-yearly-2 a second time under a new id.`,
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
    expect(result.content[0]).toEqual({
      type: "text",
      text: "Recorded REQ-keys-rotate-yearly-2 through kb_upsert.",
    });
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
        tags: ["keys"],
        origin: { kind: "human", ref: "their words" },
        code: "src/one.ts#only",
      } as unknown as RecordInput,
      CONTEXT,
      fake,
    );
    expect(calls.upserts).toEqual(canonical.calls.upserts);
    expect(calls.declared).toEqual([]);
    const shown = {
      statement: INPUT.statement,
      why: INPUT.why,
      code: [{ file: "src/one.ts", symbol: "only" }],
      saidBy: "user",
      quote: "their words",
    };
    expect(result.structuredContent?.normalizedInput).toEqual(shown);
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "type, tags ignored: Kibi derives it",
      "rationale read as why",
      "code: one entry read as a list of one",
      'code[0]: "src/one.ts#only" read as {file, symbol}',
      "origin.kind human read as saidBy user (a maintainer records the same requirement)",
      "origin.ref read as quote",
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

  test("a code entry that names only a file is refused with the file's declarations, even when it has one", async () => {
    const { deps: fake, calls } = deps();
    const error = (await executeRecord(
      { ...INPUT, code: [{ file: "src/many.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.message).toBe(
      "kb_record code[0] names src/many.ts without a symbol, and kb_record never picks the declaration for you. Declarations kb_upsert accepts as an implementedBy link: alpha, beta; name the one that implements the rule.",
    );
    expect(error.issues).toEqual([
      { rule: "record_code_symbol_required", field: "code" },
    ]);
    expect(error.retry?.operation).toBe("kb_record");
    expect(error.retry?.input).toEqual({
      ...INPUT,
      code: [{ file: "src/many.ts", symbol: "<one of alpha, beta>" }],
    });
    expect(calls.upserts).toEqual([]);
    const one = (await executeRecord(
      { ...INPUT, code: [{ file: "src/one.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(one.retry?.input.code).toEqual([
      { file: "src/one.ts", symbol: "<one of only>" },
    ]);
    expect(calls.upserts).toEqual([]);
    const none = (await executeRecord(
      { ...INPUT, code: [{ file: "src/none.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(none.message).toBe(
      "kb_record code[0] names src/none.ts without a symbol, and kb_record never picks the declaration for you. The file has no declaration kb_upsert accepts as an implementedBy link; name the one that implements the rule.",
    );
    expect((none.retry?.input.code as { symbol: string }[])[0]?.symbol).toBe(
      "<a declaration in that file that implements it>",
    );
  });

  test("a bare path and a path with a line suffix are refused the same way", async () => {
    const { deps: fake, calls } = deps();
    for (const code of ["src/one.ts", "src/one.ts:42", "src/one.ts#L7"]) {
      const error = (await executeRecord(
        { ...INPUT, code } as never,
        CONTEXT,
        fake,
      ).catch((failure: unknown) => failure)) as KbRejection;
      expect(error.retry?.input.code).toEqual([
        { file: "src/one.ts", symbol: "<one of only>" },
      ]);
    }
    expect(calls.upserts).toEqual([]);
  });

  test("every failing field is listed in one refusal with one retry", async () => {
    const { deps: fake } = deps();
    const error = (await executeRecord(
      {
        ...INPUT,
        saidBy: "user",
        code: [
          { file: "src/many.ts" },
          { file: "src/keys.ts", symbol: "rotate" },
          { file: "src/one.ts" },
        ],
      },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message.split("\n")).toHaveLength(3);
    expect(error.issues.map((issue) => issue.field)).toEqual([
      "quote",
      "code",
      "code",
    ]);
    expect(error.retry?.input).toEqual({
      ...INPUT,
      saidBy: "user",
      quote: "<the person's words>",
      code: [
        { file: "src/many.ts", symbol: "<one of alpha, beta>" },
        { file: "src/keys.ts", symbol: "rotate" },
        { file: "src/one.ts", symbol: "<one of only>" },
      ],
    });
  });

  test("a file that cannot be read is refused with a retry that asks for another", async () => {
    const { deps: fake } = deps();
    const error = (await executeRecord(
      { ...INPUT, code: [{ file: "src/missing.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message).toBe(
      'cannot be read\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): code[0].file = "src/missing.ts".',
    );
    expect(error.issues).toEqual([
      { rule: "implemented_by_unresolved", field: "implementedBy" },
    ]);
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

  test("kb_upsert's refusal of a symbol carries a retry that lists the file's declarations", async () => {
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
    expect(error.message).toBe(
      'no such symbol\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): code[0].symbol = "wrong"; code[2].symbol = "gamma".',
    );
    expect(error.retry?.input.code).toEqual([
      { file: "src/one.ts", symbol: "<one of only>" },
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

  describe("a duplicate that carries more than the requirement records", () => {
    const current = [
      { id: "REQ-keys", title: "Keys rotate", semanticText: INPUT.statement },
    ];
    const duplicate = async (
      input: Record<string, unknown>,
      recorded: Partial<RecordedRequirement> = {},
    ) => {
      const { deps: fake, calls } = deps({
        currentRequirements: async () => current,
        recorded: async () => ({ ...RECORDED, ...recorded }),
      });
      const result = await executeRecord(
        { ...INPUT, ...input } as never,
        CONTEXT,
        fake,
      );
      // Whatever differs, nothing is written and the requirement is returned.
      expect(calls.upserts).toEqual([]);
      expect(calls.checks).toEqual([]);
      expect(result.structuredContent).toMatchObject({
        id: "REQ-keys",
        status: "already_recorded",
      });
      return result;
    };

    test("a human saidBy and quote on an agent requirement is not recorded, and is a question for the person", async () => {
      const result = await duplicate({ saidBy: "user", quote: "their words" });
      const data = result.structuredContent as Record<string, unknown>;
      expect(data.notRecorded).toEqual([
        "saidBy user: REQ-keys is recorded as default, origin agent",
        "quote: REQ-keys has no origin.ref, so the quoted words are not recorded",
      ]);
      expect(data.nextActions).toBeUndefined();
      expect(data.approvalsNeeded).toEqual([
        {
          kind: "firm_change",
          about: "REQ-keys",
          ask: expect.stringContaining("Ask the person whether it is firm now"),
        },
      ]);
      expect(result.content[0]?.text).toContain(
        "Not recorded: saidBy user: REQ-keys is recorded as default, origin agent; quote:",
      );
    });

    test("another origin.ref on a firm human requirement is not recorded", async () => {
      const result = await duplicate(
        { saidBy: "maintainer", quote: " Their  WORDS " },
        { firmness: "firm", originKind: "human", originRef: "other words" },
      );
      expect(
        (result.structuredContent as Record<string, unknown>).notRecorded,
      ).toEqual([
        "quote: REQ-keys has another origin.ref, so the quoted words are not recorded",
      ]);
      const same = await duplicate(
        { saidBy: "maintainer", quote: "their words" },
        { firmness: "firm", originKind: "human", originRef: "Their  words" },
      );
      expect(same.structuredContent).not.toHaveProperty("notRecorded");
    });

    test("another title for the same statement is listed with the kb_upsert that records it", async () => {
      const result = await duplicate({ title: " Yearly keys " });
      const data = result.structuredContent as Record<string, unknown>;
      expect(data.notRecorded).toEqual([
        `title: REQ-keys is titled "Keys rotate"`,
      ]);
      expect(data.approvalsNeeded).toBeUndefined();
      expect(data.nextActions).toEqual([
        expect.objectContaining({
          operation: "kb_upsert",
          input: {
            type: "req",
            id: "REQ-keys",
            properties: { title: "Yearly keys" },
          },
        }),
      ]);
      const same = await duplicate({
        title: "  keys ROTATE ",
      });
      expect(same.structuredContent).not.toHaveProperty("notRecorded");
    });

    test("another reason, an assumption, unlinked code and a test are listed, with the kb_upsert that records them", async () => {
      const result = await duplicate(
        {
          why: "Another reason.",
          restsOn: ["keys are few", "Keys Rotate"],
          test: "TEST-keys",
          code: [
            { file: "src/keys.ts", symbol: "rotate" },
            { file: "src/new.ts", symbol: "added" },
            { file: "src/bare.ts" },
          ],
        },
        { restsOn: ["keys rotate"] },
      );
      const data = result.structuredContent as Record<string, unknown>;
      expect(data.notRecorded).toEqual([
        "why: REQ-keys records another reason",
        'restsOn: "keys are few" not recorded',
        "code: src/new.ts#added is not linked to REQ-keys",
        "code: src/bare.ts is not linked to REQ-keys",
        "test: TEST-keys does not verify REQ-keys",
      ]);
      expect(data.approvalsNeeded).toBeUndefined();
      expect(data.nextActions).toEqual([
        {
          operation: "kb_upsert",
          required: false,
          reason: expect.stringContaining("see notRecorded"),
          input: {
            type: "req",
            id: "REQ-keys",
            properties: {},
            why: "Another reason.",
            implementedBy: [
              {
                sourceFile: "src/new.ts",
                symbol: "added",
                coveredBy: ["TEST-keys"],
              },
            ],
            relationships: [
              { type: "verified_by", from: "REQ-keys", to: "TEST-keys" },
            ],
          },
        },
      ]);
    });

    test("an unlinked declaration without a test is offered as a link with no test", async () => {
      const result = await duplicate({
        code: [{ file: "src/new.ts", symbol: "added" }],
        test: undefined,
      });
      expect(result.structuredContent?.nextActions).toEqual([
        {
          operation: "kb_upsert",
          required: false,
          reason: expect.stringContaining("see notRecorded"),
          input: {
            type: "req",
            id: "REQ-keys",
            properties: {},
            implementedBy: [{ sourceFile: "src/new.ts", symbol: "added" }],
          },
        },
      ]);
    });

    test("a reason that matches, a linked file entry and a recorded test are no difference", async () => {
      const result = await duplicate(
        {
          why: "  AUDITORS asked   for it. ",
          test: "TEST-keys",
          code: [{ file: "src/keys.ts" }],
        },
        { tests: ["TEST-keys"] },
      );
      expect(result.structuredContent).not.toHaveProperty("notRecorded");
      expect(result.structuredContent).not.toHaveProperty("nextActions");
    });

    test("a requirement whose record cannot be read lists everything as not recorded", async () => {
      const { deps: fake } = deps({
        currentRequirements: async () => current,
        recorded: async () => {
          throw new Error("engine down");
        },
      });
      const result = await executeRecord(
        { ...INPUT, restsOn: ["keys are few"], test: "TEST-keys" },
        CONTEXT,
        fake,
      );
      expect(
        (result.structuredContent as Record<string, unknown>).notRecorded,
      ).toEqual([
        "why: REQ-keys records no reason",
        'restsOn: "keys are few" not recorded',
        "code: src/keys.ts#rotate is not linked to REQ-keys",
        "code: src/keys.ts#expire is not linked to REQ-keys",
        "code: src/audit.ts#log is not linked to REQ-keys",
        "test: TEST-keys does not verify REQ-keys",
      ]);
    });
  });

  test("the default recorded read gathers firmness, origin, reason, links and tests", async () => {
    const queries: string[] = [];
    const prolog = {
      query: async (goal: string) => {
        queries.push(goal);
        return { success: true, bindings: { Ids: "['TEST-a','TEST-b']" } };
      },
    };
    const recorded = await RECORD_DEPS.recorded("REQ-x", {
      ...CONTEXT,
      prolog,
    } as unknown as OperationContext);
    expect(recorded.tests).toEqual(["TEST-a", "TEST-b"]);
    expect(queries.some((goal) => goal.includes("verified_by"))).toBe(true);
    const failing = await RECORD_DEPS.recorded("REQ-x", {
      ...CONTEXT,
      prolog: {
        query: async (goal: string) =>
          goal.includes("verified_by")
            ? { success: false, error: "x" }
            : { success: true, bindings: { Results: "[]" } },
      },
    } as unknown as OperationContext);
    expect(failing).toEqual({ restsOn: [], code: [], tests: [] });
    const unbound = await RECORD_DEPS.recorded("REQ-x", {
      ...CONTEXT,
      prolog: {
        query: async (goal: string) =>
          goal.includes("verified_by")
            ? { success: true, bindings: {} }
            : { success: true, bindings: { Results: "[]" } },
      },
    } as unknown as OperationContext);
    expect(unbound.tests).toEqual([]);
  });

  test("the default recorded read parses the stored origin, reason, links and rests-on", async () => {
    const stored = JSON.stringify({ kind: "human", ref: "their words" });
    const prolog = {
      query: async (goal: string) => {
        if (goal.includes("kb_relationship(implements"))
          return {
            success: true,
            bindings: { Ids: "['SYM-a','SYM-b','SYM-c','SYM-d']" },
          };
        if (goal.includes("kb_relationship(verified_by"))
          return { success: true, bindings: { Ids: "['TEST-a']" } };
        if (goal.includes("kb_entity('SYM-a', 'symbol'"))
          return {
            success: true,
            bindings: {
              Results: `[['SYM-a',symbol,[title="rotate",sourceFile="src/keys.ts"]]]`,
            },
          };
        // A symbol with no title or file is not a recorded link.
        if (goal.includes("kb_entity('SYM-b', 'symbol'"))
          return {
            success: true,
            bindings: { Results: `[['SYM-b',symbol,[title="bare"]]]` },
          };
        if (goal.includes("kb_entity('SYM-d', 'symbol'"))
          return {
            success: true,
            bindings: {
              Results: `[['SYM-d',symbol,[sourceFile="src/untitled.ts"]]]`,
            },
          };
        if (goal.includes("kb_entity('SYM-c', 'symbol'"))
          return { success: true, bindings: { Results: "[]" } };
        if (goal.includes("kb_entity('REQ-x', 'req'"))
          return {
            success: true,
            bindings: {
              Results: `[['REQ-x',req,[firmness=firm,rationale="Because.",origin=${JSON.stringify(stored)},rests_on=["keys are few"]]]]`,
            },
          };
        return { success: true, bindings: { Results: "[]" } };
      },
    };
    expect(
      await RECORD_DEPS.recorded("REQ-x", {
        ...CONTEXT,
        prolog,
      } as unknown as OperationContext),
    ).toEqual({
      firmness: "firm",
      originKind: "human",
      originRef: "their words",
      why: "Because.",
      restsOn: ["keys are few"],
      code: [{ file: "src/keys.ts", symbol: "rotate" }],
      tests: ["TEST-a"],
    });
  });

  test("a file whose declarations cannot be read is refused with the symbol rule when the refusal names no issue", async () => {
    const { deps: fake } = deps({
      declarations: async () => {
        throw new KbRejection("VALIDATION_FAILED", "cannot be read");
      },
    });
    const error = (await executeRecord(
      { ...INPUT, code: [{ file: "src/unreadable.ts" }] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.issues).toEqual([
      { rule: "record_code_symbol_required", field: "code" },
    ]);
    expect(error.retry?.input.code).toEqual([
      {
        file: "<a file in the workspace that implements it>",
        symbol: "<the declaration that implements it>",
      },
    ]);
  });

  test("a stored value that is not text is not read as text, and an assumption that is not text is dropped", async () => {
    const prolog = {
      query: async (goal: string) =>
        goal.includes("kb_entity('REQ-y', 'req'")
          ? {
              success: true,
              bindings: {
                Results:
                  "[['REQ-y',req,[firmness=[a,b],rationale=[c],rests_on=[\"only text\",[nested]]]]]",
              },
            }
          : { success: true, bindings: { Results: "[]", Ids: "[]" } },
    };
    const recorded = await RECORD_DEPS.recorded("REQ-y", {
      ...CONTEXT,
      prolog,
    } as unknown as OperationContext);
    expect(recorded.firmness).toBeUndefined();
    expect(recorded.why).toBeUndefined();
    expect(recorded.restsOn).toEqual(["only text"]);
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

  test("each next action is listed once", async () => {
    const step = { operation: "kb_upsert", reason: "scenario", required: true };
    const { deps: fake } = deps(
      {},
      {
        created: 1,
        updated: 0,
        relationships_created: 0,
        warnings: [],
        nextActions: [
          step,
          { ...step, reason: "test" },
          { ...step },
          { ...step, reason: "test" },
        ],
      },
    );
    const result = await executeRecord(INPUT, CONTEXT, fake);
    expect(result.structuredContent?.nextActions).toEqual([
      step,
      { ...step, reason: "test" },
    ]);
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

describe("what a call carries that a requirement does not record", () => {
  const HELD = {
    firmness: "firm",
    originKind: "human",
    originRef: "Keys Rotate, said the owner",
    why: "Auditors asked for it.",
    restsOn: ["keys are few", "rotation is cheap"],
    code: [{ file: "src/keys.ts", symbol: "rotate" }],
    tests: ["TEST-keys"],
  };
  const CALL: RecordInput = {
    statement: "Keys must rotate.",
    why: "  AUDITORS asked   for it.",
    saidBy: "user",
    quote: "keys  rotate, SAID the owner",
    restsOn: ["Rotation is   cheap"],
    code: [{ file: "src/keys.ts" }],
    test: "TEST-keys",
  } as RecordInput;
  const differences = (
    call: Partial<RecordInput>,
    held: Partial<typeof HELD & { title: string }> = {},
  ) => recordedDifferences({ ...HELD, ...held }, { ...CALL, ...call }, "REQ-k");

  test("a call that carries nothing more is no difference", () => {
    expect(differences({})).toEqual({
      notRecorded: [],
      upsert: undefined,
      approval: undefined,
    });
  });

  test("a requirement with no firmness or origin is a default agent's", () => {
    const held = { firmness: undefined, originKind: undefined };
    expect(differences({ saidBy: "agent", quote: undefined }, held)).toEqual({
      notRecorded: [],
      upsert: undefined,
      approval: undefined,
    });
    expect(differences({ quote: undefined }, held).notRecorded).toEqual([
      "saidBy user: REQ-k is recorded as default, origin agent",
    ]);
  });

  test("a different firmness or a different origin alone is a difference", () => {
    expect(differences({}, { firmness: "default" }).notRecorded).toEqual([
      "saidBy user: REQ-k is recorded as default, origin human",
    ]);
    expect(differences({}, { originKind: "agent" }).notRecorded).toEqual([
      "saidBy user: REQ-k is recorded as firm, origin agent",
    ]);
  });

  test("another title on a firm rule is the person's to decide, never an upsert", () => {
    const titled = { title: "Keys rotate" };
    const alone = differences({ title: "Yearly keys" }, titled);
    expect(alone.notRecorded).toEqual(['title: REQ-k is titled "Keys rotate"']);
    expect(alone.upsert).toBeUndefined();
    expect(alone.approval).toEqual({
      kind: "firm_change",
      about: "REQ-k",
      ask: 'REQ-k is firm and titled "Keys rotate"; the call passes the title "Yearly keys". Ask the person whether to retitle it; if so, send the title with their words as origin.ref.',
    });
    const both = differences(
      { title: "Yearly keys" },
      { ...titled, originKind: "agent" },
    );
    expect(both.approval?.ask).toStartWith("REQ-k is recorded as firm");
    expect(both.approval?.ask).toContain('REQ-k is firm and titled "Keys');
    expect(differences({ title: "Yearly keys" }).notRecorded).toEqual([]);
  });

  test("only a human's call asks the person about the change", () => {
    expect(differences({}, { firmness: "default" }).approval).toEqual({
      kind: "firm_change",
      about: "REQ-k",
      ask: "REQ-k is recorded as default (origin human) and the call says the user stated it. Ask the person whether it is firm now; if so, record it with their words as origin.ref.",
    });
    const agent = differences(
      { saidBy: "agent", quote: undefined },
      { firmness: "default", originKind: "agent" },
    );
    expect(agent.approval).toBeUndefined();
    const stated = differences({ saidBy: "agent", quote: undefined });
    expect(stated.notRecorded).toEqual([
      "saidBy agent: REQ-k is recorded as firm, origin human",
    ]);
    expect(stated.approval).toBeUndefined();
  });

  test("words are compared as said, not as spaced or cased", () => {
    expect(
      differences({ quote: "Keys rotate, said the OWNER" }).notRecorded,
    ).toEqual([]);
    expect(
      differences({ quote: "keysrotate, said the owner" }).notRecorded,
    ).toEqual([
      "quote: REQ-k has another origin.ref, so the quoted words are not recorded",
    ]);
    expect(differences({ quote: "Keys rotate" }).notRecorded).toEqual([
      "quote: REQ-k has another origin.ref, so the quoted words are not recorded",
    ]);
    expect(differences({}, { originRef: undefined }).notRecorded).toEqual([
      "quote: REQ-k has no origin.ref, so the quoted words are not recorded",
    ]);
    expect(
      differences({ quote: undefined }, { originRef: "other words" })
        .notRecorded,
    ).toEqual([]);
  });

  test("a reason that differs, or is not recorded, is a difference", () => {
    expect(differences({ why: "Another." }).notRecorded).toEqual([
      "why: REQ-k records another reason",
    ]);
    expect(differences({}, { why: undefined }).notRecorded).toEqual([
      "why: REQ-k records no reason",
    ]);
    expect(differences({ why: "Another." }).upsert).toEqual({
      type: "req",
      id: "REQ-k",
      properties: {},
      why: "Another.",
    });
  });

  test("each assumption not recorded is listed, whichever the requirement rests on", () => {
    expect(differences({ restsOn: ["rotation is cheap"] }).notRecorded).toEqual(
      [],
    );
    expect(
      differences({ restsOn: ["a new one", "keys are few", "another"] })
        .notRecorded,
    ).toEqual(['restsOn: "a new one", "another" not recorded']);
    expect(differences({ restsOn: undefined }).notRecorded).toEqual([]);
  });

  test("a declaration is linked by its file and symbol; a bare file is linked by the file", () => {
    expect(
      differences({ code: [{ file: "src/keys.ts", symbol: "rotate" }] })
        .notRecorded,
    ).toEqual([]);
    expect(
      differences({ code: [{ file: "src/keys.ts", symbol: "revoke" }] })
        .notRecorded,
    ).toEqual(["code: src/keys.ts#revoke is not linked to REQ-k"]);
    expect(
      differences({ code: [{ file: "src/other.ts", symbol: "rotate" }] })
        .notRecorded,
    ).toEqual(["code: src/other.ts#rotate is not linked to REQ-k"]);
    const bare = differences({ code: [{ file: "src/other.ts" }] });
    expect(bare.notRecorded).toEqual([
      "code: src/other.ts is not linked to REQ-k",
    ]);
    expect(bare.upsert).toBeUndefined();
  });

  test("a test that does not verify the requirement is a difference and a link to add", () => {
    expect(differences({ test: undefined }).notRecorded).toEqual([]);
    const result = differences({ test: "TEST-new" });
    expect(result.notRecorded).toEqual([
      "test: TEST-new does not verify REQ-k",
    ]);
    expect(result.upsert).toEqual({
      type: "req",
      id: "REQ-k",
      properties: {},
      relationships: [{ type: "verified_by", from: "REQ-k", to: "TEST-new" }],
    });
  });

  test("a declaration and a test are offered together, the test covering the declaration", () => {
    expect(
      differences({
        code: [{ file: "src/keys.ts", symbol: "revoke" }],
        test: "TEST-new",
      }).upsert,
    ).toEqual({
      type: "req",
      id: "REQ-k",
      properties: {},
      implementedBy: [
        {
          sourceFile: "src/keys.ts",
          symbol: "revoke",
          coveredBy: ["TEST-new"],
        },
      ],
      relationships: [{ type: "verified_by", from: "REQ-k", to: "TEST-new" }],
    });
  });
});

describe("one refusal for every problem", () => {
  const issue = { rule: "r", field: "f" };
  const problem = (message: string, extra: Record<string, unknown> = {}) => ({
    message,
    issue,
    fix: (input: Record<string, unknown>) => ({ ...input, [message]: true }),
    ...extra,
  });

  test("no problem is no refusal", () => {
    expect(() => refuseProblems([], {})).not.toThrow();
  });

  test("the first problem's code, every message, and one retry with every fix", () => {
    const error = (() => {
      try {
        refuseProblems(
          [
            problem("one", { code: "ENTITY_VALIDATION_FAILED" }),
            problem("two"),
          ],
          { statement: "s" },
        );
      } catch (failure) {
        return failure as KbRejection;
      }
      throw new Error("expected a refusal");
    })();
    expect(error.code).toBe("ENTITY_VALIDATION_FAILED");
    expect(error.message).toBe("one\ntwo");
    expect(error.issues).toEqual([issue, issue]);
    expect(error.retry?.input).toEqual({
      statement: "s",
      one: true,
      two: true,
    });
  });

  test("a problem with no code of its own is a validation failure", () => {
    const error = (() => {
      try {
        refuseProblems([problem("one")], {});
      } catch (failure) {
        return failure as KbRejection;
      }
      throw new Error("expected a refusal");
    })();
    expect(error.code).toBe("VALIDATION_FAILED");
  });
});

describe("the ids authored requirement documents declare", () => {
  const withRoot =
    (
      body: (
        root: string,
        write: (rel: string, text: string) => void,
      ) => void | Promise<void>,
    ) =>
    async () => {
      const root = mkdtempSync(path.join(os.tmpdir(), "kibi-record-authored-"));
      const write = (rel: string, text: string) => {
        mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        writeFileSync(path.join(root, rel), text);
      };
      try {
        await body(root, write);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    };

  test(
    "reads the id of the front matter's own id line in Markdown documents under .kb/requirements only",
    withRoot((root, write) => {
      write(".kb/requirements/a.md", "---\nid: REQ-a\n---\n");
      write(".kb/requirements/deep/er/b.md", "---\r\nid:REQ-b\r\n---\r\n");
      write(".kb/requirements/c.md", '---\ntitle: t\nid: "REQ-c"  \n---\n');
      // Other places, other extensions and other keys declare nothing.
      write(".kb/scenarios/s.md", "---\nid: REQ-scenario-dir\n---\n");
      write(".kb/requirements/n.txt", "---\nid: REQ-text\n---\n");
      write(".kb/requirements/uuid.md", "---\nuuid: REQ-uuid\n---\n");
      write(".kb/requirements/late.md", "intro\n---\nid: REQ-late\n---\n");
      write(".kb/requirements/body.md", "---\ntitle: t\n---\nid: REQ-body\n");
      write(".kb/requirements/extra.md", "---\nid: REQ-x extra\n---\n");
      write(".kb/requirements/none.md", "no front matter at all\n");
      write(".kb/requirements/empty.md", "---\ntitle: no id\n---\n");
      mkdirSync(path.join(root, ".kb", "requirements", "dir.md"));
      expect(authoredRequirementIds(root)).toEqual(
        new Set(["REQ-a", "REQ-b", "REQ-c"]),
      );
    }),
  );

  test(
    "an id is taken when its requirement file exists even without front matter",
    withRoot(async (root, write) => {
      write(".kb/requirements/REQ-bare.md", "no front matter\n");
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
      expect(await exists("REQ-bare")).toBe(true);
      expect(goals).toEqual([]);
    }),
  );
});

describe("closing the requirements a record replaces", () => {
  const refusal = () => new KbRejection("FIRM_DECISION_LOCKED", "firm\nmore");
  const close = async (
    input: Parameters<typeof closeReplaced>[0],
    upsert: (input: UpsertInput) => Promise<never>,
  ) => {
    const sent: UpsertInput[] = [];
    const steps = await closeReplaced(input, CONTEXT, {
      upsert: async (payload) => {
        sent.push(payload);
        return upsert(payload);
      },
    });
    return { sent, steps };
  };
  const fail = async (_input: UpsertInput): Promise<never> => {
    throw refusal();
  };

  test("retries with the person's words only when a person said the rule and quoted them", async () => {
    for (const input of [
      { supersedes: ["REQ-old"], saidBy: "agent" as const, quote: "words" },
      { supersedes: ["REQ-old"], saidBy: "user" as const },
    ]) {
      const { sent, steps } = await close(input, fail);
      expect(sent).toHaveLength(1);
      expect(steps).toHaveLength(1);
    }
    const retried = await close(
      { supersedes: ["REQ-old"], saidBy: "user", quote: "end it" },
      fail,
    );
    expect(retried.sent).toHaveLength(2);
    expect(retried.steps).toHaveLength(1);
  });

  test("a failure that is not a refusal is raised without a retry, with or without the person's words", async () => {
    for (const quote of ["end it", undefined]) {
      const sent: UpsertInput[] = [];
      await expect(
        closeReplaced(
          { supersedes: ["REQ-old"], saidBy: "user", quote },
          CONTEXT,
          {
            upsert: async (payload) => {
              sent.push(payload);
              throw new Error("engine down");
            },
          },
        ),
      ).rejects.toThrow("engine down");
      expect(sent).toHaveLength(1);
    }
  });
});

describe("a refusal of a replaced reason", () => {
  const restore: { mockRestore: () => void }[] = [];
  afterEach(() => {
    for (const spy of restore.splice(0)) spy.mockRestore();
  });
  const reasonRefusal = () =>
    new KbRejection("VALIDATION_FAILED", "reason dropped", [
      supersedeReason.SUPERSEDE_REASON_ISSUE,
    ]);
  const refused = (error: KbRejection) =>
    executeRecord(
      { ...INPUT, supersedes: ["REQ-keys-old"] },
      CONTEXT,
      deps({
        upsert: async () => {
          throw error;
        },
      }).deps,
    ).catch((caught: unknown) => caught) as Promise<KbRejection>;

  test("carries the earlier reasons onto the why of the kb_record retry", async () => {
    const seen: unknown[][] = [];
    restore.push(
      spyOn(supersedeReason, "supersedeReasons").mockImplementation(
        async (...args: unknown[]) => {
          seen.push(args);
          return {
            reason: "Auditors asked for it.",
            gaps: [{ id: "REQ-keys-old", reason: "Keys leaked once." }],
            dropped: [],
          };
        },
      ),
    );
    const error = await refused(reasonRefusal());
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.message).toBe("reason dropped");
    expect(error.retry?.operation).toBe("kb_record");
    const why = (error.retry?.input as { why: string }).why;
    expect(why).toContain("Auditors asked for it.");
    expect(why).toContain("Keys leaked once.");
    expect(error.retry?.input).toMatchObject({
      statement: INPUT.statement,
      supersedes: ["REQ-keys-old"],
    });
    // The reasons are read for the payload sent, in this workspace.
    expect(seen).toHaveLength(1);
    expect((seen[0]?.[0] as UpsertInput).id).toBe("REQ-keys-rotate-yearly-2");
    expect(seen[0]?.[1]).toEqual({
      prolog: CONTEXT.prolog,
      workspaceRoot: CONTEXT.workspaceRoot,
    });
  });

  test("is raised as it was sent, without a retry, when the reasons cannot be read", async () => {
    restore.push(
      spyOn(supersedeReason, "supersedeReasons").mockImplementation(
        async () => {
          throw new Error("engine down");
        },
      ),
    );
    const sent = reasonRefusal();
    const error = await refused(sent);
    expect(error).toBeInstanceOf(KbRejection);
    expect(error.message).toBe("reason dropped");
    expect(error.retry).toBeUndefined();
  });

  test("a refusal for another rule is not read as a reason refusal", async () => {
    const spy = spyOn(supersedeReason, "supersedeReasons");
    restore.push(spy);
    const error = await refused(
      new KbRejection("VALIDATION_FAILED", "other", [
        { rule: "something_else", field: "why" },
      ]),
    );
    expect(error.message).toBe("other");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("a test that names no TEST entity", () => {
  const refusedFor = (tests: readonly string[]) =>
    executeRecord(
      { ...INPUT, test: "test/keys.test.ts" },
      CONTEXT,
      deps({
        tests: async () => ({
          exists: false,
          files: ["test/keys.test.ts"],
          tests,
        }),
      }).deps,
    ).catch((failure: unknown) => failure) as Promise<KbRejection>;

  test("is refused with the file's tests, and the retry keeps the link", async () => {
    const error = await refusedFor(["TEST-a", "TEST-b"]);
    expect(error.message).toContain(
      "TEST entities linked to test/keys.test.ts: TEST-a, TEST-b",
    );
    expect(error.message).toContain("Do not leave the test out.");
    expect(error.retry?.input.test).toBe("<one of TEST-a, TEST-b>");
  });

  test("says how to make one when the file has none", async () => {
    const error = await refusedFor([]);
    expect(error.message).toContain(
      'No TEST entity is linked to test/keys.test.ts. Create one first with kb_upsert {type: "test"',
    );
    expect(error.retry?.input.test).toBe(
      "<the id of the TEST entity you create first>",
    );
  });

  test("an existing one is not refused", async () => {
    const result = await executeRecord(
      { ...INPUT, test: "TEST-a", dryRun: true },
      CONTEXT,
      deps({ tests: async () => ({ exists: true, files: [], tests: [] }) })
        .deps,
    );
    expect((result.structuredContent as { id: string }).id).toStartWith("REQ-");
  });
});

describe("the TEST entities a test value is checked against", () => {
  const SYMBOLS = [
    { id: "SYM-t", sourceFile: "keys.test.ts" },
    { id: "SYM-f", sourceFile: "src/keys.ts" },
    { id: "SYM-o", sourceFile: "src/other.ts" },
  ];

  /** RECORD_DEPS.tests over a fake store, with the goals it was asked. */
  async function lookup(
    value: string,
    linked: Record<string, string> = {},
    exists = false,
  ) {
    const goals: string[] = [];
    const symbols = spyOn(discovery, "loadEntitiesPaged").mockResolvedValue(
      SYMBOLS,
    );
    try {
      const found = await RECORD_DEPS.tests?.(value, INPUT, {
        prolog: {
          query: async (goal: string) => {
            goals.push(goal);
            if (goal.startsWith("once(kb_entity"))
              return { success: exists, bindings: {} };
            const [, type, id] = /\((\w+), '([\w-]+)'/.exec(goal) ?? [];
            const tests = linked[`${type} ${id}`];
            return {
              success: true,
              bindings: tests === undefined ? {} : { Ts: tests },
            };
          },
        },
      } as unknown as OperationContext);
      return { found, goals, read: symbols.mock.calls.map((call) => call[1]) };
    } finally {
      symbols.mockRestore();
    }
  }

  test("an existing TEST entity is found without reading symbols", async () => {
    const { found, goals, read } = await lookup("TEST-a'b", {}, true);
    expect(found).toStrictEqual({ exists: true, files: [], tests: [] });
    expect(goals).toStrictEqual(["once(kb_entity('TEST-a''b', test, _))"]);
    expect(read).toStrictEqual([]);
  });

  test("an id looks in the files of the code, each once", async () => {
    const { found, goals, read } = await lookup("TEST-none", {
      "executable_for SYM-f": "['TEST-b']",
      "covered_by SYM-f": "['TEST-a','TEST-b']",
      "covered_by SYM-o": "['TEST-other']",
    });
    expect(found).toStrictEqual({
      exists: false,
      files: ["src/keys.ts", "src/audit.ts"],
      tests: ["TEST-a", "TEST-b"],
    });
    expect(read).toStrictEqual(["symbol"]);
    expect(goals.slice(1)).toStrictEqual([
      "findall(T, kb_relationship(executable_for, 'SYM-f', T), Ts)",
      "findall(T, kb_relationship(covered_by, 'SYM-f', T), Ts)",
    ]);
  });

  test("a value with a slash or an extension is a file path", async () => {
    for (const [value, file] of [
      ["./keys.test.ts:12", "keys.test.ts"],
      ["keys.test.ts", "keys.test.ts"],
      ["test/keys", "test/keys"],
      ["test\\keys", "test\\keys"],
      ["a/./keys", "a/./keys"],
    ]) {
      const { found } = await lookup(value as string);
      expect(found?.files, value).toStrictEqual([file as string]);
    }
    const dotted = await lookup("v1.2-final");
    expect(dotted.found).toStrictEqual({
      exists: false,
      files: ["src/keys.ts", "src/audit.ts"],
      tests: [],
    });
  });

  test("a write without a test, or without a lookup, is not refused for one", async () => {
    let asked = 0;
    const tests = async () => {
      asked += 1;
      return { exists: false, files: [], tests: [] };
    };
    await executeRecord(INPUT, CONTEXT, deps({ tests }).deps);
    expect(asked).toBe(0);
    const unchecked = deps();
    await executeRecord({ ...INPUT, test: "TEST-a" }, CONTEXT, unchecked.deps);
    expect(unchecked.calls.upserts).toHaveLength(1);
  });

  test("the refusal is the whole instruction, counted by its rule", async () => {
    const refused = (tests: readonly string[]) =>
      executeRecord(
        { ...INPUT, test: "a-test" },
        CONTEXT,
        deps({
          tests: async () => ({
            exists: false,
            files: ["src/keys.ts", "src/audit.ts"],
            tests,
          }),
        }).deps,
      ).catch((failure: unknown) => failure) as Promise<KbRejection>;
    const none = await refused([]);
    expect(none.message).toStartWith(
      'kb_record: test takes the id of an existing TEST entity, and "a-test" is none. No TEST entity is linked to src/keys.ts, src/audit.ts. Create one first with kb_upsert {type: "test", id: "TEST-<area>-<behavior>", properties: {title, status: "pending"}, document: {body}}, then record with test set to that id. Do not leave the test out.',
    );
    expect(none.issues).toStrictEqual([
      { rule: "record_test_unknown", field: "test" },
    ]);
    expect(none.retry?.input.test).toBe(
      "<the id of the TEST entity you create first>",
    );
    const some = await refused(["TEST-a"]);
    expect(some.message).toStartWith(
      'kb_record: test takes the id of an existing TEST entity, and "a-test" is none. TEST entities linked to src/keys.ts, src/audit.ts: TEST-a; name the one that verifies this rule. Do not leave the test out.',
    );
  });

  test("a failure that is no rejection passes through as thrown", async () => {
    const failure = new Error("disk full");
    await expect(
      executeRecord(
        INPUT,
        CONTEXT,
        deps({
          upsert: async () => {
            throw failure;
          },
        }).deps,
      ),
    ).rejects.toBe(failure);
  });
});

describe("kb_record with a dropsReason", () => {
  const line = "dropsReason ignored: the write drops no earlier reason";
  const dropsReason = "the person dropped it";
  const sent = { ...INPUT, rationale: INPUT.why, why: undefined, dropsReason };

  test("lists it as ignored after the readings when nothing says it", async () => {
    const result = await executeRecord(
      JSON.parse(JSON.stringify(sent)) as RecordInput,
      CONTEXT,
      deps().deps,
    );
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "rationale read as why",
      line,
    ]);
    const plain = await executeRecord(
      { ...INPUT, dropsReason },
      CONTEXT,
      deps().deps,
    );
    expect(plain.structuredContent?.aliasesApplied).toEqual([line]);
  });

  test("lists nothing when the write says the words it dropped on", async () => {
    const result = await executeRecord(
      { ...INPUT, dropsReason },
      CONTEXT,
      deps(
        {},
        { created: 1, warnings: [`on the words it cites: "${dropsReason}"`] },
      ).deps,
    );
    expect(result.structuredContent?.aliasesApplied).toBeUndefined();
  });

  test("leaves the answer as it is when the words are used", async () => {
    const result = await executeRecord(
      JSON.parse(JSON.stringify(sent)) as RecordInput,
      CONTEXT,
      deps(
        {},
        { created: 1, warnings: [`on the words it cites: "${dropsReason}"`] },
      ).deps,
    );
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "rationale read as why",
    ]);
    expect(JSON.stringify(result.content)).not.toContain("Read as");
  });
});

describe("a documentation page as code", () => {
  const refusalOf = async (code: { file: string; symbol?: string }) => {
    const { deps: fake, calls } = deps();
    const error = (await executeRecord(
      { ...INPUT, code: [code] },
      CONTEXT,
      fake,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(calls.upserts).toEqual([]);
    return error;
  };

  test("is refused with the call that records the rule without code", async () => {
    for (const file of ["a.md", "a.MDX", "a.markdown", "a.rst", "a.adoc"]) {
      for (const code of [{ file }, { file, symbol: "Heading" }]) {
        const error = await refusalOf(code);
        expect(error.issues).toEqual([
          { rule: "record_code_symbol_required", field: "code" },
        ]);
        expect(error.message).toStartWith(
          `kb_record code[0]: ${file} is a documentation page, which has no declaration to link. Record a rule that governs a page without code, naming the page in the statement: kb_upsert {"type":"req","id":"REQ-keys-rotate-yearly`,
        );
        expect(error.message).toContain(
          `","properties":{"title":"<title>","status":"open","semantic_text":"<the rule>"},"why":"<why>"}; a person's rule also takes properties.origin {"kind":"human","ref":"<their words>"}. Use kb_record when code implements the rule.`,
        );
        expect(error.retry?.input.code).toEqual([
          {
            file: "<a file with code that implements it>",
            symbol: "<the declaration that implements it>",
          },
        ]);
      }
    }
  });

  test("a file only named like one is not read for a named declaration", async () => {
    for (const file of ["a.md.ts", "src/txt"]) {
      const { deps: fake, calls } = deps();
      await executeRecord(
        { ...INPUT, code: [{ file, symbol: "only" }] },
        CONTEXT,
        fake,
      ).catch(() => undefined);
      expect(calls.declared).toEqual([]);
      expect(calls.upserts).toHaveLength(1);
    }
    // Nor is one read because another entry of the call names a page.
    const some = deps({
      declarations: async (file) => {
        read.push(file);
        return { file, names: ["only"], resolves: () => true };
      },
    });
    const read: string[] = [];
    await executeRecord(
      {
        ...INPUT,
        code: [
          { file: "src/a.ts", symbol: "only" },
          { file: "a.md", symbol: "only" },
        ],
      },
      CONTEXT,
      some.deps,
    ).catch(() => undefined);
    expect(read).toEqual(["a.md"]);
  });

  test("a page that does declare something is linked as named", async () => {
    const declarations = async (file: string) => ({
      file,
      names: ["only"],
      resolves: () => true,
    });
    const { deps: fake, calls } = deps({ declarations });
    await executeRecord(
      { ...INPUT, code: [{ file: "a.md", symbol: "only" }] },
      CONTEXT,
      fake,
    ).catch(() => undefined);
    expect(calls.upserts).toHaveLength(1);
  });
});

describe("a refusal whose retry does not carry what was sent", () => {
  const rejected = async (
    input: RecordInput,
    overrides: Partial<RecordDeps>,
  ): Promise<KbRejection> => {
    const { deps: base } = deps();
    return (await executeRecord(input, CONTEXT, {
      ...base,
      ...overrides,
    }).catch((failure: unknown) => failure)) as KbRejection;
  };

  test("says it is not ready and names what the message does not", async () => {
    const error = await rejected(
      { ...INPUT, test: "TEST-none" },
      { tests: async () => ({ exists: false, files: [], tests: [] }) },
    );
    expect(error.retry?.reason).toBe(LOSSY_RETRY_REASON);
    expect(error.message).toContain('test = "TEST-none"');
    expect(error.message).not.toContain("undefined");
  });

  test("says it is not ready without repeating what the message names", async () => {
    const named = INPUT.code
      .map((entry, at) => `code[${at}].symbol = "${entry.symbol}"`)
      .join("; ");
    const error = await rejected(INPUT, {
      upsert: async () => {
        throw new KbRejection("VALIDATION_FAILED", named, [
          { rule: "implemented_by_unresolved", field: "implementedBy" },
        ]);
      },
    });
    expect(error.message).toBe(named);
    expect(error.retry?.reason).toBe(LOSSY_RETRY_REASON);
  });
});

describe("planned code entries", () => {
  const unwritten = (unplannable: boolean, names: string[] = []) => ({
    declarations: async (
      file: string,
      _id: string,
      _context: OperationContext,
      planned?: boolean,
    ): Promise<FileDeclarations> => ({
      file,
      names,
      resolves: () => false,
      ...(planned === true && unplannable
        ? { unplannable: true as const }
        : {}),
    }),
  });

  async function refused(
    code: RecordInput["code"],
    overrides: Partial<RecordDeps>,
  ): Promise<KbRejection> {
    const { deps: base } = deps();
    return (await executeRecord({ ...INPUT, code }, CONTEXT, {
      ...base,
      ...overrides,
    }).catch((failure: unknown) => failure)) as KbRejection;
  }

  const unresolved = async (): Promise<never> => {
    throw new KbRejection("VALIDATION_FAILED", "unresolved", [
      { rule: "implemented_by_unresolved", field: "implementedBy" },
    ]);
  };

  test("a planned entry without a symbol asks for the name to be written", async () => {
    const error = await refused(
      [{ file: "src/new.ts", planned: true }],
      unwritten(false),
    );
    expect(error.message).toBe(
      "kb_record code[0] names src/new.ts without a symbol. A planned entry still names the declaration that will implement the rule.",
    );
    expect(error.issues[0]).toMatchObject({
      rule: "record_code_symbol_required",
      field: "code",
    });
    expect(error.retry?.input.code).toStrictEqual([
      {
        file: "src/new.ts",
        symbol: "<the declaration you will write>",
        planned: true,
      },
    ]);
  });

  test("a planned entry without a symbol for a file nothing reads asks for another file", async () => {
    const error = await refused(
      [{ file: "src/new.txt", planned: true }],
      unwritten(true),
    );
    expect(error.message).toStartWith(
      "kb_record code[0] names src/new.txt without a symbol. No symbol extractor can read a declaration there.",
    );
    expect(error.retry?.input.code).toStrictEqual([
      {
        file: "<a source file a symbol extractor reads>",
        symbol: "<the declaration you will write>",
        planned: true,
      },
    ]);
  });

  test("a file with declarations lists them for a planned and a plain entry alike", async () => {
    for (const planned of [{ planned: true }, {}]) {
      const error = await refused(
        [{ file: "src/one.ts", ...planned }],
        unwritten(false, ["only"]),
      );
      expect(error.retry?.input.code).toStrictEqual([
        { file: "src/one.ts", symbol: "<one of only>", ...planned },
      ]);
    }
    const plain = await refused([{ file: "src/one.ts" }], unwritten(false));
    expect(plain.message).toContain("kb_record never picks the declaration");
  });

  test("a refused planned symbol stays planned in the retry", async () => {
    for (const [unplannable, file] of [
      [false, "src/one.ts"],
      [true, "<a source file a symbol extractor reads>"],
    ] as const) {
      const error = await refused(
        [{ file: "src/one.ts", symbol: "Wide", planned: true }],
        { ...unwritten(unplannable, ["only"]), upsert: unresolved },
      );
      expect(error.retry?.input.code).toStrictEqual([
        { file, symbol: "<one of only>", planned: true },
      ]);
    }
  });
});

describe("kb_record over a SQL schema", () => {
  test("a code entry that names only a migration is refused with the schema's objects, columns last", async () => {
    const file = "db/001.sql";
    const object = (name: string) => ({ name, definition: name, file });
    const { deps: fake, calls } = deps({
      declarations: (named, requirementId, context) =>
        fileDeclarations(named, requirementId, context, {
          ...IMPLEMENTED_BY_DEPS,
          schemaObjects: async () => ({
            ok: true,
            objects: [object("column docs.id"), object("table docs")],
            files: new Set([file]),
            shared: new Set<string>(),
            entry: "db/*.sql",
            held: () => false,
          }),
        }),
    });

    const error = (await executeRecord(
      { ...INPUT, code: [{ file }] },
      CONTEXT,
      fake,
    ).catch((thrown) => thrown)) as KbRejection;

    expect(error.message).toContain(
      "names db/001.sql without a symbol, and kb_record never picks the declaration for you. Declarations kb_upsert accepts as an implementedBy link: table docs, column docs.id;",
    );
    expect((error.retry?.input.code as { symbol: string }[])[0]?.symbol).toBe(
      "<one of table docs, column docs.id>",
    );
    expect(calls.upserts).toEqual([]);
  });

  test("an unreadable schema is refused as it is, with no rewrite", async () => {
    const unreadable = new KbRejection("VALIDATION_FAILED", "no plugin here", [
      { rule: "implemented_by_schema_unreadable", field: "implementedBy" },
    ]);
    const { deps: using, calls } = deps({
      declarations: async () => {
        throw unreadable;
      },
    });
    await expect(
      executeRecord({ ...INPUT, code: [{ file: "db/1.sql" }] }, CONTEXT, using),
    ).rejects.toBe(unreadable);
    expect(calls.upserts).toEqual([]);
  });

  test("a symbol retry names the choices for the name asked", async () => {
    const { deps: using } = deps({
      declarations: async (file) => ({
        file,
        names: ["table docs"],
        resolves: () => false,
        choices: (symbol) => [`column ${symbol}`, `policy ${symbol}`],
      }),
      upsert: async () => {
        throw new KbRejection("VALIDATION_FAILED", "unresolved", [
          { rule: "implemented_by_unresolved", field: "implementedBy" },
        ]);
      },
    });
    const refused = (await executeRecord(
      { ...INPUT, code: [{ file: "db/1.sql", symbol: "docs.tenant" }] },
      CONTEXT,
      using,
    ).catch((error: unknown) => error)) as KbRejection;
    expect(JSON.stringify(refused.retry)).toContain(
      "one of column docs.tenant, policy docs.tenant",
    );
  });

  test("a retry drops planned from a schema entry and keeps it for code", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-record-sql-"));
    mkdirSync(path.join(root, "db"));
    writeFileSync(path.join(root, "db/1.sql"), "");
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        kibi: { schemas: [{ files: ["db/*.sql"], dialect: "postgresql" }] },
      }),
    );
    const { deps: using } = deps({
      declarations: async (file) => ({
        file,
        names: ["table docs"],
        resolves: () => true,
      }),
      exists: () => async () => false,
      upsert: async () => {
        throw new KbRejection("VALIDATION_FAILED", "cannot be planned", [
          { rule: "implemented_by_unresolved", field: "implementedBy" },
        ]);
      },
    });
    const code = [
      { file: "db/1.sql", symbol: "table docs", planned: true },
      { file: "src/a.ts", symbol: "a", planned: true },
    ];
    const refused = (await executeRecord(
      { ...INPUT, code },
      { ...CONTEXT, workspaceRoot: root },
      using,
    ).catch((error: unknown) => error)) as KbRejection;
    expect(refused.retry?.input.code).toStrictEqual([
      { file: "db/1.sql", symbol: "table docs" },
      code[1],
    ]);
    expect(refused.message).toStartWith("cannot be planned");
    rmSync(root, { recursive: true, force: true });
  });

  test("a refusal whose retry needs no change is the one thrown", async () => {
    const input = { ...INPUT, test: "TEST-x" };
    const refusal = new KbRejection(
      "VALIDATION_FAILED",
      "as it is",
      [{ rule: "record_test_unknown", field: "test" }],
      { operation: "kb_record", input: { ...input }, reason: "again" },
    );
    const { deps: using } = deps({
      tests: async () => {
        throw refusal;
      },
    });
    await expect(executeRecord(input, CONTEXT, using)).rejects.toBe(refusal);
  });
});
