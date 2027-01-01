/**
 * Code that got its behaviour before its firm rule was recorded, named in one
 * process wherever the rule is shown or written against. The consumer suite
 * code-predates-record.test.ts drives the same through the installed
 * commands.
 */
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { firmStatementLines } from "@getkibi/agent-core/decision-guard";
import {
  codePredatingRecord,
  readEntitySummary,
} from "@getkibi/agent-core/knowledge-index";
import { extractFromMarkdown } from "../../src/extractors/markdown.js";
import {
  IMPLEMENTED_BY_DEPS,
  type ImplementedByDeps,
  executeUpsertRequest,
  predatingCodeWarnings,
} from "../../src/operations/mutation/implemented-by.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../src/operations/mutation/types.js";
import { executeSearch } from "../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import type {
  OperationContext,
  PrologSearchQueryInput,
} from "../../src/public/operations/runtime-types.js";
import type { OperationResult } from "../../src/public/operations/types.js";
import { conflictRef } from "../../src/signoff/collect.js";
import { renderQuestionsMarkdownBody } from "../../src/signoff/markdown.js";
import type { SignoffQuestions } from "../../src/signoff/model.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline to the browser.";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;

let root: string;
let behaviour: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

const requirement = (id: string) =>
  `---\nid: ${id}\ntitle: ${STATEMENT}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-predating-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write("src/serve.ts", SERVE("inline"));
  commit("feat: serve documents inline");
  write("src/serve.ts", SERVE("attachment"));
  behaviour = commit("fix: serve documents as attachments");
  write(".kb/manifest.json", "{}\n");
  write(`.kb/requirements/${ID}.md`, requirement(ID));
  // A second rule with no linked code, and a symbol whose span is stored.
  write(".kb/requirements/REQ-unlinked.md", requirement("REQ-unlinked"));
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    sourceLine: 1\n    sourceEndLine: 3\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("docs: record the inline rule");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("code older than its rule, in process", () => {
  test("is found for linked code and not for a rule with none", () => {
    expect(codePredatingRecord(root, readEntitySummary(root, ID))?.commit).toBe(
      behaviour,
    );
    expect(
      codePredatingRecord(root, readEntitySummary(root, "REQ-unlinked")),
    ).toBeUndefined();
  });

  test("a write on the rule's code or terms warns and names the commit", () => {
    const warnings = predatingCodeWarnings(
      root,
      {
        type: "req",
        id: "REQ-names",
        properties: {},
        implementedBy: [
          { sourceFile: "src/serve.ts", symbol: "serveDocument" },
          { sourceFile: "../outside.ts", symbol: "serveDocument" },
        ],
      } as unknown as UpsertInput,
      ["REQ-unlinked", "REQ-names"],
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`${ID} is firm`);
    expect(warnings[0]).toContain(behaviour);
    expect(
      predatingCodeWarnings(
        root,
        { type: "req", id: ID, properties: {} } as UpsertInput,
        [ID],
      ),
    ).toEqual([]);
  });

  test("the upsert result carries the warning", async () => {
    const result = await executeUpsertRequest(
      {
        type: "req",
        id: "REQ-names",
        properties: { title: "Names", status: "open" },
        implementedBy: [
          { sourceFile: "src/serve.ts", symbol: "serveDocument" },
        ],
      } as unknown as UpsertInput,
      {
        workspaceRoot: root,
        signal: new AbortController().signal,
        clock: () => new Date(0),
        fs: nodeFilesystem,
      },
      {
        ...IMPLEMENTED_BY_DEPS,
        execute: async () =>
          ({
            content: [],
            structuredContent: {
              created: 1,
              updated: 0,
              relationships_created: 0,
              warnings: [],
            } as UpsertPayload,
          }) as OperationResult<UpsertPayload>,
        validate: (async (input: UpsertInput) => ({
          validated: {
            entity: { id: input.id, type: input.type },
            relationships: [],
          },
        })) as unknown as ImplementedByDeps["validate"],
        storedSymbols: async () => [],
        captureReads: () => undefined,
        quantityWarnings: () => [],
        schemaObjects: async () => undefined,
        pluginDeclarations: async () => ({
          candidates: [],
          aliases: new Map(),
        }),
      } as ImplementedByDeps,
    );
    const text = result.content.map((part) => part.text).join("\n");
    expect(text).toContain("A no-conflict outcome compares records, not code");
    expect(text).toContain(behaviour);
  });

  test("search says the card was not checked against the code", async () => {
    const answers = await import("../../src/search-answer.js");
    const answer = spyOn(answers, "buildSearchAnswer").mockResolvedValue({
      governing: [{ id: ID }, { id: "REQ-unlinked" }],
      ungoverned: [],
    } as never);
    const entities = [
      { id: ID, type: "req", title: STATEMENT, status: "open" },
    ];
    const result = await executeSearch({ query: "document inline" }, {
      workspaceRoot: root,
      signal: new AbortController().signal,
      clock: () => new Date(0),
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
    answer.mockRestore();
    const content = result.structuredContent as never as {
      results: Array<{ entity: { id: string }; reasons: string[] }>;
      answer: { governing: Array<{ id: string; codeNote?: string }> };
    };
    const note = `got its current behaviour in ${behaviour}`;
    expect(content.answer.governing[0]?.codeNote).toContain(note);
    expect(content.answer.governing[1]?.codeNote).toBeUndefined();
    expect(content.results[0]?.reasons.join("\n")).toContain(note);
  });

  test("a signoff question names the commit behind the conflicting code", () => {
    const extracted = extractFromMarkdown(
      path.join(root, `.kb/requirements/${ID}.md`),
    ).entity;
    const ref = conflictRef(root, extracted);
    expect(ref.codeOrigin).toStartWith("src/serve.ts: ");
    expect(ref.codeOrigin).toContain(behaviour);
    expect(
      conflictRef(root, { ...extracted, id: "REQ-unlinked" }).codeOrigin,
    ).toBeUndefined();
    // Code with no stored span and no history of its own has no commit to name.
    const symbols = readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8");
    write(
      ".kb/symbols.yaml",
      `${symbols}  - id: SYM-loose\n    title: loose\n    sourceFile: src/untracked.ts\n    relationships:\n      - type: implements\n        target: REQ-loose\n`,
    );
    const loose = conflictRef(root, { ...extracted, id: "REQ-loose" });
    write(".kb/symbols.yaml", symbols);
    expect(loose.codeOrigin).toBeUndefined();
    const text = renderQuestionsMarkdownBody({
      kind: "questions",
      level: "test",
      generatedAt: "2026-01-01",
      notes: [],
      questions: [
        {
          number: 1,
          statement: "Should documents be attachments?",
          conflicts: [ref, { ...ref, codeOrigin: undefined }],
        },
      ],
    } as unknown as SignoffQuestions);
    expect(text.match(/Its code now: /g)).toHaveLength(1);
    expect(text).toContain(behaviour);
  });

  test("a rule not committed yet names the commit behind its code", () => {
    write(".kb/requirements/REQ-draft.md", requirement("REQ-draft"));
    const lines = firmStatementLines(root, ["REQ-draft"], "src/serve.ts");
    rmSync(path.join(root, ".kb/requirements/REQ-draft.md"));
    expect(lines.join("\n")).toContain("REQ-draft is not committed yet");
    expect(lines.join("\n")).toContain(behaviour);
  });
});
