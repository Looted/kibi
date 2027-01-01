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
 * What the commit gate hands the file-level gate and the sibling rules for a
 * schema object.
 */
import { describe, expect, test } from "bun:test";
import { FIRM_EDIT_REMOVED_CODE_HASH } from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import { createFirmEditGateDiagnostics } from "../../src/public/impact/firm-edit-gate.js";
import { stagedFirmEditGateOptions } from "../../src/public/impact/firm-edit-staged.js";
import {
  createSiblingRuleDiagnostics,
  siblingCodeReader,
  siblingReviewPath,
} from "../../src/public/impact/sibling-rules.js";
import {
  NO_SCHEMA_GATE,
  withSchemaChanges,
} from "../../src/schema-objects/gate.js";

const STATEMENT = "Every write route records who asked.";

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

describe("what the file-level gates leave to the schema gate", () => {
  const base = record(["REQ-firm"]);

  const change = {
    sourceFile: "db/001.sql",
    symbol: "table a",
    requirementIds: ["REQ-firm"],
  };

  /** The gate's options of a change that holds no declaration at all. */
  const options = (changed: (typeof change)[], unstaged: string[] = []) =>
    stagedFirmEditGateOptions({
      sourceFiles: [],
      unreadFiles: [{ path: "db/001.sql", status: "D", hunkRanges: [] }],
      extractAll: async () => [],
      extractBase: async () => [],
      changedPaths: new Set(["db/001.sql"]),
      knowledge: [base],
      readBaseKnowledge: () => [base],
      readChanged: () => undefined,
      readBase: () => undefined,
      readContent: () => undefined,
      readReceipt: () => undefined,
      hasUnstagedChanges: (file) => file === "src/a.ts",
    }).then((read) =>
      withSchemaChanges(
        { ...NO_SCHEMA_GATE, changed, unstaged: new Set(unstaged) },
        read,
      ),
    );

  test("changed objects are edited code, and unread migrations unstaged", async () => {
    const judged = await options([change], ["db/001.sql"]);
    expect(judged.removedSymbols).toEqual([change]);
    expect(
      ["src/a.ts", "db/001.sql", "x"].map((file) =>
        judged.hasUnstagedChanges?.(file),
      ),
    ).toEqual([true, true, false]);
    // Options that say nothing of either take the gate's.
    const bare = withSchemaChanges(NO_SCHEMA_GATE, {} as never);
    expect(bare.removedSymbols).toEqual([]);
    expect(bare.hasUnstagedChanges?.("x")).toBe(false);
  });

  test("a finding says what changed in a schema object", async () => {
    const firm = {
      entity: entity("REQ-firm", "req", {
        status: "open",
        firmness: "firm",
        semantic_text: STATEMENT,
      }),
      relationships: [],
    } as ExtractionResult;
    const found = async (changed: string | undefined) => {
      const gate = await options([
        { ...change, ...(changed ? { change: changed } : {}) },
      ]);
      return createFirmEditGateDiagnostics({
        ...gate,
        readRequirement: () => firm.entity,
        readRequirementText: () => STATEMENT,
        requirementChanged: () => false,
      })[0]?.message;
    };
    expect(await found("made by db/002.sql")).toContain(
      "), made by db/002.sql.",
    );
    expect(await found(undefined)).not.toContain("made by");
  });

  test("a sibling verdict binds to the object's hash, else the file's", async () => {
    const hash = siblingCodeReader({
      readFile: () => undefined,
      declarationsOf: async () => [],
      schema: {
        hashOf: async (file) => (file === "a.sql" ? "object" : undefined),
      },
    });
    expect(await hash("a.sql", "table a")).toBe("object");
    expect(await hash("a.ts", "f")).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
  });

  test("a sibling verdict goes stale with the object, not with its file", async () => {
    const reviewed = JSON.stringify({
      version: 1,
      requirementId: "REQ-other",
      sourceFile: "db/001.sql",
      symbol: "table a",
      verdict: "not_applicable",
      note: "n",
      statementHash: "s",
      codeHash: "old",
      recordedAt: "",
    });
    const knowledge = [
      base,
      ...["REQ-firm", "REQ-other"].map((id) => ({
        entity: entity(id, "req", {
          semantic_inventory: [{ subjects: ["s"] }],
        }),
        relationships: [],
      })),
    ];
    const found = (edited: boolean | undefined, changedPaths: string[]) =>
      createSiblingRuleDiagnostics({
        knowledge,
        readBaseKnowledge: () => knowledge,
        changedPaths: new Set(changedPaths),
        edited: () => edited,
        codeHash: async () => "new",
        readRequirementText: () => STATEMENT,
        readReview: (file) =>
          file === siblingReviewPath("REQ-other", "db/001.sql", "table a")
            ? reviewed
            : undefined,
      });
    expect(await found(undefined, [])).toEqual([]);
    expect(await found(false, ["db/001.sql"])).toEqual([]);
    expect(await found(true, [])).toHaveLength(1);
    expect(await found(undefined, ["db/001.sql"])).toHaveLength(1);
  });
});
