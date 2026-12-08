import { describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import { executeSearch } from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import * as answers from "../../../src/search-answer.js";
import type {
  OperationContext,
  PrologSearchQueryInput,
} from "../../../src/public/operations/runtime-types.js";

const STATEMENT = "The webhook secret keeps a default value.";

function entity(id: string, title: string) {
  return { id, type: "req", title, status: "open", firmness: "firm" };
}

async function search(root: string): Promise<{
  text: string;
  results: Array<{ entity: { id: string }; reasons: string[] }>;
  answer?: { governing: Array<{ id: string; doubt?: string }> };
}> {
  const entities = [
    entity("REQ-webhook-secret", "The webhook secret keeps a default value"),
    entity("REQ-webhook-signature", "Webhook requests carry a signature"),
  ];
  const result = await executeSearch({ query: "webhook secret default" }, {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
      searchEntities: async (input: PrologSearchQueryInput) => ({
        entities: entities.slice(input.offset, input.offset + input.limit),
        count: entities.length,
      }),
    },
  } as OperationContext);
  return {
    text: result.content.map((part) => part.text).join("\n"),
    results: (result.structuredContent as never as { results: never[] })
      .results,
    answer: (result.structuredContent as never as { answer?: never }).answer,
  };
}

describe("kb_search marks a firm requirement the code contradicts", () => {
  test("its card leads with the doubt, and the text says it is not support", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-search-doubt-"));
    try {
      mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
      for (const [id, statement] of [
        ["REQ-webhook-secret", STATEMENT],
        ["REQ-webhook-signature", "Webhook requests carry a signature."],
      ])
        writeFileSync(
          path.join(root, ".kb", "requirements", `${id}.md`),
          `---\nid: ${id}\ntitle: ${statement}\nstatus: open\nfirmness: firm\nsemantic_text: ${statement}\n---\n\n${statement}\n`,
        );
      const before = await search(root);
      expect(before.text).not.toContain("In doubt:");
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
          note: "default:\n undefined",
          statementHash: firmEditStatementHash(STATEMENT),
          codeHash: "sha256:x",
          startLine: 1,
          endLine: 1,
          recordedAt: "2026-12-02T00:00:00.000Z",
        }),
      );
      const answer = spyOn(answers, "buildSearchAnswer").mockResolvedValue({
        governing: [
          { id: "REQ-webhook-secret" },
          { id: "REQ-webhook-signature" },
        ],
        ungoverned: [],
      } as never);
      const after = await search(root);
      answer.mockRestore();
      expect(after.answer?.governing[0]?.doubt).toStartWith(
        "in doubt: the code was recorded as contradicting it",
      );
      expect(after.answer?.governing[1]?.doubt).toBeUndefined();
      expect(after.text).toContain(
        "In doubt: REQ-webhook-secret (the code was recorded as contradicting it). A record in doubt is not support for a change: ask the person which holds.",
      );
      const card = after.results.find(
        (row) => row.entity.id === "REQ-webhook-secret",
      );
      expect(card?.reasons[0]).toBe(
        "in doubt: the code was recorded as contradicting it (webhookSecret in src/config.ts: default: undefined); not support for a change: ask the person which holds",
      );
      const other = after.results.find(
        (row) => row.entity.id === "REQ-webhook-signature",
      );
      expect(
        other?.reasons.some((reason) => reason.startsWith("in doubt")),
      ).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
