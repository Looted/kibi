/**
 * Search and query say when a firm rule was recorded after its code got its
 * current behaviour: the exact note, where it is put, and where it is not.
 */
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  executeQuery,
  executeSearch,
} from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type {
  OperationContext,
  PrologSearchQueryInput,
} from "../../../src/public/operations/runtime-types.js";
import * as answers from "../../../src/search-answer.js";

const STATEMENT = "A document file must be served inline to the browser.";
const SERVE = (name: string, disposition: string) =>
  `export function ${name}(file: string): string {\n  return \`${disposition}; filename=\${file}\`;\n}\n`;
const IDS = ["REQ-inline", "REQ-inline-preview", "REQ-unlinked"] as const;

let root: string;
let commit: string;
let date: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: "2026-03-04T10:00:00Z",
      GIT_COMMITTER_DATE: "2026-03-04T10:00:00Z",
    },
  }).trim();
}

function save(message: string): void {
  git("add", "-A");
  git("commit", "-q", "-m", message);
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-predating-note-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write("src/serve.ts", SERVE("serve", "inline"));
  write("src/preview.ts", SERVE("preview", "inline"));
  save("feat: serve documents inline");
  write("src/serve.ts", SERVE("serve", "attachment"));
  write("src/preview.ts", SERVE("preview", "attachment"));
  save("fix: serve documents as attachments");
  commit = git("rev-parse", "--short", "HEAD");
  date = git("log", "-1", "--format=%cs");
  write(".kb/manifest.json", "{}\n");
  for (const id of IDS)
    write(
      `.kb/requirements/${id}.md`,
      `---\nid: ${id}\ntitle: ${STATEMENT}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
  const symbol = (name: string, file: string, id: string) =>
    `  - id: SYM-${name}\n    title: ${name}\n    sourceFile: ${file}\n    sourceLine: 1\n    sourceEndLine: 3\n    relationships:\n      - type: implements\n        target: ${id}\n`;
  write(
    ".kb/symbols.yaml",
    `symbols:\n${symbol("serve", "src/serve.ts", IDS[0])}${symbol("preview", "src/preview.ts", IDS[1])}`,
  );
  save("docs: record the inline rules");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const entity = (id: string) => ({
  id,
  type: "req",
  title: STATEMENT,
  status: "open",
  firmness: "firm",
});

function context(
  ids: readonly string[],
  workspaceRoot = root,
): OperationContext {
  const entities = ids.map(entity);
  return {
    workspaceRoot,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-02T00:00:00Z"),
    fs: nodeFilesystem,
    prolog: {
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
      queryEntities: async () => ({ entities, count: entities.length }),
      searchEntities: async (input: PrologSearchQueryInput) => ({
        entities: entities.slice(input.offset, input.offset + input.limit),
        count: entities.length,
      }),
    },
  } as never;
}

type Found = {
  results: Array<{ entity: { id: string }; reasons: string[] }>;
  answer: { governing: Array<Record<string, unknown>> };
};

async function search(ids: readonly string[], workspaceRoot = root) {
  const answer = spyOn(answers, "buildSearchAnswer").mockResolvedValue({
    governing: ids.map((id) => ({ id })),
    ungoverned: [],
  } as never);
  const result = await executeSearch(
    { query: "document inline" },
    context(ids, workspaceRoot),
  );
  answer.mockRestore();
  return {
    text: result.content.map((part) => part.text).join("\n"),
    found: result.structuredContent as never as Found,
  };
}

const note = (file: string, id: string, recorded: string) =>
  `not checked against code: ${file} got its current behaviour in ${commit} "fix: serve documents as attachments" (${date}), before ${id} was recorded (${recorded}); not doubt`;

describe("the note on a rule newer than its code", () => {
  test("kb_query by id carries it beside the row", async () => {
    const result = await executeQuery(
      { id: "REQ-inline" },
      context(["REQ-inline"]),
    );
    const rows = (
      result.structuredContent as never as {
        entities: Array<Record<string, unknown>>;
      }
    ).entities;
    expect(rows[0]).toMatchObject({ id: "REQ-inline", title: STATEMENT });
    expect(rows[0]?.codeNote).toStartWith(
      "not checked against code: src/serve.ts got its current behaviour in ",
    );
    expect(rows[0]?.codeNote).toContain(commit);
    expect(rows[0]?.doubt).toBeUndefined();
    const plain = await executeQuery(
      { id: "REQ-unlinked" },
      context(["REQ-unlinked"]),
    );
    expect(
      (plain.structuredContent as never as { entities: object[] }).entities[0],
    ).not.toHaveProperty("codeNote");
  });

  test("kb_search appends it to each such card, the answer and the text", async () => {
    const { text, found } = await search(IDS);
    const [first, second, third] = found.answer.governing;
    const notes = [first?.codeNote, second?.codeNote] as string[];
    const recorded = /was recorded \((\d{4}-\d\d-\d\d)\)/.exec(
      notes[0] ?? "",
    )?.[1] as string;
    expect(notes[0]).toContain("src/serve.ts got its current behaviour");
    expect(notes[1]).toContain("src/preview.ts got its current behaviour");
    expect(notes[0]).toContain(`(${date}), before REQ-inline was recorded`);
    expect(recorded).toBe(date);
    expect(first).toEqual({ id: "REQ-inline", codeNote: notes[0] });
    expect(third).toEqual({ id: "REQ-unlinked" });
    const card = (id: string) =>
      found.results.find((row) => row.entity.id === id)?.reasons ?? [];
    const reasons = card("REQ-inline");
    expect(reasons.length).toBeGreaterThan(1);
    expect(reasons.at(-1)).toBe(notes[0] as string);
    expect(card("REQ-unlinked").join("\n")).not.toContain("not checked");
    expect(reasons.slice(0, -1)).toContain("linked to code here");
    expect(notes[0]).toBe(
      note("src/serve.ts", "REQ-inline", recorded) as string,
    );
    expect(text).toContain(
      ` REQ-inline is ${notes[0]}. REQ-inline-preview is ${notes[1]}.`,
    );
  });

  test("kb_search says nothing of it where no rule is newer than its code", async () => {
    const bare = mkdtempSync(path.join(tmpdir(), "kibi-predating-none-"));
    try {
      mkdirSync(path.join(bare, ".kb/requirements"), { recursive: true });
      writeFileSync(
        path.join(bare, ".kb/requirements/REQ-unlinked.md"),
        `---\nid: REQ-unlinked\ntitle: ${STATEMENT}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
      );
      const { text, found } = await search(["REQ-unlinked"], bare);
      expect(text).not.toContain("not checked against code");
      expect(text).toEndWith("Governing: REQ-unlinked.");
      expect(found.answer.governing).toEqual([{ id: "REQ-unlinked" }]);
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});
