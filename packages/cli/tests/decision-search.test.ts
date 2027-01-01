import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { SearchHintsEntity, SearchRerankInput } from "@getkibi/plugin-sdk";

import {
  DECISION_CARD_LIMIT,
  MEANING_LIST_LIMIT,
  MEANING_LIST_MIN_SCORE,
  MEANING_WEIGHT,
  MIN_MEANING_SCORE,
  WEAK_COVERAGE,
  creditedScore,
  searchDecisions,
} from "../src/decision-search.js";

let workspace: string;
let runtime: string;
const previousRuntime = process.env.KIBI_RUNTIME_DIR;

function write(relative: string, text: string): void {
  const file = path.join(workspace, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function requirement(
  id: string,
  title: string,
  body: string,
  extra = "",
): void {
  write(
    `.kb/requirements/${id}.md`,
    `---\nid: ${id}\ntitle: ${title}\nstatus: open\n${extra}---\n${body}\n`,
  );
}

beforeAll(() => {
  workspace = mkdtempSync(path.join(tmpdir(), "kibi-decisions-"));
  runtime = mkdtempSync(path.join(tmpdir(), "kibi-decisions-rt-"));
  process.env.KIBI_RUNTIME_DIR = runtime;
  requirement(
    "REQ-card-line",
    "A decision card is one short line",
    "A card line must hold at most 300 characters.",
    "firmness: firm\n",
  );
  requirement(
    "REQ-export-pdf",
    "Exports are written as PDF files",
    "Export must write a PDF document.",
  );
  requirement(
    "REQ-old-export",
    "Exports are written as Word files",
    "Export wrote a Word document.",
  );
  for (let index = 0; index < 9; index += 1)
    requirement(
      `REQ-filler-${index}`,
      `Unrelated filler rule number ${index}`,
      "Nothing relevant here.",
    );
  write(
    ".kb/adr/ADR-1.md",
    "---\nid: ADR-1\ntitle: Search answers with short cards\nstatus: accepted\n---\nWe chose cards.\n",
  );
  write(
    ".kb/scenarios/SCEN-reader.md",
    "---\nid: SCEN-reader\ntitle: A reader skims the answer quickly\nstatus: active\n---\nThe reader skims.\n",
  );
  write(
    ".kb/relationships/r.yaml",
    [
      "relationships:",
      "  - type: specified_by",
      "    from: REQ-card-line",
      "    to: SCEN-reader",
      "  - type: specified_by",
      "    from: REQ-card-line",
      "    to: SCEN-missing",
      "  - type: supersedes",
      "    from: REQ-export-pdf",
      "    to: REQ-old-export",
      "  - type: relates_to",
      "    from: REQ-export-pdf",
      "    to: SCEN-reader",
      "  - type: specified_by",
      "    from: REQ-card-line",
      "    to: SCEN-NEG-long",
      "  - type: assumes",
      "    from: SCEN-NEG-long",
      "    to: FACT-NEG-long",
      "  - type: assumes",
      "    from: SCEN-NEG-long",
      "    to: FACT-gone",
    ].join("\n"),
  );
  write(
    ".kb/scenarios/SCEN-NEG-long.md",
    "---\nid: SCEN-NEG-long\ntitle: A card over the limit is refused\nstatus: active\n---\nRefused.\n",
  );
  write(
    ".kb/facts/FACT-NEG-long.md",
    "---\nid: FACT-NEG-long\ntitle: A card line runs to 400 characters\nstatus: active\n---\n",
  );
  write(
    ".kb/symbols.yaml",
    "symbols:\n  - id: SYM-card\n    title: formatCardLine\n    sourceFile: src/card.ts\n    relationships:\n      - type: implements\n        target: REQ-card-line\n",
  );
  write("src/card.ts", "export {};\n");
});

afterAll(() => {
  if (previousRuntime === undefined)
    Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
  else process.env.KIBI_RUNTIME_DIR = previousRuntime;
  rmSync(workspace, { recursive: true, force: true });
  rmSync(runtime, { recursive: true, force: true });
});

/** Scores entities whose text contains a word of `liked`. */
function meaningOf(liked: Record<string, number>) {
  const seen: SearchHintsEntity[][] = [];
  const rank = async (
    _query: string,
    entities: readonly SearchHintsEntity[],
  ) => {
    seen.push([...entities]);
    return new Map(
      entities.map((entity) => [entity.id, liked[entity.id] ?? 0] as const),
    );
  };
  return { rank, seen };
}

describe("decision search", () => {
  test("the limits are the recorded ones", () => {
    expect(DECISION_CARD_LIMIT).toBe(5);
    expect(MEANING_LIST_LIMIT).toBe(7);
    expect(MEANING_WEIGHT).toBe(0.5);
    expect(WEAK_COVERAGE).toBe(0.5);
  });

  test("the meaning list floor sits above the fusion floor", () => {
    expect(MIN_MEANING_SCORE).toBe(0.22);
    expect(MEANING_LIST_MIN_SCORE).toBe(0.27);
  });

  test("a decision is listed as related by meaning only from a score of 0.27", async () => {
    // ADR-1 takes the one card, so what follows is judged for the list alone.
    const found = await searchDecisions(workspace, {
      query: "the of and a",
      limit: 1,
      meaning: meaningOf({
        "ADR-1": 0.9,
        "REQ-filler-1": 0.27,
        "REQ-filler-2": 0.2699,
        "REQ-filler-3": 0.25,
        "REQ-filler-4": 0.22,
        "REQ-filler-5": 0.3,
      }).rank,
    });
    expect(found.cards.map((card) => card.id)).toEqual(["ADR-1"]);
    expect(found.meaning.map((item) => item.id)).toEqual([
      "REQ-filler-5",
      "REQ-filler-1",
    ]);
  });

  test("a meaning score between the two floors makes a card and no list item", async () => {
    // No word matches, and 0.25 is the decision's only signal.
    const found = await searchDecisions(workspace, {
      query: "the of and a",
      limit: 2,
      meaning: meaningOf({ "REQ-filler-3": 0.25 }).rank,
    });
    // It is fused in, so it leads the decisions that only hold a window place.
    expect(found.cards[0]?.id).toBe("REQ-filler-3");
    expect(found.cards[0]?.score).toBeGreaterThan(0);
    expect(found.cards[1]?.score).toBe(0);
    expect(found.meaning).toEqual([]);
  });

  test("a credited score is the mean of the two best scores", () => {
    expect(creditedScore([0.2, 0.8, 0.4])).toBeCloseTo(0.6);
    expect(creditedScore([0.5])).toBe(0.5);
    expect(creditedScore([])).toBe(0);
  });

  test("words alone find the governing decision as a card and name no meaning list", async () => {
    const found = await searchDecisions(workspace, {
      query: "how many characters may a decision card line hold",
    });
    expect(found.cards[0]?.id).toBe("REQ-card-line");
    expect(found.cards.length).toBeLessThanOrEqual(5);
    expect(found.fused).toBe(false);
    expect(found.meaning).toEqual([]);
    expect(found.weak).toBe(false);
    expect(found.decisionCount).toBe(13);
  });

  test("the meaning ranking is fused in and lists close decisions that are not cards", async () => {
    const meaning = meaningOf({
      "REQ-filler-3": 0.9,
      "REQ-filler-4": 0.8,
      "SCEN-reader": 0.7,
      "REQ-old-export": 0.95,
    });
    const found = await searchDecisions(workspace, {
      query: "how many characters may a decision card line hold",
      limit: 1,
      meaning: meaning.rank,
    });
    expect(found.fused).toBe(true);
    expect(found.cards).toHaveLength(1);
    const ids = found.meaning.map((item) => item.id);
    // A superseded decision is never listed; its successor is.
    expect(ids).not.toContain("REQ-old-export");
    expect(ids.slice(0, 2)).toEqual(["REQ-filler-3", "REQ-filler-4"]);
    expect(ids).not.toContain(found.cards[0]?.id);
    expect(found.meaning.length).toBeLessThanOrEqual(7);
    // Decisions and the entities they link are scored; a missing link is not.
    const sent = meaning.seen[0]?.map((entity) => entity.id) ?? [];
    expect(sent).toContain("SCEN-reader");
    expect(sent).not.toContain("SCEN-missing");
    expect(sent).not.toContain("SYM-card");
    const scenario = meaning.seen[0]?.find((e) => e.id === "SCEN-reader");
    expect(scenario?.text).toContain("A reader skims");
    expect(scenario?.hash).toMatch(/.+/);
  });

  test("a hit on a forbidden situation shows the decision whose scenario assumes it", async () => {
    const meaning = meaningOf({ "FACT-NEG-long": 0.9 });
    const found = await searchDecisions(workspace, {
      query: "unrelated filler rule",
      limit: 1,
      meaning: meaning.rank,
    });
    expect(found.meaning[0]?.id).toBe("REQ-card-line");
    expect(found.meaning[0]?.score).toBeCloseTo(0.45);
  });

  test("the fused ranking credits a decision with the meaning of the entities it links", async () => {
    // No word of the question is in REQ-card-line, and its own text scores
    // nothing; the forbidden situation its scenario assumes is the close one.
    const meaning = meaningOf({ "FACT-NEG-long": 0.9 });
    const found = await searchDecisions(workspace, {
      query: "unrelated filler rule",
      limit: 13,
      meaning: meaning.rank,
    });
    const ids = found.cards.map((card) => card.id);
    expect(ids).toContain("REQ-card-line");
    // Below the threshold, a credited score adds nothing to the ranking.
    const faint = await searchDecisions(workspace, {
      query: "unrelated filler rule",
      limit: 13,
      meaning: meaningOf({ "FACT-NEG-long": MIN_MEANING_SCORE * 1.9 }).rank,
    });
    // It only holds one of the window's places kept for meaning.
    expect(
      faint.cards.find((card) => card.id === "REQ-card-line"),
    ).toMatchObject({ score: 0, evidence: ["close in meaning"] });
  });

  test("a provider that gives no scores leaves the word ranking alone", async () => {
    const found = await searchDecisions(workspace, {
      query: "decision card line",
      meaning: async () => undefined,
    });
    expect(found.fused).toBe(false);
    expect(found.meaning).toEqual([]);
  });

  test("a type filter keeps only that type, in the cards and the meaning list", async () => {
    const meaning = meaningOf({ "ADR-1": 0.9, "REQ-filler-1": 0.8 });
    const found = await searchDecisions(workspace, {
      query: "short cards",
      types: ["adr"],
      meaning: meaning.rank,
    });
    expect(found.cards.every((card) => card.type === "adr")).toBe(true);
    expect(found.meaning.every((item) => item.id.startsWith("ADR-"))).toBe(
      true,
    );
  });

  test("a later page skips the first cards", async () => {
    const all = await searchDecisions(workspace, {
      query: "rule filler unrelated",
      limit: 4,
    });
    const page = await searchDecisions(workspace, {
      query: "rule filler unrelated",
      limit: 2,
      offset: 2,
    });
    expect(page.cards.map((card) => card.id)).toEqual(
      all.cards.slice(2, 4).map((card) => card.id),
    );
  });

  test("an empty page is judged on the ranking, not on its own cards", async () => {
    const full = await searchDecisions(workspace, {
      query: "rule filler unrelated",
    });
    const empty = await searchDecisions(workspace, {
      query: "rule filler unrelated",
      limit: 0,
    });
    expect(empty.cards).toEqual([]);
    expect(empty.weak).toBe(full.weak);
    expect(empty.retrieval.coverage).toBe(full.retrieval.coverage);
    expect(empty.retrieval.ranking.length).toBeGreaterThan(0);
  });

  test("a question most of whose words no decision holds is weak", async () => {
    const found = await searchDecisions(workspace, {
      query: "zyxwvut quokka marmalade card",
      paths: ["src/card.ts"],
    });
    expect(found.weak).toBe(true);
    expect(found.retrieval.uncoveredTerms).toContain("zyxwvut");
  });

  test("a decision folded into a card seeds the answer when it covers the question", async () => {
    const twins = mkdtempSync(path.join(tmpdir(), "kibi-decisions-twins-"));
    try {
      for (const [id, status] of [
        ["REQ-twin-live", "open"],
        ["REQ-twin-done", "closed"],
      ] as const) {
        const file = path.join(twins, ".kb/requirements", `${id}.md`);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(
          file,
          `---\nid: ${id}\ntitle: Invoice export writes a CSV\nstatus: ${status}\n---\nInvoice export writes a CSV.\n`,
        );
      }
      const found = await searchDecisions(twins, {
        query: "invoice export csv",
      });
      expect(found.cards[0]?.folded).toEqual(["REQ-twin-done"]);
      expect(found.seeds.map((seed) => seed.id)).toEqual([
        "REQ-twin-live",
        "REQ-twin-done",
      ]);
      expect(found.seeds[1]).toMatchObject({
        foldedInto: "REQ-twin-live",
        status: "closed",
        reasons: ["folded into REQ-twin-live"],
      });
      expect(found.seeds[1]?.score).toBeCloseTo(0.9);
      const later = await searchDecisions(twins, {
        query: "invoice export csv",
        offset: 1,
      });
      expect(later.seeds).toEqual([]);
      const unrelated = await searchDecisions(twins, { query: "csv" });
      expect(unrelated.seeds.length).toBeGreaterThan(0);
    } finally {
      rmSync(twins, { recursive: true, force: true });
    }
  });

  test("a workspace without decisions answers nothing and asks no provider", async () => {
    const empty = mkdtempSync(path.join(tmpdir(), "kibi-decisions-empty-"));
    try {
      const meaning = meaningOf({});
      const found = await searchDecisions(empty, {
        query: "anything",
        meaning: meaning.rank,
      });
      expect(found.cards).toEqual([]);
      expect(meaning.seen).toEqual([]);
      expect(found.weak).toBe(true);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  test("filters low-similarity meaning noise below MIN_MEANING_SCORE and flags close governing candidates as ambiguous", async () => {
    const noise = meaningOf({
      "REQ-filler-1": MIN_MEANING_SCORE - 0.05,
      "REQ-filler-2": 0.08,
    });
    const abstained = await searchDecisions(workspace, {
      query: "the of and a",
      meaning: noise.rank,
    });
    expect(abstained.weak).toBe(true);
    // Only the window's places for meaning are filled, with no score and no
    // word of the question.
    expect(abstained.cards).toHaveLength(3);
    for (const card of abstained.cards)
      expect(card).toMatchObject({ score: 0, coverage: 0 });
    expect(abstained.meaning).toEqual([]);

    const close = await searchDecisions(workspace, {
      query: "unrelated filler rule",
    });
    expect(close.weak).toBe(false);
    expect(close.ambiguous).toBe(true);
    expect(close.supersededBy["REQ-old-export"]).toBe("REQ-export-pdf");
  });

  test("omits duplicate semantic_text from vector text when repeating it would exceed the 2000-char budget", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "kibi-decisions-vec-"));
    try {
      const longStatement = "Staged checks must preserve rule intent. ".repeat(
        26,
      );
      const longTitle = "Long rule with context";
      const longBody = `${longStatement}\n\n## Context\nUNIQUE_CONTEXT_MARKER`;
      const longFile = path.join(dir, ".kb/requirements/REQ-long.md");
      mkdirSync(path.dirname(longFile), { recursive: true });
      writeFileSync(
        longFile,
        `---\nid: REQ-long\ntitle: ${longTitle}\nstatus: open\nsemantic_text: ${JSON.stringify(longStatement)}\n---\n${longBody}\n`,
      );

      const distinctStatement = "Distinct statement text. ".repeat(45);
      const distinctBody = "Other body text. ".repeat(70).trimEnd();
      const distinctFile = path.join(dir, ".kb/requirements/REQ-distinct.md");
      writeFileSync(
        distinctFile,
        `---\nid: REQ-distinct\ntitle: Distinct rule\nstatus: open\nsemantic_text: ${JSON.stringify(distinctStatement)}\n---\n${distinctBody}\n`,
      );

      const exactTitle = "Exact";
      // exactTitle (5) + "\n" (1) + sem (996) + "\n" (1) + body (996 + "\n" = 997) = 2000
      const exactStatement = "x".repeat(996);
      const exactBody = `${exactStatement}\n`;
      const exactFile = path.join(dir, ".kb/requirements/REQ-exact.md");
      writeFileSync(
        exactFile,
        `---\nid: REQ-exact\ntitle: ${exactTitle}\nstatus: open\nsemantic_text: ${JSON.stringify(exactStatement)}\n---\n${exactBody}`,
      );

      const noSemFile = path.join(dir, ".kb/requirements/REQ-nosem.md");
      const noSemBody = "z".repeat(2050);
      writeFileSync(
        noSemFile,
        `---\nid: REQ-nosem\ntitle: ""\nstatus: open\n---\n${noSemBody}\n`,
      );

      const seen = new Map<string, string>();
      await searchDecisions(dir, {
        query: "rule context",
        meaning: async (_query, entities) => {
          for (const entity of entities) seen.set(entity.id, entity.text);
          return new Map();
        },
      });

      expect(seen.get("REQ-long")).toBe(
        `${longTitle}\n${longBody}\n`.slice(0, 2000),
      );
      expect(seen.get("REQ-distinct")).toBe(
        `Distinct rule\n${distinctStatement}\n${distinctBody}\n`.slice(0, 2000),
      );
      expect(seen.get("REQ-exact")).toBe(
        `${exactTitle}\n${exactStatement}\n${exactBody}`,
      );
      expect(seen.get("REQ-nosem")).toBe(noSemBody.slice(0, 2000));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("decision search by meaning alone", () => {
  /** A reranker that records what it is handed and leaves the order. */
  function listener() {
    const seen: SearchRerankInput[] = [];
    return {
      seen,
      reranker: {
        rerank: async (input: SearchRerankInput) => {
          seen.push(input);
          return undefined;
        },
      },
    };
  }
  // Meaning alone, under the fusion floor: no first-stage card.
  const meaning = () => meaningOf({ "REQ-export-pdf": 0.21 }).rank;
  const query = "how many characters may a decision card line hold";

  test("gives the closest decision a place in the leading ten", async () => {
    const words = await searchDecisions(workspace, { query, limit: 10 });
    expect(words.cards.map((card) => card.id)).not.toContain("REQ-export-pdf");
    const found = await searchDecisions(workspace, {
      query,
      limit: 10,
      meaning: meaning(),
    });
    expect(found.cards.map((card) => card.id)).toContain("REQ-export-pdf");
    expect(found.cards[0]?.id).toBe(words.cards[0]?.id);
    expect(found.cards.length).toBeLessThanOrEqual(10);
  });

  test("tells a reranker which cards meaning placed and where", async () => {
    const { seen, reranker } = listener();
    await searchDecisions(workspace, { query, meaning: meaning(), reranker });
    const input = seen[0] as SearchRerankInput;
    const placed = input.candidates.find((c) => c.id === "REQ-export-pdf");
    expect(placed).toMatchObject({
      injected: true,
      coverage: 0,
      vector: { rank: 1 },
    });
    expect(input.candidates[0]).not.toHaveProperty("injected");
    // The first card covers the question, so the answer stays uncontested.
    expect(input).not.toHaveProperty("contested");
  });

  test("says when the closest decision disputes the first ones", async () => {
    const { seen, reranker } = listener();
    await searchDecisions(workspace, {
      query: "unrelated filler zyxwvut",
      meaning: meaningOf({ "REQ-export-pdf": 0.9 }).rank,
      reranker,
    });
    expect(seen[0]?.contested).toBe(true);
  });
});
