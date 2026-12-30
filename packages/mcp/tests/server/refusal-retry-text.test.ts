import { describe, expect, test } from "bun:test";
import {
  LOSSY_RETRY_REASON,
  type RuntimeOperationSpec,
  toKibiResult,
} from "@getkibi/runtime";
import { refusalRetryText } from "../../src/server/tools.js";

describe("refusalRetryText", () => {
  test("embeds a compact retry line on text-only hosts for non-lossy retries", () => {
    const line = refusalRetryText(
      undefined,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: { type: "fact", id: "FACT-a", dryRun: true },
            reason: "The same input with Kibi's fixes applied.",
          },
        ],
      },
      "Tool kb_upsert failed: [VALIDATION_FAILED] bad value",
    );
    expect(line).toBe(
      'Corrected input: kb_upsert {"type":"fact","id":"FACT-a","dryRun":true}',
    );
  });

  test("marks placeholder retries as requiring fill before sending", () => {
    const line = refusalRetryText(
      undefined,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: {
              type: "req",
              id: "REQ-a",
              properties: { origin: { ref: "<the person's words>" } },
            },
            reason: "The same input with Kibi's fixes applied.",
          },
        ],
      },
      "Tool kb_upsert failed: [VALIDATION_FAILED] missing origin.ref",
    );
    expect(line).toStartWith(
      "Corrected input (fill each <placeholder> before sending): kb_upsert ",
    );
  });

  test("says what to correct beside a retry that keeps a value as sent", () => {
    const line = refusalRetryText(
      undefined,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: { type: "fact", id: "FACT-a" },
            reason:
              "Not ready to send: Correct value_int: it must be an integer.",
          },
        ],
      },
      "Tool kb_upsert failed: [VALIDATION_FAILED] value_int",
    );
    expect(line).toBe(
      'Corrected input (Not ready to send: Correct value_int: it must be an integer.): kb_upsert {"type":"fact","id":"FACT-a"}',
    );
  });

  test("omits lossy retries and avoids duplicating already-printed JSON", () => {
    const lossy = refusalRetryText(
      undefined,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: { type: "fact", id: "FACT-a" },
            reason: `${LOSSY_RETRY_REASON} extra`,
          },
        ],
      },
      "Tool kb_upsert failed: [VALIDATION_FAILED] unknown field",
    );
    expect(lossy).toBeUndefined();

    const duplicate = refusalRetryText(
      undefined,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: { type: "fact", id: "FACT-a" },
            reason: "The same input with Kibi's fixes applied.",
          },
        ],
      },
      'Tool kb_upsert failed: kb_upsert {"type":"fact","id":"FACT-a"}',
    );
    expect(duplicate).toBeUndefined();
  });

  test("returns undefined for hosts that read structuredContent", () => {
    const fakeServer = {
      server: { getClientVersion: () => ({ name: "claude-code" }) },
    } as never;
    const line = refusalRetryText(
      fakeServer,
      {
        nextActions: [
          {
            operation: "kb_upsert",
            input: { type: "fact", id: "FACT-a" },
            reason: "The same input with Kibi's fixes applied.",
          },
        ],
      },
      "Tool kb_upsert failed: [VALIDATION_FAILED] bad value",
    );
    expect(line).toBeUndefined();
  });

  test("offers no line for an action that lacks a part of the call", () => {
    const action = {
      operation: "kb_upsert",
      input: { id: "FACT-a" },
      reason: "r",
    };
    for (const nextActions of [
      undefined,
      [],
      [{ ...action, operation: undefined }],
      [{ ...action, input: undefined }],
      [{ ...action, reason: undefined }],
    ]) {
      expect(
        refusalRetryText(
          undefined,
          nextActions === undefined ? {} : { nextActions },
          "failed",
        ),
      ).toBeUndefined();
    }
  });

  test("asks to fill in only a real placeholder", () => {
    const labelOf = (value: string) =>
      refusalRetryText(
        undefined,
        {
          nextActions: [
            { operation: "kb_upsert", input: { value }, reason: "r" },
          ],
        },
        "failed",
      )?.split(":")[0];
    for (const value of ["<x>", "<the person's words>", "a <b c> d"])
      expect(labelOf(value)).toBe(
        "Corrected input (fill each <placeholder> before sending)",
      );
    for (const value of ["<redacted>", "<>", "a > b", "a < b", "x>"])
      expect(labelOf(value)).toBe("Corrected input");
  });

  test("names a workspace file relative to the workspace, as the envelope does", () => {
    const envelope = toKibiResult(
      { name: "kb_upsert", effects: [] } as unknown as RuntimeOperationSpec<
        unknown,
        unknown
      >,
      null,
      {
        status: "error",
        workspaceRoot: "/workspace",
        nextActions: [
          {
            operation: "kb_upsert",
            input: { document: { path: "/workspace/.kb/facts/FACT-a.md" } },
            reason: "r",
            required: true,
          },
        ],
      },
    );
    expect(refusalRetryText(undefined, envelope, "failed")).toBe(
      'Corrected input: kb_upsert {"document":{"path":".kb/facts/FACT-a.md"}}',
    );
  });
});
