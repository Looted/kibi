import { describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { plainCommentLanguage } from "../src/declaration-text";
import {
  buildKnowledgeIndex,
  loadKnowledgeIndex,
} from "../src/knowledge-index";
import {
  type RetrievalEntity,
  buildRetrievalIndex,
  decisionCoverage,
  retrieve,
} from "../src/retrieval";
import { factClaimSentence } from "../src/snippets";

// Words every plain object answers to without holding them.
const INHERITED = [
  "constructor",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "__proto__",
];

const req = (id: string, title: string): RetrievalEntity => ({
  id,
  type: "req",
  title,
  status: "active",
});

const options = { fileExists: () => true };

describe("search over records that use the names of inherited keys", () => {
  const entities = [
    req("REQ-order", "An order constructor must reject a negative quantity"),
    req("REQ-text", "toString and valueOf must agree for a money amount"),
    req("REQ-own", "hasOwnProperty and __proto__ are never read from a row"),
    req("REQ-mail", "A receipt is mailed once"),
  ];
  const index = buildRetrievalIndex(entities, [], options);
  // What a caller reading the index from a file holds.
  const reread = JSON.parse(JSON.stringify(index)) as typeof index;

  const questions = [
    ["constructor", "REQ-order"],
    ["constructors", "REQ-order"],
    ["toString", "REQ-text"],
    ["valueOf", "REQ-text"],
    ["hasOwnProperty", "REQ-own"],
    ["__proto__", "REQ-own"],
  ] as const;

  test.each(questions)("%s finds the decision that says it", (word, id) => {
    for (const held of [index, reread]) {
      const answer = retrieve(held, { text: word });
      expect(answer.cards[0]?.id).toBe(id);
      expect(answer.cards[0]?.coverage).toBe(1);
      expect(answer.uncoveredTerms).toEqual([]);
      expect(decisionCoverage(held, word, id)).toBe(1);
      expect(decisionCoverage(held, word, "REQ-mail")).toBe(0);
    }
  });

  test("the index is written as a plain object of words", () => {
    expect(Object.hasOwn(reread.postings, "constructor")).toBe(true);
    expect(JSON.stringify(reread)).toBe(JSON.stringify(index));
  });

  test("a decision is credited only with the words it holds", () => {
    const shared = buildRetrievalIndex(
      [
        req("REQ-order", "An order constructor takes a quantity"),
        req("REQ-ledger", "A ledger constructor takes a currency"),
      ],
      [],
      options,
    );
    // A word two decisions hold covers the question for each of them.
    expect(decisionCoverage(shared, "constructor", "REQ-order")).toBe(1);
    expect(decisionCoverage(shared, "constructor", "REQ-ledger")).toBe(1);
    const answer = retrieve(shared, { text: "quantity currency" });
    expect(answer.cards).toHaveLength(2);
    for (const card of answer.cards) {
      expect(card.coverage).toBeGreaterThan(0);
      expect(card.coverage).toBeLessThan(1);
      expect(
        decisionCoverage(shared, "quantity currency", card.id),
      ).toBeLessThan(1);
    }
  });

  test("a word no decision holds is uncovered, whatever its name", () => {
    const small = buildRetrievalIndex(
      [entities[3] as RetrievalEntity],
      [],
      options,
    );
    for (const held of [small, JSON.parse(JSON.stringify(small))]) {
      for (const word of INHERITED) {
        const answer = retrieve(held, { text: `receipt ${word}` });
        expect(answer.cards.map((card) => card.id)).toEqual(["REQ-mail"]);
        expect(answer.uncoveredTerms.length).toBeGreaterThan(0);
        expect(decisionCoverage(held, word, "REQ-mail")).toBe(0);
      }
    }
  });
});

describe("source files named like inherited keys", () => {
  const records = INHERITED.map((file, at) => ({
    id: `SYM-${at}`,
    sourceFile: file,
    links: ["REQ-a"],
  }));

  test("each keeps its own symbols, and no other path has any", () => {
    const index = buildKnowledgeIndex(records);
    expect(Object.keys(index.files)).toEqual(INHERITED);
    expect(index.unlinkedFiles).toEqual([]);
    for (const [at, file] of INHERITED.entries())
      expect(index.files[file]?.map((symbol) => symbol.id)).toEqual([
        `SYM-${at}`,
      ]);
    for (const file of INHERITED)
      expect(buildKnowledgeIndex([]).files[file]).toBeUndefined();
  });

  test("the cached index answers the same as the scanned one", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-inherited-"));
    try {
      mkdirSync(path.join(root, ".kb"));
      const symbols = path.join(root, ".kb", "symbols.yaml");
      writeFileSync(
        symbols,
        "symbols:\n  - id: SYM-a\n    sourceFile: __proto__\n    links:\n      - REQ-a\n",
      );
      const cache = path.join(root, "cache");
      const scanned = loadKnowledgeIndex(root, cache);
      const cached = loadKnowledgeIndex(root, cache);
      expect(JSON.stringify(cached)).toBe(JSON.stringify(scanned));
      for (const index of [scanned, cached]) {
        expect(index.files.__proto__?.length).toBe(1);
        expect(index.files.constructor).toBeUndefined();
      }
      const stored = path.join(cache, "knowledge-index.json");
      const damaged = JSON.parse(readFileSync(stored, "utf8"));
      damaged.index.files = null;
      writeFileSync(stored, JSON.stringify(damaged));
      expect(loadKnowledgeIndex(root, cache).files).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("a fact whose property is named like an inherited key", () => {
  test.each(INHERITED)("%s is read as a name, not as a verb", (propertyKey) => {
    const sentence = factClaimSentence({
      id: "FACT-a",
      claim: {
        factKind: "property_value",
        subjectKey: "order",
        propertyKey,
        operator: "eq",
        values: ["x"],
      },
    });
    expect(sentence).not.toContain("native code");
    expect(sentence).toContain("x");
  });
});

describe("a file whose extension is named like an inherited key", () => {
  test.each(["constructor", "toString", "__proto__"])(
    "a.%s is no JavaScript or TypeScript file",
    (extension) => {
      expect(plainCommentLanguage(`src/a.${extension}`)).toBeUndefined();
      expect(plainCommentLanguage("src/a.TS")).toBe("typescript");
    },
  );
});
