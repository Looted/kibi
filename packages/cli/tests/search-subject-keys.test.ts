// executable_for TEST-search-subject-keys
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  KIBI_PLUGIN_API_VERSION,
  SEARCH_HINTS_CAPABILITY_ID,
  SEARCH_RERANK_CAPABILITY_ID,
} from "@getkibi/plugin-sdk";

import { renderDiscoveryTable } from "../src/commands/discovery-table.js";
import {
  CARD_SUBJECTS_LEAD,
  CARD_SUBJECT_LIMIT,
  cardSubjectKeys,
  cardSubjectsNote,
} from "../src/decision-search.js";

const cli = path.resolve(import.meta.dir, "../bin/kibi");
let root: string;

const run = (command: string[], env: Record<string, string>, input = "") => {
  const done = Bun.spawnSync(command, {
    cwd: root,
    stdin: new TextEncoder().encode(input),
    env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1", ...env },
  });
  if (done.exitCode !== 0)
    throw new Error(`${command.join(" ")}: ${done.stderr}${done.stdout}`);
  return done.stdout.toString();
};

function write(relative: string, text: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function plugin(name: string, capability: string): void {
  write(
    `node_modules/${name}/package.json`,
    JSON.stringify({ name, version: "1.0.0", type: "module", main: "a.js" }),
  );
  write(
    `node_modules/${name}/a.js`,
    `export const kibiPlugin = {
  apiVersion: ${JSON.stringify(KIBI_PLUGIN_API_VERSION)},
  id: ${JSON.stringify(name)},
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { ${capability} },
};
`,
  );
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-subject-keys-"));
  write(
    "package.json",
    JSON.stringify({
      name: "consumer",
      version: "1.0.0",
      dependencies: { "test-hints": "1.0.0", "test-rerank": "1.0.0" },
      kibi: {
        plugins: [
          {
            package: "test-hints",
            capabilities: {
              [SEARCH_HINTS_CAPABILITY_ID]: { mode: "replace" },
            },
          },
          {
            package: "test-rerank",
            capabilities: {
              [SEARCH_RERANK_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
    }),
  );
  plugin(
    "test-hints",
    `searchHints: {
    id: "test.hints",
    model: "test",
    hint: ({ entities }) => ({
      hints: entities
        .map(({ id }) => ({ id, score: 0.5 }))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
    }),
  }`,
  );
  // Keeps the order and labels the answer with what the test asks for.
  plugin(
    "test-rerank",
    `searchRerank: {
    id: "test.rerank",
    model: "test",
    rerank: async ({ candidates }) => ({
      state: "kept",
      order: candidates.map(({ id }) => id),
      confidence: process.env.TEST_CONFIDENCE,
    }),
    status: async () => ({ state: "ready" }),
  }`,
  );
  run(["git", "init", "-q"], {});
  run([process.execPath, cli, "init"], {});
  write(
    ".kb/facts/FACT-tag-subject.md",
    "---\nid: FACT-tag-subject\ntitle: Tag limit\nstatus: active\nfact_kind: subject\nsubject_key: tags.per_organization_limit\ncanonical_key: tags.per_organization_limit\n---\nThe most tags one organization may keep, not the tags of one document.\n",
  );
  write(
    ".kb/requirements/REQ-tags.md",
    "---\nid: REQ-tags\ntitle: An organization keeps a bounded number of tags\nstatus: open\n---\nAn organization keeps at most fifty tags.\n",
  );
  write(
    ".kb/relationships/tags.yaml",
    "relationships:\n  - id: REL-tags\n    type: constrains\n    from: REQ-tags\n    to: FACT-tag-subject\n    created_at: 2026-01-01T00:00:00Z\n    created_by: test\n    source: test\n",
  );
  run(["git", "add", ".kb"], {});
  run([process.execPath, cli, "sync"], {});
}, 120_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

const search = (query: string, confidence: string) =>
  run(
    [process.execPath, cli, "search", "--input", "-"],
    { TEST_CONFIDENCE: confidence },
    JSON.stringify({ query }),
  );
const text = (query: string, confidence: string) =>
  run([process.execPath, cli, "search", query], {
    TEST_CONFIDENCE: confidence,
  });
const KEY = "tags.per_organization_limit";
const notes = (answer: string): string[] => JSON.parse(answer).data.notes ?? [];

describe("kibi search on an answer that may miss the question", () => {
  const otherWords = "labels ceiling for every workspace";

  test("names the cards' subject keys in the text and the notes of a weak answer", () => {
    const answer = search(otherWords, "weak");
    expect(JSON.parse(answer).data.queryAnalysis.weak).toBe(true);
    const named = notes(answer).filter((note) => note.includes(KEY));
    expect(named).toHaveLength(1);
    expect(text(otherWords, "weak")).toContain(named[0] as string);
    expect(named[0]).not.toContain("nothing governs");
  }, 120_000);

  test("names them on a low confidence answer that still governs", () => {
    const answer = search("organization tags", "low confidence");
    expect(JSON.parse(answer).data.queryAnalysis.weak).toBeUndefined();
    expect(notes(answer).some((note) => note.includes(KEY))).toBe(true);
    expect(text("organization tags", "low confidence")).toContain(KEY);
  }, 120_000);

  test("names none on an answer that is neither", () => {
    for (const confidence of ["governing", "weak"]) {
      const answer = search("organization tags", confidence);
      expect(notes(answer).some((note) => note.includes(KEY))).toBe(false);
      expect(text("organization tags", confidence)).not.toContain(KEY);
    }
  }, 120_000);
});

describe("the subject keys of cards", () => {
  const fact = (id: string, subject_key?: string) => ({
    id,
    type: "fact",
    title: id,
    status: "active",
    ...(subject_key === undefined ? {} : { subject_key }),
  });
  const edge = (from: string, to: string, relationship = "constrains") => ({
    from,
    to,
    relationship,
  });

  test("are listed in card order, once each", () => {
    const entities = [
      fact("F1", "tags.limit"),
      fact("F2", "export.format"),
      fact("F3", "tags.limit"),
      fact("F4", "audit.kept"),
      fact("F5"),
      fact("F6", ""),
      fact("F7", "not.a.subject.link"),
    ];
    const edges = [
      edge("B", "F2", "requires_property"),
      edge("A", "F1"),
      edge("B", "F3"),
      edge("B", "F4", "requires_predicate"),
      edge("A", "F5"),
      edge("A", "F6"),
      edge("A", "F7", "relates_to"),
      edge("C", "F4"),
      edge("A", "missing"),
    ];
    expect(cardSubjectKeys(["A", "B"], entities, edges)).toEqual([
      "tags.limit",
      "export.format",
      "audit.kept",
    ]);
  });

  test("come from current facts only", () => {
    const statuses = [
      "superseded",
      "deprecated",
      "rejected",
      "retired",
      "obsolete",
      "archived",
      "closed",
      " Retired ",
    ];
    const old = statuses.map((status, at) => ({
      ...fact(`OLD${at}`, `old.key_${at}`),
      status,
    }));
    const entities = [
      ...old,
      fact("REPLACED", "replaced.key"),
      fact("NOW", "current.key"),
      { ...fact("UNSTATED", "unstated.key"), status: undefined },
    ];
    const edges = [
      ...entities.map(({ id }) => edge("A", id)),
      edge("NOW", "REPLACED", "supersedes"),
    ];
    expect(cardSubjectKeys(["A"], entities, edges)).toEqual([
      "current.key",
      "unstated.key",
    ]);
  });

  test.each([
    [0, 0],
    [1, 1],
    [CARD_SUBJECT_LIMIT, CARD_SUBJECT_LIMIT],
    [CARD_SUBJECT_LIMIT + 1, CARD_SUBJECT_LIMIT],
  ])("name %i filed keys as %i", (filed, named) => {
    const keys = Array.from({ length: filed }, (_, at) => `area.key_${at}`);
    const facts = keys.map((key, at) => fact(`F${at}`, key));
    expect(
      cardSubjectKeys(
        ["A"],
        facts,
        facts.map(({ id }) => edge("A", id)),
      ),
    ).toEqual(keys.slice(0, named));
  });
});

describe("the sentence naming the subject keys", () => {
  test("lists the keys after its lead, and is empty without any", () => {
    expect(cardSubjectsNote(undefined)).toBe("");
    expect(cardSubjectsNote(["a.b", "c.d"])).toStartWith(
      `${CARD_SUBJECTS_LEAD}a.b, c.d. `,
    );
  });

  test("is printed by the text table, unlike other notes", () => {
    const note = cardSubjectsNote(["a.b"]);
    const printed = renderDiscoveryTable({
      results: [],
      queryAnalysis: { unit: "decision", weak: true },
      notes: ["Another note.", note],
    });
    expect(printed).toContain(note);
    expect(printed).not.toContain("Another note.");
  });
});
