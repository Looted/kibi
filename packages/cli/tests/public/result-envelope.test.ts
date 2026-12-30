import { describe, expect, test } from "bun:test";

import { toKibiResult } from "../../src/public/operations/result-envelope.js";

const mutationSpec = {
  name: "kb_delete",
  effects: ["kb-write", "workspace-write"] as const,
};

describe("result envelope effect statuses", () => {
  test("a successful result reports its declared effects as completed", () => {
    const envelope = toKibiResult(mutationSpec, { deleted: 1 });

    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "completed" },
      { kind: "workspace-write", status: "completed" },
    ]);
  });

  test("a plan-only result reports the effects it left to a later call as not applicable", () => {
    const envelope = toKibiResult(mutationSpec, {
      deleted: 0,
      skippedEffects: ["kb-write", "workspace-write"],
    });

    expect(envelope.status).toBe("success");
    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "not_applicable" },
      { kind: "workspace-write", status: "not_applicable" },
    ]);
  });

  test("a dry run of an invalid upsert payload is an error that wrote nothing", () => {
    const envelope = toKibiResult(
      { name: "kb_upsert", effects: ["kb-write", "workspace-write"] as const },
      {
        valid: false,
        errors: ["Entity validation failed: /status: bad"],
        dryRun: true,
        skippedEffects: ["kb-write", "workspace-write"],
      },
    );

    expect(envelope.status).toBe("error");
    expect(envelope.error).toEqual({
      code: "UPSERT_DRY_RUN_INVALID",
      message:
        "Dry run: kb_upsert would refuse this payload; nothing was written. Entity validation failed: /status: bad",
      retryable: false,
    });
    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "not_applicable" },
      { kind: "workspace-write", status: "not_applicable" },
    ]);

    const valid = toKibiResult(
      { name: "kb_upsert", effects: ["kb-write", "workspace-write"] as const },
      { valid: true, errors: [], dryRun: true },
    );
    expect(valid.status).toBe("success");
  });

  test("an error result never reports a declared effect as completed", () => {
    const envelope = toKibiResult(mutationSpec, null, {
      status: "error",
      error: { code: "OPERATION_FAILED", message: "rejected", retryable: true },
    });

    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "failed", errorCode: "OPERATION_FAILED" },
      {
        kind: "workspace-write",
        status: "failed",
        errorCode: "OPERATION_FAILED",
      },
    ]);
  });

  test("an error raised before the operation ran reports effects as not applicable", () => {
    const envelope = toKibiResult(mutationSpec, null, {
      status: "error",
      attempted: false,
      error: {
        code: "VALIDATION_FAILED",
        message: "bad input",
        retryable: false,
      },
    });

    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "not_applicable" },
      { kind: "workspace-write", status: "not_applicable" },
    ]);
  });

  test("an explicit effect failure still wins over the error outcome", () => {
    const envelope = toKibiResult(
      mutationSpec,
      {
        effectFailures: [
          { kind: "kb-write", errorCode: "MUTATION_OUTCOME_UNKNOWN" },
        ],
      },
      {
        status: "error",
        error: {
          code: "MUTATION_OUTCOME_UNKNOWN",
          message: "timed out",
          retryable: false,
        },
      },
    );

    expect(envelope.effects[0]).toEqual({
      kind: "kb-write",
      status: "failed",
      errorCode: "MUTATION_OUTCOME_UNKNOWN",
    });
  });
});

describe("refused migration plans", () => {
  const applySpec = {
    name: "kb_apply_plan",
    effects: ["kb-write", "workspace-write"] as const,
  };
  const migrationResult = (outcome: string) => ({
    version: "kibi.migration-apply-result.v1",
    outcome,
    actionResults: [
      {
        actionId: "proof-integration-configure",
        outcome: "failed",
        detail: "Proof integration plan refused: the file already exists.",
      },
    ],
  });

  test("a refused migration plan is an error that changed nothing", () => {
    const envelope = toKibiResult(applySpec, migrationResult("refused"));

    expect(envelope.status).toBe("error");
    expect(envelope.error).toMatchObject({
      code: "MIGRATION_PLAN_REFUSED",
      retryable: false,
    });
    expect(envelope.error?.message).toContain("nothing was changed");
    expect(envelope.error?.message).toContain("already exists");
    expect(envelope.effects).toEqual([
      { kind: "kb-write", status: "not_applicable" },
      { kind: "workspace-write", status: "not_applicable" },
    ]);
  });

  test("a failure that needs reconciliation keeps a success envelope", () => {
    const envelope = toKibiResult(
      applySpec,
      migrationResult("reconciliation_required"),
    );

    expect(envelope.status).toBe("success");
    expect(envelope.error).toBeUndefined();
  });
});

describe("result envelope key order", () => {
  const step = (required: boolean) => ({
    operation: "kb_upsert",
    input: {},
    reason: "Record it.",
    required,
  });
  const keys = (envelope: object) => Object.keys(envelope);

  test("a required first next action is listed before the data", () => {
    const envelope = toKibiResult(
      mutationSpec,
      { deleted: 1 },
      { nextActions: [step(true)] },
    );
    expect(keys(envelope).indexOf("nextActions")).toBeLessThan(
      keys(envelope).indexOf("data"),
    );
    expect(envelope.nextActions).toEqual([step(true)]);
  });

  test("an optional or absent next action leaves the data first", () => {
    for (const nextActions of [[step(false)], []]) {
      const envelope = toKibiResult(
        mutationSpec,
        { deleted: 1 },
        { nextActions },
      );
      expect(keys(envelope).indexOf("data")).toBeLessThan(
        keys(envelope).indexOf("nextActions"),
      );
    }
  });
});

describe("result envelope next action paths", () => {
  const upsert = {
    operation: "kb_upsert",
    input: { implementedBy: [{ sourceFile: "/work/app/src/a.ts" }] },
    reason: "link it",
    required: false,
  };
  const relative = { implementedBy: [{ sourceFile: "src/a.ts" }] };
  const spec = { name: "kb_record", effects: ["kb-write"] as const };

  test("names files relative to the workspace, in the data and the envelope", () => {
    const envelope = toKibiResult(
      spec,
      { nextActions: [upsert, { operation: "kb_check", reason: "check" }] },
      { workspaceRoot: "/work/app", appendNextActions: [upsert] },
    );
    const data = envelope.data as { nextActions: unknown[] };

    expect(data.nextActions).toEqual([
      { ...upsert, input: relative },
      { operation: "kb_check", reason: "check" },
    ]);
    expect(envelope.nextActions).toEqual([{ ...upsert, input: relative }]);
  });

  test("leaves the next actions as given without a workspace", () => {
    const envelope = toKibiResult(spec, null, { nextActions: [upsert] });

    expect(envelope.nextActions).toEqual([upsert]);
  });
});
