import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";
import { InputError } from "../src/cli-errors.js";
import { executeOperation } from "../src/cli-protocol.js";
import type { CliContext } from "../src/cli-protocol.js";
import { EngineQueryLimitError } from "../src/engine-limits.js";
import {
  createCapabilityRegistry,
  createStubBuiltinPlugin,
} from "../src/plugins/index.js";

function createContext(overrides: Partial<CliContext> = {}): CliContext {
  return {
    workspaceRoot: process.cwd(),
    signal: new AbortController().signal,
    clock: () => new Date(0),
    prolog: {
      query: async () => ({
        success: true,
        bindings: {
          JsonString: JSON.stringify({
            branch: "develop",
            snapshotId: "stamp:test",
            syncedAt: null,
            dirty: false,
            syncState: "fresh",
          }),
        },
      }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    },
    git: {
      revParse: async () => "develop",
      showToplevel: async () => process.cwd(),
      workspaceSnapshot: async () => ({
        version: "kibi.workspace-snapshot.v2",
        hash: "a".repeat(64),
        dirty: true,
        fileCount: 12,
      }),
    },
    ...overrides,
  };
}

function createConfiguredPluginRegistry() {
  return createCapabilityRegistry({
    workspaceRoot: process.cwd(),
    builtinFactory: () => createStubBuiltinPlugin(),
    projectConfig: {
      plugins: [
        {
          package: "example-capability-plugin",
          capabilities: {
            [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode: "augment" },
          },
        },
      ],
    },
    loadPlugin: async (_root, packageName) => ({
      packageName,
      plugin: defineKibiPlugin({
        apiVersion: "kibi.plugin.v1",
        id: packageName,
        version: "1.2.3",
        permissions: {
          network: false,
          metered: false,
          secrets: [],
        },
        capabilities: {
          semanticClassifier: {
            id: `${packageName}.classifier`,
            model: "example-model",
            classify: (input) => ({
              decisions: input.propositions.map((proposition) => ({
                claimKey: proposition.claimKey,
                lane: "observation_review" as const,
                confidence: 0.4,
              })),
            }),
          },
        },
      }),
      resolved: {
        packageName,
        packageRoot: `/tmp/${packageName}`,
        packageJsonPath: `/tmp/${packageName}/package.json`,
        packageJson: { name: packageName, version: "1.2.3" },
        entryPath: `/tmp/${packageName}/index.js`,
        entryUrl: `file:///tmp/${packageName}/index.js`,
      },
    }),
  });
}

describe("executeOperation", () => {
  const originalBranch = process.env.KIBI_BRANCH;

  beforeEach(() => {
    process.env.KIBI_BRANCH = "develop";
  });

  afterEach(() => {
    if (originalBranch === undefined) {
      Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    } else {
      process.env.KIBI_BRANCH = originalBranch;
    }
  });
  test("renders one JSON value with a trailing newline on success", async () => {
    const result = await executeOperation("kb_status", {}, createContext());

    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout ?? "")).toEqual(
      expect.objectContaining({
        kibiProtocol: 1,
        operation: "kb_status",
        status: "success",
        data: expect.objectContaining({
          branch: "develop",
          snapshotId: expect.any(String),
          proofSnapshot: "a".repeat(64),
          migrationPlan: expect.objectContaining({
            version: "kibi.migration-plan.v2",
          }),
        }),
        effects: expect.any(Array),
        nextActions: [],
      }),
    );
    expect(result.stdout?.endsWith("\n")).toBe(true);
  });

  test("returns exit 2 and the diagnostics once, in the JSON result", async () => {
    const result = await executeOperation(
      "kb_status",
      { unexpected: true },
      createContext(),
    );

    expect(result.exitCode).toBe(2);
    expect(JSON.parse(result.stdout ?? "")).toMatchObject({
      kibiProtocol: 1,
      status: "error",
      error: { code: "VALIDATION_FAILED" },
    });
    expect(JSON.parse(result.stdout ?? "").error.message).toContain(
      "unexpected",
    );
    expect(JSON.parse(result.stdout ?? "").error.message).toContain(
      "Run 'kibi status --schema' to print the input fields and allowed values.",
    );
    expect(result.stderr).toBe(
      "Error [VALIDATION_FAILED]: see error.message in the JSON result on stdout\n",
    );
  });

  test("returns exit 2 for an unknown operation", async () => {
    const result = await executeOperation("unknown", {}, createContext());

    expect(result).toMatchObject({
      exitCode: 2,
      stderr:
        "Error [UNKNOWN_OPERATION]: see error.message in the JSON result on stdout\n",
    });
    expect(JSON.parse(result.stdout ?? "")).toMatchObject({
      kibiProtocol: 1,
      operation: "unknown",
      status: "error",
      error: { message: "Unknown operation 'unknown'." },
    });
  });

  test("rejects MCP-internal upsert fields at the CLI boundary", async () => {
    // Given
    const input = {
      type: "req",
      id: "REQ-INTERNAL-FIELD",
      properties: { title: "Private field", status: "open" },
      _skipContradictionCheck: true,
    };

    // When
    const result = await executeOperation("kb_upsert", input, createContext());

    // Then
    expect(result.exitCode).toBe(2);
    expect(JSON.parse(result.stdout ?? "").error.message).toContain(
      "_skipContradictionCheck",
    );
    // The operation never ran, so none of its declared writes happened.
    expect(JSON.parse(result.stdout ?? "").effects).toEqual([
      { kind: "kb-write", status: "not_applicable" },
      { kind: "workspace-write", status: "not_applicable" },
    ]);
  });

  test("reports declared effects as failed when an operation rejects its input", async () => {
    // Given an upsert rejected by a validation guard inside the operation
    const context = createContext({
      prolog: {
        query: async () => {
          throw new Error("Entity validation failed: argument uses alias");
        },
        nextSolution: async () => null,
        save: async () => ({ success: true, bindings: {} }),
      },
    });

    // When
    const result = await executeOperation(
      "kb_upsert",
      {
        type: "req",
        id: "REQ-REJECTED-WRITE",
        properties: { title: "Rejected write", status: "open" },
      },
      context,
    );

    // Then the error envelope never claims the write completed
    expect(result.exitCode).toBe(1);
    const envelope = JSON.parse(result.stdout ?? "");
    expect(envelope.status).toBe("error");
    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "failed", errorCode: "OPERATION_FAILED" },
      {
        kind: "workspace-write",
        status: "failed",
        errorCode: "OPERATION_FAILED",
      },
    ]);
  });

  test("reports a read stopped at its engine limit as QUERY_LIMIT_EXCEEDED, not as a failed lookup", async () => {
    const context = createContext({
      prolog: {
        query: async () => {
          throw new EngineQueryLimitError({ kind: "time", limit: 250 });
        },
        nextSolution: async () => null,
        save: async () => ({ success: true, bindings: {} }),
      },
    });

    const result = await executeOperation("kb_query", { type: "req" }, context);

    expect(result.exitCode).toBe(1);
    const envelope = JSON.parse(result.stdout ?? "");
    expect(envelope.status).toBe("error");
    expect(envelope.error).toMatchObject({
      code: "QUERY_LIMIT_EXCEEDED",
      retryable: false,
      details: { limitExceeded: { kind: "time", limit: 250 } },
    });
    expect(envelope.error.message).toContain("KIBI_ENGINE_READ_TIME_LIMIT_MS");
    expect(result.stderr).toContain("QUERY_LIMIT_EXCEEDED");
  });

  test("names the read-only snapshot store when a detached HEAD answered", async () => {
    const storePath = "/repo/.kb/branches/snapshot";
    const context = createContext({
      branchAttachment: {
        gitBranch: "HEAD",
        kbBranch: "kibi-internal/detached-head-snapshot",
        storePath,
        kind: "detached_snapshot",
        migrationRequired: false,
        readOnly: {
          head: "c".repeat(40),
          branchesAtHead: [],
          notice: `Detached HEAD at cccccccccccc: no local branch points at it. Read-only answers come from a snapshot (store ${storePath}); writes are refused until a branch is checked out.`,
        },
      },
    });

    const result = await executeOperation("kb_status", {}, context);

    expect(result.exitCode).toBe(0);
    const envelope = JSON.parse(result.stdout ?? "");
    expect(envelope.status).toBe("success");
    expect(envelope.diagnostics).toContainEqual({
      code: "detached_head_read_only",
      severity: "warning",
      message: expect.stringContaining(storePath),
      detail: {
        head: "c".repeat(40),
        branchesAtHead: [],
        kbBranch: "kibi-internal/detached-head-snapshot",
        storePath,
        writes: "refused",
      },
    });
  });

  // executable_for TEST-capability-plugin-host-resolution-v1
  test("accepts plugin-bearing semantic-advisor envelopes under the output contract", async () => {
    const registry = createConfiguredPluginRegistry();
    const result = await executeOperation(
      "kb_semantic_advisor",
      {
        text: "Customer data must be retained for 7 years.",
        type: "req",
        id: "REQ-PROTOCOL-PLUGINS",
      },
      createContext({
        ensurePlugins: async () => registry,
      }),
    );

    expect(result.exitCode, result.stderr).toBe(0);
    const envelope = JSON.parse(result.stdout ?? "");
    expect(envelope).toMatchObject({
      kibiProtocol: 1,
      operation: "kb_semantic_advisor",
      status: "success",
      data: {
        receipt: expect.any(Object),
        warnings: expect.any(Array),
        capabilityPlugins: {
          stamps: expect.arrayContaining([
            expect.objectContaining({
              pluginId: "example-capability-plugin",
              capability: SEMANTIC_CLASSIFIER_CAPABILITY_ID,
              mode: "augment",
            }),
          ]),
        },
      },
    });
  });

  test("names a refused call's files relative to the workspace in its retry", async () => {
    const result = await executeOperation(
      "kb_upsert",
      {
        type: "req",
        id: "REQ-PATHS",
        nonsense: 1,
        properties: { title: "Paths", status: "open" },
        document: {
          path: `${process.cwd()}/.kb/requirements/REQ-PATHS.md`,
          body: "The paths must be plain.\n",
        },
      },
      createContext(),
    );

    const envelope = JSON.parse(result.stdout ?? "");
    expect(envelope.nextActions[0].input.document.path).toBe(
      ".kb/requirements/REQ-PATHS.md",
    );
  });

  test("names the files of a thrown refusal's retry relative to the workspace", async () => {
    const retry = {
      operation: "kb_semantic_advisor",
      input: { document: { path: `${process.cwd()}/docs/rule.md` } },
      reason: "send it again",
    };
    const result = await executeOperation(
      "kb_semantic_advisor",
      { text: "A rule must hold.", type: "req", id: "REQ-THROWN-REFUSAL" },
      createContext({
        ensurePlugins: async () => {
          throw new InputError("REFUSED_WHILE_RUNNING", "refused", retry);
        },
      }),
    );

    expect(result.exitCode).toBe(2);
    expect(JSON.parse(result.stdout ?? "").nextActions).toEqual([
      {
        ...retry,
        input: { document: { path: "docs/rule.md" } },
        required: true,
      },
    ]);
  });
});
