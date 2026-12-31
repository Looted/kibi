import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import type { SearchRerankRequirement } from "@getkibi/plugin-sdk";

import {
  PSEUDO_NULL_PROBES,
  areaOf,
  contentTokens,
  pseudoNulls,
} from "../src/pseudo-nulls.js";

const requirement = (
  id: string,
  title: string,
  overrides: Partial<SearchRerankRequirement> = {},
): SearchRerankRequirement => ({
  id,
  title,
  statement: "",
  status: "open",
  subjects: [],
  supersedes: [],
  sourceFiles: [],
  ...overrides,
});

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 12);
const byHash = (a: string, b: string) => (hash(a) < hash(b) ? -1 : 1);

/** Four areas of one requirement each, with words of their own. */
const four = [
  requirement("REQ-alpha-one", "alpha export writes ledger files"),
  requirement("REQ-bravo-one", "bravo login refuses expired tokens"),
  requirement("REQ-charlie-one", "charlie billing rounds invoice totals"),
  requirement("REQ-delta-one", "delta search ranks matching cards"),
];

const titles = (documents: readonly string[]) =>
  documents.map((document) => document.split("\n")[0] as string);

describe("content words", () => {
  test("are lowercased words of three letters that say something", () => {
    expect([
      ...contentTokens("The Export of 100 v2 PDF files, and export-ok!"),
    ]).toEqual(["export", "pdf", "files"]);
    expect([...contentTokens("!")]).toEqual([]);
    expect([...contentTokens("abc123 42a")]).toEqual(["abc123", "42a"]);
  });
});

describe("areas", () => {
  test("come from the first subject key, or else the id", () => {
    expect(
      areaOf(
        requirement("REQ-x-y", "t", { subjects: ["Zed.a", "Billing.tax.x"] }),
      ),
    ).toBe("billing");
    expect(areaOf(requirement("REQ-Search_rerank-pin", "t"))).toBe("search");
    expect(areaOf(requirement("req-cli-gc", "t"))).toBe("cli");
    expect(areaOf(requirement("X-REQ-cli", "t"))).toBe("x");
    expect(areaOf(requirement("plain", "t"))).toBe("plain");
  });
});

describe("pseudo-nulls", () => {
  test("pairs each probe with three requirements of other areas", () => {
    const pairs = pseudoNulls(four);
    expect(pairs.map((pair) => pair.query)).toEqual(
      [...four]
        .sort((a, b) =>
          byHash(a.id.split("-")[1] as string, b.id.split("-")[1] as string),
        )
        .map((r) => r.title),
    );
    for (const pair of pairs) {
      expect(pair.documents).toHaveLength(3);
      expect(titles(pair.documents)).not.toContain(pair.query);
    }
  });

  test("is the same whatever order the requirements come in", () => {
    expect(pseudoNulls([...four].reverse())).toEqual(pseudoNulls(four));
  });

  test("takes one requirement of each area in turn, up to twenty", () => {
    const many = ["a", "b", "c"].flatMap((area) =>
      Array.from({ length: 12 }, (_, at) =>
        requirement(
          `REQ-area${area}-${at}`,
          `${area}word${at} unique${area}${at} shared common`,
        ),
      ),
    );
    const pairs = pseudoNulls(many);
    expect(pairs).toHaveLength(PSEUDO_NULL_PROBES);
    const areas = ["areaa", "areab", "areac"].sort(byHash);
    const expected: string[] = [];
    for (let round = 0; expected.length < 20; round += 1)
      for (const area of areas) {
        const ids = many
          .map((r) => r.id)
          .filter((id) => id.startsWith(`REQ-${area}-`))
          .sort(byHash);
        const at = many.findIndex((r) => r.id === ids[round]);
        expected.push((many[at] as SearchRerankRequirement).title);
      }
    expect(pairs.map((pair) => pair.query)).toEqual(expected.slice(0, 20));
  });

  test("leaves out retired, superseded and nearly wordless requirements", () => {
    const pairs = pseudoNulls([
      ...four,
      requirement("REQ-echo-old", "echo retired words linger here", {
        status: "Retired",
      }),
      requirement("REQ-echo-gone", "echo deprecated words linger here", {
        status: "deprecated",
      }),
      requirement("REQ-echo-past", "echo superseded words linger here", {
        status: "superseded",
      }),
      requirement("REQ-echo-replaced", "echo replaced words linger here"),
      requirement("REQ-echo-thin", "echo too thin"),
      requirement("REQ-foxtrot-new", "too thin", {
        supersedes: ["REQ-echo-replaced"],
      }),
    ]);
    expect(pairs).toEqual(pseudoNulls(four));
  });

  test("never pairs a probe with its own supersession chain", () => {
    // new -> middle (retired) -> old, and old is still marked open nowhere.
    const chain = [
      requirement("REQ-alpha-new", "alpha export writes ledger files", {
        supersedes: ["REQ-bravo-middle"],
      }),
      requirement("REQ-bravo-middle", "bravo middle step of the chain", {
        supersedes: ["REQ-charlie-old"],
      }),
      requirement("REQ-echo-also", "echo export ledger files again", {
        supersedes: ["REQ-bravo-middle"],
      }),
      ...four.slice(1),
    ];
    const probe = pseudoNulls(chain).find(
      (pair) => pair.query === "alpha export writes ledger files",
    );
    expect(titles(probe?.documents ?? [])).not.toContain(
      "echo export ledger files again",
    );
    expect(titles(probe?.documents ?? [])).toHaveLength(3);
  });

  test("passes over its own area when three others exist", () => {
    const pairs = pseudoNulls([
      requirement("REQ-alpha-one", "alpha export writes ledger files"),
      requirement("REQ-alpha-two", "alpha export writes ledger archives"),
      ...four.slice(1),
    ]);
    const probe = pairs.find(
      (pair) => pair.query === "alpha export writes ledger files",
    );
    expect(titles(probe?.documents ?? []).sort()).toEqual(
      four.slice(1).map((r) => r.title),
    );
  });

  test("ties a probe with no chain to no other requirement", () => {
    const named = requirement("Stryker was here", "echo purges ledger files");
    const probe = pseudoNulls([...four.slice(0, 3), named]).find(
      (pair) => pair.query === "alpha export writes ledger files",
    );
    expect(titles(probe?.documents ?? [])[0]).toBe(named.title);
  });

  test("uses the probe's own area when under three others exist", () => {
    const pairs = pseudoNulls([
      requirement("REQ-alpha-one", "alpha export writes ledger files"),
      requirement("REQ-alpha-two", "alpha import reads ledger files"),
      requirement("REQ-alpha-three", "alpha purge drops ledger files"),
      requirement("REQ-bravo-one", "bravo login refuses expired tokens"),
    ]);
    const probe = pairs.find(
      (pair) => pair.query === "alpha export writes ledger files",
    );
    expect(titles(probe?.documents ?? []).sort()).toEqual([
      "alpha import reads ledger files",
      "alpha purge drops ledger files",
      "bravo login refuses expired tokens",
    ]);
    // A lone requirement has nothing to be paired with.
    expect(pseudoNulls(four.slice(0, 1))).toEqual([]);
    expect(pseudoNulls([])).toEqual([]);
  });

  test("ranks by shared words, rare ones more, then by focus", () => {
    const probe = requirement("REQ-aaa-probe", "rare common export ledger");
    const pairs = pseudoNulls([
      probe,
      requirement("REQ-bbb-rare", "rare thing alone here surely"),
      requirement("REQ-ccc-common", "common words alone surely linger forever"),
      requirement("REQ-ddd-filler", "common filler words about nothing"),
      requirement("REQ-eee-focused", "common alone words stay"),
      requirement("REQ-fff-none", "zebra giraffe okapi tapir"),
    ]);
    const chosen = titles(
      pairs.find((pair) => pair.query === probe.title)?.documents ?? [],
    );
    expect(chosen[0]).toBe("rare thing alone here surely");
    // Same shared word: the shorter card is more about it.
    expect(chosen[1]).toBe("common alone words stay");
  });

  test("falls back to words contained in one another", () => {
    const probe = requirement(
      "REQ-aaa-probe",
      "exporter billing card taxes log",
    );
    const pairs = pseudoNulls([
      probe,
      // "port" is inside "exporter" and "card" inside "cards": two matches.
      requirement("REQ-bbb-two", "port cards zebra giraffe"),
      requirement("REQ-ccc-one", "billings zebra giraffe okapi"),
      // "tax" is inside "taxes" and "log" inside "logging", both too short.
      requirement("REQ-eee-none", "tax logging giraffe okapi"),
      requirement("REQ-ddd-short", "yak giraffe okapi tapir"),
    ]);
    const chosen = titles(
      pairs.find((pair) => pair.query === probe.title)?.documents ?? [],
    );
    // Unmatched cards tie and go by the hashed id, where the last one leads.
    expect(chosen).toEqual([
      "port cards zebra giraffe",
      "billings zebra giraffe okapi",
      "yak giraffe okapi tapir",
    ]);
  });

  test("cuts the question and the card to length", () => {
    const long = "word ".repeat(200);
    const pairs = pseudoNulls([
      ...four,
      requirement("REQ-echo-long", long, {
        statement: "tail unique lengthy statement ".repeat(40),
      }),
    ]);
    const asked = pairs.find((pair) => pair.query.startsWith("word "));
    expect(asked?.query).toBe(long.slice(0, 240));
    const carded = pairs
      .flatMap((pair) => pair.documents)
      .filter((document) => document.startsWith("word "));
    for (const document of carded) expect(document).toHaveLength(750);
    const [first] = pseudoNulls([
      requirement("REQ-a-b", "", {
        statement: "only statement words arrive later today",
      }),
      ...four,
    ]).filter((pair) => pair.query.startsWith("only"));
    expect(first?.query).toBe("only statement words arrive later today");
  });
});
