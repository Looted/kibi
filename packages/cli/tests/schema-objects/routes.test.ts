/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.

/*
 * The review routes over a schema object: a receipt and a sibling verdict.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  REVIEW_FIRM_EDIT_DEPS,
  type ReviewFirmEditDeps,
  executeReviewFirmEdit,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";

const STATEMENT = "Every write route records who asked.";
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function write(root: string, file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

function workspace(linked = true): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-schema-review-"));
  roots.push(root);
  write(
    root,
    ".kb/requirements/REQ-firm.md",
    `---\nid: REQ-firm\ntitle: t\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    root,
    ".kb/symbols.yaml",
    linked
      ? "symbols:\n  - id: SYM-a\n    title: table a\n    sourceFile: db/001.sql\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-firm\n"
      : "symbols: []\n",
  );
  write(root, "db/001.sql", "create table a(x int);\n");
  return root;
}

const entity = (id: string, type: string, extra: object = {}) => ({
  id,
  type,
  title: id,
  status: "active",
  created_at: "",
  updated_at: "",
  source: `.kb/${type}/${id}.md`,
  ...extra,
});

const record = (links: string[]): ExtractionResult => ({
  entity: { ...entity("SYM-a", "symbol"), title: "table a" },
  sourceFile: "db/001.sql",
  relationships: links.map((to) => ({
    type: to.startsWith("REQ-") ? "implements" : "covered_by",
    from: "SYM-a",
    to,
  })),
});

type Code = Awaited<
  ReturnType<NonNullable<ReviewFirmEditDeps["schemaObject"]>>
>;

function deps(
  code: Code,
  asked: unknown[] = [],
  head: ExtractionResult[] = [],
): ReviewFirmEditDeps {
  return {
    ...REVIEW_FIRM_EDIT_DEPS,
    symbolsOf: async () => [],
    indexedSymbols: () => [],
    headKnowledge: () => head,
    readHead: () => undefined,
    readStaged: (root, file) =>
      file.endsWith("REQ-firm.md") ? undefined : "create table a(x int);\n",
    siblingKnowledge: () => [
      record(["REQ-firm"]),
      {
        entity: entity("REQ-firm", "req", {
          semantic_inventory: [{ subjects: ["s"] }],
        }),
        relationships: [],
      },
      {
        entity: entity("REQ-other", "req", {
          semantic_inventory: [{ subjects: ["s"] }],
          semantic_text: STATEMENT,
        }),
        relationships: [],
      },
    ],
    changedGate: async () => ({
      exitCode: 0,
      stdout: JSON.stringify({ structuredContent: { messages: [] } }),
    }),
    schemaObject: async (...input) => {
      asked.push(input.slice(1));
      return code;
    },
  };
}

const context = (root: string) => ({ workspaceRoot: root }) as OperationContext;

const keeps = {
  requirementId: "REQ-firm",
  sourceFile: "db/001.sql",
  symbol: "table a",
  verdict: "keeps",
  note: "The table still records who asked.",
  statementVersion: firmEditStatementVersion(STATEMENT),
} as const;

const sibling = {
  requirementId: "REQ-other",
  sourceFile: "db/001.sql",
  symbol: "table a",
  verdict: "sibling_not_applicable",
  note: "The other rule is about routes and not this table.",
} as const;

async function receipt(
  review: typeof keeps | typeof sibling,
  with_: ReviewFirmEditDeps,
  root = workspace(),
): Promise<Record<string, unknown>> {
  const result = await executeReviewFirmEdit(
    { reviews: [review] },
    context(root),
    with_,
  );
  const content = result.structuredContent as unknown as {
    receipts?: Record<string, unknown>[];
    siblingReviews?: Record<string, unknown>[];
  };
  return (content.receipts?.[0] ?? content.siblingReviews?.[0]) as Record<
    string,
    unknown
  >;
}

describe("a review of a schema object", () => {
  test("binds to the definition hash the route is told", async () => {
    const asked: unknown[] = [];
    const found = await receipt(keeps, deps({ hash: "abc" }, asked));
    expect(found.codeHash).toBe("abc");
    expect(asked).toEqual([["db/001.sql", "table a", false]]);
    expect((await receipt(sibling, deps({ hash: "abc" }))).codeHash).toBe(
      "abc",
    );
  });

  test("of a dropped object binds to removed code", async () => {
    for (const review of [keeps, sibling])
      expect((await receipt(review, deps({ hash: undefined }))).codeHash).toBe(
        FIRM_EDIT_REMOVED_CODE_HASH,
      );
  });

  test("is refused with the reason the object cannot be read", async () => {
    for (const review of [keeps, sibling])
      await expect(receipt(review, deps("no plugin here"))).rejects.toThrow(
        "table a in db/001.sql cannot be reviewed: no plugin here",
      );
  });

  test("of a removed link needs no schema, and of no link is refused", async () => {
    const root = workspace(false);
    const head = [record(["REQ-firm"])];
    expect(
      (await receipt(keeps, deps("no plugin here", [], head), root)).codeHash,
    ).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
    await expect(
      receipt(keeps, deps({ hash: "abc" }), workspace(false)),
    ).rejects.toThrow("table a in db/001.sql does not implement REQ-firm.");
    await expect(
      receipt(keeps, deps({ hash: "abc" }), workspace(false)),
    ).rejects.toThrow('reviews[0].symbol = "table a"');
  });
});
