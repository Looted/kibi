/**
 * Reading a write under another spelling leaves the caller's input as sent:
 * each writing operation runs end to end, in a workspace of its own, on an
 * input the caller holds and nothing may change.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { executeOperation } from "../../src/cli-protocol.js";
import type { OperationName } from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";

type Input = Record<string, unknown>;

/** `value` with every object and array in it frozen, so a write to it throws. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const entry of Object.values(value)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");
const STATEMENT = "API keys must expire ninety days after they are created.";

let workspace: string;

beforeAll(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-unchanged-"));
  const write = (file: string, content: string) => {
    mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
    writeFileSync(path.join(workspace, file), content);
  };
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, {
      cwd: workspace,
      stdio: "pipe",
      timeout: 180_000,
    });
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  write(
    "src/keys.ts",
    "export function expireKey(): boolean { return true; }\n",
  );
  write(
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  run("git", ["add", "-A"]);
  run("git", [
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "--no-verify",
    "-q",
    "-m",
    "base",
  ]);
  run("node", [KIBI_CLI, "sync"]);
}, 600_000);

afterAll(() => {
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: workspace,
    timeout: 60_000,
  });
  rmSync(workspace, { recursive: true, force: true });
}, 180_000);

/** Run one operation on `input` as `kibi <route> --input` does. */
async function call(operation: OperationName, input: Input) {
  const spec = await loadOperationSpec(operation);
  const runtime = createCliRuntime({ workspaceRoot: workspace });
  const context = await runtime.open(spec, { workspaceRoot: workspace });
  const executed = await executeOperation(operation, input, context);
  if (executed.exitCode === 0 && spec.effects.includes("kb-write"))
    await runtime.afterSuccess(spec, context);
  await runtime.close(context, { status: "success", result: executed });
  return JSON.parse(executed.stdout as string) as {
    status: string;
    data: { aliasesApplied?: string[] } | null;
    error?: { message: string };
  };
}

const review = {
  requirementId: "REQ-key-expiry",
  symbol: "expireKey",
  verdict: "keeps",
  note: "the change keeps it",
};

/**
 * One input per way an operation rewrites what it was sent, each holding the
 * rewritten value inside an object or an array where the operation takes one,
 * and whether the call is accepted.
 */
const CALLS: ReadonlyArray<
  readonly [string, OperationName, "accepted" | "refused", Input]
> = [
  [
    "kb_upsert, fields beside properties and rows",
    "kb_upsert",
    "accepted",
    {
      type: "symbol",
      id: "SYM-expire-key",
      title: "expireKey",
      status: "active",
      sourceFile: "src/keys.ts",
      body: "prose",
      relationships: [{ type: "implements", target: "REQ-key-expiry" }],
    },
  ],
  [
    "kb_upsert, a planned fact, and a file under another name",
    "kb_upsert",
    "refused",
    {
      type: "req",
      id: "REQ-key-expiry",
      implementedBy: [{ symbol: "expireKey", file: "src/keys.ts" }],
      plannedFacts: [
        {
          type: "fact",
          id: "FACT-a",
          title: "a",
          fact_kind: "subject",
          relationships: [{ type: "relates_to", target: "REQ-absent" }],
        },
      ],
    },
  ],
  [
    "kb_upsert, forms that differ",
    "kb_upsert",
    "refused",
    {
      type: "req",
      id: "REQ-a",
      properties: { title: "a", tags: ["x"], origin: { kind: "agent" } },
      title: "b",
      tags: ["y"],
      origin: { kind: "human" },
    },
  ],
  [
    "kb_record, nested spellings",
    "kb_record",
    "accepted",
    {
      statement: "Expired keys must be refused at every request.",
      rationale: "A stale key was accepted after its owner had left.",
      code: [{ sourceFile: "src/keys.ts", symbol: "expireKey" }],
      origin: { kind: "agent" },
      rests_on: ["keys carry their creation time"],
    },
  ],
  [
    "kb_delete, an empty list and target rows",
    "kb_delete",
    "accepted",
    {
      ids: [],
      relationships: [
        {
          type: "implements",
          from: "SYM-expire-key",
          target: "REQ-key-expiry",
        },
      ],
    },
  ],
  [
    "kb_supersede, rests_on, saidBy and quote",
    "kb_supersede",
    "accepted",
    {
      from: "REQ-key-expiry",
      to: "REQ-key-expiry-short",
      statement: "API keys must expire thirty days after they are created.",
      why: "The security review on Monday asked for a much shorter life than ninety days.",
      saidBy: "user",
      quote: "thirty days from now on",
      restsOn: ["keys carry their creation time"],
    },
  ],
  [
    "kb_review_firm_edit, a flat review",
    "kb_review_firm_edit",
    "refused",
    { ...review, file: "src/keys.ts", dryRun: true },
  ],
  [
    "kb_review_firm_edit, a file under another name in reviews",
    "kb_review_firm_edit",
    "refused",
    { reviews: [{ ...review, path: "src/keys.ts" }], note: "n", dryRun: true },
  ],
];

describe("a write leaves the caller's input unchanged", () => {
  test.each(CALLS)(
    "%s",
    async (_name, operation, outcome, raw) => {
      const sent = structuredClone(raw);
      const spec = await loadOperationSpec(operation);
      const answer = await call(operation, deepFreeze(raw));
      expect(answer.status === "error", answer.error?.message).toBe(
        outcome === "refused",
      );
      expect(raw).toEqual(sent);
      // The call did read another spelling: it says so, or it was rewritten.
      const read = spec.inputRecovery?.normalize?.(raw);
      expect(
        (read?.applied.length ?? 0) + (read?.conflicts?.length ?? 0),
      ).toBeGreaterThan(0);
      expect(read?.input).not.toBe(raw);
    },
    600_000,
  );

  // The check the calls above rest on: a change to what was sent is refused.
  test("a change to an input the caller holds would be refused", () => {
    const raw = deepFreeze({ code: [{ sourceFile: "src/keys.ts" }] });
    expect(() => {
      (raw.code[0] as Input).file = "src/keys.ts";
    }).toThrow(TypeError);
  });
});
