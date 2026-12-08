import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import { executeQuery } from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";

const STATEMENT = "The webhook secret keeps a default value.";

async function lookup(root: string, id: string | undefined) {
  const rows = [
    {
      id: "REQ-webhook-secret",
      type: "req",
      title: "Secret",
      status: "open",
      firmness: "firm",
    },
  ];
  const result = await executeQuery(
    { type: "req", ...(id === undefined ? {} : { id }) },
    {
      workspaceRoot: root,
      signal: new AbortController().signal,
      clock: () => new Date("2026-12-02T00:00:00Z"),
      fs: nodeFilesystem,
      prolog: {
        query: async () => ({ success: true, bindings: {} }),
        queryEntities: async () => ({ entities: rows, count: rows.length }),
      },
    } as unknown as OperationContext,
  );
  return {
    text: result.content.map((part) => part.text).join("\n"),
    entity: (
      result.structuredContent as unknown as {
        entities: Array<Record<string, unknown>>;
      }
    ).entities[0],
  };
}

describe("kb_query marks a firm requirement in doubt", () => {
  test("a lookup by id carries the doubt; a list page does not read it", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-query-doubt-"));
    try {
      mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
      writeFileSync(
        path.join(root, ".kb", "requirements", "REQ-webhook-secret.md"),
        `---\nid: REQ-webhook-secret\ntitle: Secret\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
      );
      expect(
        (await lookup(root, "REQ-webhook-secret")).entity?.doubt,
      ).toBeUndefined();
      const mark = codeContradictionPath(
        "REQ-webhook-secret",
        "src/config.ts",
        "webhookSecret",
      ) as string;
      mkdirSync(path.dirname(path.join(root, mark)), { recursive: true });
      writeFileSync(
        path.join(root, mark),
        serializeCodeContradiction({
          version: 1,
          requirementId: "REQ-webhook-secret",
          sourceFile: "src/config.ts",
          symbol: "webhookSecret",
          note: "default: undefined",
          statementHash: firmEditStatementHash(STATEMENT),
          codeHash: "sha256:x",
          startLine: 1,
          endLine: 1,
          recordedAt: "2026-12-02T00:00:00.000Z",
        }),
      );
      const doubted = await lookup(root, "REQ-webhook-secret");
      expect(doubted.entity?.doubt).toBe(
        "in doubt: the code was recorded as contradicting it (webhookSecret in src/config.ts: default: undefined); not support for a change: ask the person which holds",
      );
      expect(doubted.text).toContain(
        "REQ-webhook-secret is in doubt: the code was recorded as contradicting it",
      );
      expect((await lookup(root, undefined)).entity?.doubt).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
