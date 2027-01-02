import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { InputError, KbRejection, OperationError } from "../src/cli-errors.js";
import { BranchResolutionFailure } from "../src/cli-errors.js";
import * as loader from "../src/cli-operation-loader.js";
import {
  type CliContext,
  budgetedOperationResult,
  envelopeErrorLine,
  executeOperation,
  openFailureResult,
} from "../src/cli-protocol.js";
import { EngineQueryLimitError } from "../src/engine-limits.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_MAX_CHARS,
  RETRY_REASON,
} from "../src/public/operations/input-recovery.js";
import * as telemetry from "../src/usage-telemetry.js";
import * as adoption from "../src/vcs/no-git-adoption.js";

function context(overrides: Partial<CliContext> = {}): CliContext {
  return {
    workspaceRoot: "/ws",
    signal: new AbortController().signal,
    clock: () => new Date(0),
    ...overrides,
  } as CliContext;
}

const restores: Array<() => void> = [];
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
});

type Spec = {
  name?: string;
  cliName?: string;
  effects?: string[];
  outputSchema?: object;
  inputRecovery?: object;
  required?: string[];
  execute: (input: unknown, context: CliContext) => Promise<unknown>;
};

function stubSpec(spec: Spec) {
  const load = spyOn(loader, "loadOperationSpec").mockResolvedValue({
    name: spec.name ?? "kb_status",
    cliName: spec.cliName ?? "status",
    effects: spec.effects ?? ["kb-read"],
    resultVersion: `kibi.${spec.name ?? "kb_status"}.v1`,
    businessInputSchema: {
      type: "object",
      properties: { q: { type: "string" } },
      ...(spec.required ? { required: spec.required } : {}),
    },
    ...(spec.outputSchema ? { outputSchema: spec.outputSchema } : {}),
    ...(spec.inputRecovery ? { inputRecovery: spec.inputRecovery } : {}),
    execute: spec.execute,
  } as never);
  restores.push(() => load.mockRestore());
}

const json = (text: string | undefined) => JSON.parse(text ?? "null");

function errorEnvelope(
  operation: string,
  error: Record<string, unknown>,
  effectStatus: string,
  effects = ["kb-read"],
) {
  return {
    kibiProtocol: 1,
    operation,
    resultVersion: `kibi.${operation}.v1`,
    status: "error",
    data: null,
    effects: effects.map((kind) =>
      effectStatus === "failed"
        ? { kind, status: "failed", errorCode: error.code }
        : { kind, status: effectStatus },
    ),
    diagnostics: [],
    nextActions: [],
    error,
  };
}

describe("envelopeErrorLine", () => {
  test("names the code and points at the message in the stdout result", () => {
    expect(envelopeErrorLine("VALIDATION_FAILED")).toBe(
      "Error [VALIDATION_FAILED]: see error.message in the JSON result on stdout\n",
    );
  });
});

describe("executeOperation", () => {
  test("an unknown operation is an input error with no effects", async () => {
    const result = await executeOperation("kb_nope", {}, context());
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe(envelopeErrorLine("UNKNOWN_OPERATION"));
    expect(json(result.stdout).error.message).toBe(
      "Unknown operation 'kb_nope'.",
    );
    expect(json(result.stdout)).toStrictEqual(
      errorEnvelope(
        "kb_nope",
        {
          code: "UNKNOWN_OPERATION",
          message: "Unknown operation 'kb_nope'.",
          retryable: false,
        },
        "failed",
        [],
      ),
    );
    expect(result.stdout?.endsWith("}\n")).toBe(true);
  });

  test("invalid input of an integrated command lists the errors and points at its schema", async () => {
    stubSpec({ execute: async () => ({}) });
    const result = await executeOperation(
      "kb_status",
      { q: 1, x: 2 },
      context(),
    );
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe(envelopeErrorLine("VALIDATION_FAILED"));
    expect(json(result.stdout).error.message).toBe(
      "/ must NOT have additional properties: x; /q must be string: string. Run 'kibi status --schema' to print the input fields and allowed values.",
    );
    expect(json(result.stdout).error).toStrictEqual({
      code: "VALIDATION_FAILED",
      message:
        "/ must NOT have additional properties: x; /q must be string: string. Run 'kibi status --schema' to print the input fields and allowed values.",
      retryable: false,
    });
    expect(json(result.stdout).effects).toStrictEqual([
      { kind: "kb-read", status: "not_applicable" },
    ]);
  });

  test("a refusal of input that carries a retry offers it as the next action", async () => {
    stubSpec({
      inputRecovery: { placeholders: { q: "the query" } },
      required: ["q"],
      execute: async () => ({}),
    });
    const result = await executeOperation("kb_status", { x: 2 }, context());
    expect(result.exitCode).toBe(2);
    expect(json(result.stdout).nextActions).toStrictEqual([
      {
        operation: "kb_status",
        input: { q: "<the query>" },
        // The unknown x is not carried, so the retry is not ready to send.
        reason: LOSSY_RETRY_REASON,
        required: true,
      },
    ]);
    // Without a recovery contract, or when the input is too large to repeat.
    stubSpec({ execute: async () => ({}) });
    const plain = await executeOperation("kb_status", { x: 2 }, context());
    expect(json(plain.stdout).nextActions).toStrictEqual([]);
    stubSpec({ inputRecovery: {}, execute: async () => ({}) });
    const large = await executeOperation(
      "kb_status",
      { q: "x".repeat(RETRY_MAX_CHARS), x: 2 },
      context(),
    );
    expect(json(large.stdout).nextActions).toStrictEqual([]);
  });

  test("a refusal an operation throws with a retry offers it as the next action", async () => {
    const retry = {
      operation: "kb_status",
      input: { q: "<the query>" },
      reason: "send it again",
    };
    for (const thrown of [
      new KbRejection("VALIDATION_FAILED", "refused", [], retry),
      new Error("wrapped", {
        cause: new KbRejection("VALIDATION_FAILED", "refused", [], retry),
      }),
      new InputError("BAD", "bad input", retry),
    ]) {
      stubSpec({
        execute: async () => {
          throw thrown;
        },
      });
      const result = await executeOperation("kb_status", {}, context());
      expect(json(result.stdout).nextActions).toStrictEqual([
        { ...retry, required: true },
      ]);
    }
    stubSpec({
      execute: async () => {
        throw new OperationError("BROKE", "it broke");
      },
    });
    const broke = await executeOperation("kb_status", {}, context());
    expect(json(broke.stdout).nextActions).toStrictEqual([]);
  });

  test("every route to an offered call names the workspace's files relative to it", async () => {
    const offered = async (
      sent: Record<string, unknown>,
      execute: () => Promise<unknown>,
    ) => {
      stubSpec({ inputRecovery: {}, required: ["q"], execute });
      const result = await executeOperation("kb_status", sent, context());
      return json(result.stdout).nextActions.map(
        (action: { input: unknown }) => action.input,
      );
    };
    const retry = {
      operation: "kb_status",
      input: { q: "x", file: "/ws/src/a.ts" },
      reason: "send it again",
    };
    const plain = [{ q: "x", file: "src/a.ts" }];

    // Thrown while the operation ran.
    for (const thrown of [
      new InputError("BAD", "bad input", retry),
      new KbRejection("VALIDATION_FAILED", "refused", [], retry),
    ])
      expect(
        await offered({ q: "x" }, async () => {
          throw thrown;
        }),
      ).toStrictEqual(plain);
    // Named by a result.
    expect(
      await offered({ q: "x" }, async () => ({
        structuredContent: { nextActions: [{ ...retry, required: true }] },
      })),
    ).toStrictEqual(plain);
  });

  test("a schema refusal's retry names the workspace's files relative to it", async () => {
    const load = spyOn(loader, "loadOperationSpec").mockResolvedValue({
      name: "kb_status",
      cliName: "status",
      effects: ["kb-read"],
      resultVersion: "kibi.kb_status.v1",
      businessInputSchema: {
        type: "object",
        additionalProperties: false,
        properties: { file: { type: "string" } },
      },
      inputRecovery: {},
      execute: async () => ({}),
    } as never);
    restores.push(() => load.mockRestore());
    const result = await executeOperation(
      "kb_status",
      { file: "/ws/src/a.ts", other: 1 },
      context(),
    );
    expect(json(result.stdout).nextActions[0].input).toStrictEqual({
      file: "src/a.ts",
    });
  });

  test("invalid input of a JSON-only command points at its schema", async () => {
    stubSpec({
      name: "kb_skills_list",
      cliName: "skills list",
      execute: async () => ({}),
    });
    const result = await executeOperation(
      "kb_skills_list",
      { q: 1, x: 1 },
      context(),
    );
    expect(result.stderr).toBe(envelopeErrorLine("VALIDATION_FAILED"));
    expect(json(result.stdout).error.message).toBe(
      "/ must NOT have additional properties: x; /q must be string: string. Run 'kibi skills-list --schema' to print the input fields and allowed values.",
    );
  });

  test("a valid result is one JSON envelope; telemetry reaches the operation", async () => {
    const seen: unknown[] = [];
    stubSpec({
      execute: async (input, ctx) => {
        seen.push(input, ctx.diagnosticTelemetry, ctx.workspaceRoot);
        return { structuredContent: { answer: 42 } };
      },
    });
    const result = await executeOperation(
      "kb_status",
      { q: "a", _diagnostic_telemetry: { attempt: 1 } },
      context(),
    );
    expect(seen).toStrictEqual([{ q: "a" }, { attempt: 1 }, "/ws"]);
    expect(result).toStrictEqual({
      exitCode: 0,
      stdout: `${JSON.stringify({
        kibiProtocol: 1,
        operation: "kb_status",
        resultVersion: "kibi.kb_status.v1",
        status: "success",
        data: { answer: 42 },
        effects: [{ kind: "kb-read", status: "completed" }],
        diagnostics: [],
        nextActions: [],
      })}\n`,
    });
  });

  test("carries the size budget's notice and next read into the result", async () => {
    stubSpec({
      execute: async () => ({
        truncated: true,
        truncation: { hint: "Page on.", nextOffset: 5 },
      }),
    });
    const result = await executeOperation("kb_status", {}, context());
    const envelope = json(result.stdout);
    expect(envelope.diagnostics).toStrictEqual([
      {
        code: "RESULT_TRUNCATED",
        severity: "info",
        message: "The result was cut to its size budget. Page on.",
        detail: { hint: "Page on.", nextOffset: 5 },
      },
    ]);
    expect(envelope.nextActions).toStrictEqual([
      {
        operation: "kb_status",
        input: { offset: 5 },
        reason: "Read the rows after the first 5.",
        required: false,
      },
    ]);
  });

  test("without telemetry the context is passed through unchanged", async () => {
    const ctx = context();
    let received: unknown;
    stubSpec({
      execute: async (_input, given) => {
        received = given;
        return {};
      },
    });
    await executeOperation("kb_status", {}, ctx);
    expect(received).toBe(ctx);
  });

  test("an output schema with unknown keywords still validates", async () => {
    stubSpec({
      outputSchema: {
        type: "object",
        "x-kibi": true,
        properties: { status: { const: "success" } },
      },
      execute: async () => ({}),
    });
    expect((await executeOperation("kb_status", {}, context())).exitCode).toBe(
      0,
    );
  });

  test("an envelope outside the output contract is a protocol failure", async () => {
    for (const outputSchema of [
      { type: "object", required: ["missing"] },
      { type: "no-such-type" },
    ]) {
      stubSpec({ outputSchema, execute: async () => ({}) });
      const result = await executeOperation("kb_status", {}, context());
      restores.pop()?.();
      expect(result.exitCode).toBe(1);
      expect(json(result.stdout)).toStrictEqual(
        errorEnvelope(
          "kb_status",
          {
            code: "PROTOCOL_VALIDATION_FAILED",
            message:
              "Operation produced a result that does not satisfy its generated output contract.",
            retryable: false,
          },
          "failed",
        ),
      );
    }
  });

  test("a result reporting an error exits 1 with its error on stderr", async () => {
    stubSpec({ execute: async () => ({ status: "rejected" }) });
    const result = await executeOperation("kb_status", {}, context());
    const envelope = json(result.stdout);
    expect(result).toStrictEqual({
      exitCode: 1,
      stdout: `${JSON.stringify(envelope)}\n`,
      stderr: envelopeErrorLine("BOOTSTRAP_PLAN_REJECTED"),
    });
    expect(envelope.status).toBe("error");
  });

  test("a detached read-only answer carries the snapshot notice", async () => {
    stubSpec({ execute: async () => ({}) });
    const result = await executeOperation(
      "kb_status",
      {},
      context({
        branchAttachment: {
          kbBranch: "main",
          storePath: "/s",
          readOnly: { notice: "read only", head: "abc", branchesAtHead: [] },
        },
      } as unknown as Partial<CliContext>),
    );
    expect(json(result.stdout).diagnostics).toStrictEqual([
      {
        code: "detached_head_read_only",
        severity: "warning",
        message: "read only",
        detail: {
          head: "abc",
          branchesAtHead: [],
          kbBranch: "main",
          storePath: "/s",
          writes: "refused",
        },
      },
    ]);
  });

  test("outside Git, status and check carry the advisory and other operations do not", async () => {
    stubSpec({ execute: async () => ({}) });
    const noGitContext = context({
      branchAttachment: {
        kbBranch: "kibi-internal/no-git",
        storePath: "/s",
        noGit: {
          reason: "not_a_repository",
          explicitOverride: false,
          notice: "No Git repository.",
        },
      },
    } as unknown as Partial<CliContext>);
    const status = json(
      (await executeOperation("kb_status", {}, noGitContext)).stdout,
    );
    expect(status.status).toBe("success");
    expect(status.diagnostics).toMatchObject([
      {
        code: "no_git_repository",
        severity: "warning",
        message: "No Git repository.",
        detail: { kbBranch: "kibi-internal/no-git", storePath: "/s" },
      },
    ]);
    stubSpec({
      name: "kb_search",
      cliName: "search",
      execute: async () => ({}),
    });
    const search = json(
      (await executeOperation("kb_search", {}, noGitContext)).stdout,
    );
    expect(search.status).toBe("success");
    expect(search.diagnostics).toStrictEqual([]);
  });

  test("without a Git executable the result of every operation warns", async () => {
    stubSpec({
      name: "kb_search",
      cliName: "search",
      execute: async () => ({}),
    });
    const gitMissing = context({
      branchAttachment: {
        kbBranch: "main",
        storePath: "/s",
        gitMissing: { notice: "Git is missing here." },
      },
    } as unknown as Partial<CliContext>);
    const search = json(
      (await executeOperation("kb_search", {}, gitMissing)).stdout,
    );
    expect(search.diagnostics).toMatchObject([
      { severity: "warning", message: "Git is missing here." },
    ]);
    // With no attachment at all there is nothing to say.
    const bare = json(
      (await executeOperation("kb_search", {}, context())).stdout,
    );
    expect(bare.status).toBe("success");
    expect(bare.diagnostics).toStrictEqual([]);
  });

  test("a status that resolved its own attachment carries the advisory from its versionControl", async () => {
    const detail = {
      versionControl: "none",
      reason: "git_unavailable",
      kbBranch: "main",
      storePath: "/s",
      unavailable: [],
      alternative: "kibi check",
      suggestion: "git init && kibi init",
    };
    stubSpec({ execute: async () => ({ versionControl: detail }) });
    const status = json(
      (await executeOperation("kb_status", {}, context())).stdout,
    );
    expect(status.diagnostics).toHaveLength(1);
    expect(status.diagnostics[0]).toMatchObject({
      code: "no_git_repository",
      detail,
    });
    expect(String(status.diagnostics[0].message)).toStartWith(
      "Git is not installed (or not on PATH)",
    );
    expect(String(status.diagnostics[0].message)).toContain(
      "KIBI_BRANCH=main selects this store only in processes that set it",
    );
  });

  test("the store adopted after git init is reported on the next result", async () => {
    stubSpec({ execute: async () => ({}) });
    const take = spyOn(adoption, "takeNoGitAdoption").mockReturnValueOnce({
      branch: "main",
      files: 2,
      retiredStorePath: "/r",
      notice: "Adopted.",
    });
    try {
      const result = json(
        (await executeOperation("kb_status", {}, context())).stdout,
      );
      expect(take).toHaveBeenCalledTimes(1);
      expect(result.diagnostics).toStrictEqual([
        {
          code: "no_git_store_adopted",
          severity: "info",
          message: "Adopted.",
          detail: {
            branch: "main",
            files: 2,
            retiredStorePath: "/r",
            next: "kibi init",
          },
        },
      ]);
    } finally {
      take.mockRestore();
    }
  });

  test("thrown errors become error envelopes", async () => {
    const cases: Array<[unknown, number, Record<string, unknown>]> = [
      [
        new InputError("BAD", "bad input"),
        2,
        { code: "BAD", message: "bad input", retryable: false },
      ],
      [
        new InputError("VALIDATION_FAILED", "missing text", undefined, [
          { rule: "required", field: "text" },
        ]),
        2,
        {
          code: "VALIDATION_FAILED",
          message: "missing text",
          retryable: false,
        },
      ],
      [
        new OperationError("BROKE", "it broke", false),
        1,
        { code: "BROKE", message: "it broke", retryable: false },
      ],
      [
        new Error("plain failure"),
        1,
        { code: "OPERATION_FAILED", message: "plain failure", retryable: true },
      ],
      [
        new KbRejection("VALIDATION_FAILED", "refused input"),
        1,
        {
          code: "OPERATION_FAILED",
          message: "refused input",
          retryable: false,
        },
      ],
      [
        new KbRejection("ENTITY_VALIDATION_FAILED", "no title"),
        2,
        { code: "VALIDATION_FAILED", message: "no title", retryable: false },
      ],
      [
        new Error("Upsert execution failed: refused", {
          cause: new KbRejection("SEMANTIC_CONTRADICTION", "refused"),
        }),
        1,
        {
          code: "OPERATION_FAILED",
          message: "Upsert execution failed: refused",
          retryable: false,
        },
      ],
      [
        new OperationError("SOURCE_PATH_INVALID", "path escapes"),
        1,
        {
          code: "SOURCE_PATH_INVALID",
          message: "path escapes",
          retryable: false,
        },
      ],
      [
        "a string",
        1,
        {
          code: "OPERATION_FAILED",
          message: "Operation failed unexpectedly.",
          retryable: true,
        },
      ],
    ];
    const noted: unknown[] = [];
    const note = spyOn(telemetry, "noteCliThrownError").mockImplementation(
      (error) => {
        noted.push(error);
      },
    );
    restores.push(() => note.mockRestore());
    for (const [thrown, exitCode, error] of cases) {
      stubSpec({
        execute: async () => {
          throw thrown;
        },
      });
      const result = await executeOperation("kb_status", {}, context());
      restores.pop()?.();
      expect(result.exitCode).toBe(exitCode);
      expect(result.stderr).toBe(envelopeErrorLine(String(error.code)));
      expect(json(result.stdout).error.message).toBe(error.message);
      expect(json(result.stdout)).toStrictEqual(
        errorEnvelope("kb_status", error, "failed"),
      );
    }
    // Plain Errors (rejections included) and InputErrors carrying telemetry
    // issues are noted; bare coded errors and non-errors are not.
    expect(noted).toStrictEqual(
      [1, 3, 4, 5, 6].map((index) => cases[index]?.[0]),
    );
  });

  test("a read stopped at its engine limit reports the limit", async () => {
    const limit = { kind: "time", limit: 5 } as const;
    stubSpec({
      execute: async () => {
        throw new EngineQueryLimitError(limit as never);
      },
    });
    const result = await executeOperation("kb_status", {}, context());
    const envelope = json(result.stdout);
    expect(envelope.error).toStrictEqual({
      code: "QUERY_LIMIT_EXCEEDED",
      message: new EngineQueryLimitError(limit as never).message,
      retryable: false,
      details: { limitExceeded: limit },
    });
    expect(envelope.effects).toStrictEqual([
      { kind: "kb-read", status: "failed", errorCode: "QUERY_LIMIT_EXCEEDED" },
    ]);
  });
});

describe("a refusal of a write call", () => {
  // Made here, so the file itself holds no secret.
  const value = ["Zx9v", "Q2wE77", "kLm4"].join("");
  const said = async (spec: Partial<Spec>) => {
    stubSpec({
      ...spec,
      execute: async () => {
        throw new KbRejection("VALIDATION_FAILED", `use ${value} now`);
      },
    });
    const input = { q: `password: "${value}"` };
    const result = await executeOperation("kb_status", input, context());
    return json(result.stdout).error.message;
  };

  test("repeats no copy of a secret it was sent", async () => {
    expect(await said({ effects: ["kb-read", "kb-write"] })).toBe(
      "use <redacted> now",
    );
    expect(await said({ effects: ["workspace-write"] })).toBe(
      "use <redacted> now",
    );
    expect(await said({ name: "kb_validate_upsert" })).toBe(
      "use <redacted> now",
    );
  });

  test("repeats none in the text an operation's own error holds", async () => {
    stubSpec({
      effects: ["kb-write"],
      execute: async () => {
        throw new OperationError("BROKE", `use ${value} now`);
      },
    });
    const input = { q: `password: "${value}"` };
    const result = await executeOperation("kb_status", input, context());
    expect(json(result.stdout).error.message).toBe("use <redacted> now");
  });

  test("leaves a refused read's words alone", async () => {
    expect(await said({ effects: ["kb-read"] })).toBe(`use ${value} now`);
  });
});

describe("openFailureResult", () => {
  test("reports the route as never attempted", () => {
    const spec = { name: "kb_upsert", effects: ["kb-write" as never] };
    for (const [error, message] of [
      [new Error("no branch"), "no branch"],
      ["detached", "detached"],
    ] as const) {
      const result = openFailureResult("kb_upsert", spec, error);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toBe(envelopeErrorLine("OPERATION_FAILED"));
      expect(json(result.stdout).error.message).toBe(message);
      expect(json(result.stdout)).toStrictEqual(
        errorEnvelope(
          "kb_upsert",
          { code: "OPERATION_FAILED", message, retryable: false },
          "not_applicable",
          ["kb-write"],
        ),
      );
    }
  });

  test("keeps the code of a coded refusal", () => {
    const spec = { name: "kb_upsert", effects: ["kb-write" as never] };
    const failure = new BranchResolutionFailure({
      error: "Git refused the repository.",
      code: "GIT_REPOSITORY_UNREADABLE",
    });
    const result = openFailureResult("kb_upsert", spec, failure);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toBe(envelopeErrorLine("GIT_REPOSITORY_UNREADABLE"));
    expect(json(result.stdout)).toStrictEqual(
      errorEnvelope(
        "kb_upsert",
        {
          code: "GIT_REPOSITORY_UNREADABLE",
          message: failure.message,
          retryable: false,
        },
        "not_applicable",
        ["kb-write"],
      ),
    );
  });
});

describe("budgetedOperationResult", () => {
  test("fits the data of a result that has no text of its own", () => {
    const fitted = budgetedOperationResult(
      { name: "kb_status", effects: [] },
      {},
      { answer: 42 },
    );
    expect(fitted.result).toStrictEqual({
      content: [],
      structuredContent: { answer: 42 },
    });
  });
});
