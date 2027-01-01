// executable_for TEST-search-confidence-bands
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { SearchRerankRequirement } from "@getkibi/plugin-sdk";

import {
  PSEUDO_NULL_PROBES,
  areaOf,
  contentTokens,
  pseudoNulls,
  sharedPrefix,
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

/** The statuses retrieval treats as no longer governing. */
const retrievalRetired = (() => {
  const source = readFileSync(
    new URL("../../agent-core/src/retrieval.ts", import.meta.url),
    "utf8",
  );
  const list = source
    .split("const NON_GOVERNING = new Set([")[1]
    ?.split("]")[0];
  return [...(list ?? "").matchAll(/"([^"]+)"/g)].map(
    (match) => match[1] as string,
  );
})();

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
        [],
      ),
    ).toBe("billing");
    expect(areaOf(requirement("REQ-Search_rerank-pin", "t"), [])).toBe(
      "search",
    );
    expect(areaOf(requirement("req-cli-gc", "t"), [])).toBe("cli");
    expect(areaOf(requirement("X-REQ-cli", "t"), [])).toBe("x");
    expect(areaOf(requirement("plain", "t"), [])).toBe("plain");
    // Only a leading REQ- is dropped.
    expect(areaOf(requirement("XREQ-cli", "t"), [])).toBe("xreq");
  });

  test("come after the segments the knowledge base shares", () => {
    const keyed = (...keys: string[]) =>
      keys.map((key, at) => requirement(`REQ-${at}`, "t", { subjects: [key] }));
    expect(sharedPrefix(keyed("kibi.search.x", "Kibi.hooks.y"))).toEqual([
      "kibi",
    ]);
    expect(sharedPrefix(keyed("a.b.search.x", "a.b.hooks.y"))).toEqual([
      "a",
      "b",
    ]);
    // Eight in ten is nearly all; seven in ten is not.
    const under = Array.from({ length: 8 }, (_, at) => `kibi.x${at}`);
    expect(sharedPrefix(keyed(...under, "billing.tax", "a.b"))).toEqual([
      "kibi",
    ]);
    expect(sharedPrefix(keyed(...under.slice(1), "a.b", "c.d", "e.f"))).toEqual(
      [],
    );
    // A key outside the prefix does not count towards the next segment.
    const searched = Array.from({ length: 7 }, (_, at) => `kibi.search.x${at}`);
    expect(
      sharedPrefix(
        keyed(...searched, "kibi.hooks.y", "kibi.cli.z", "other.search.z"),
      ),
    ).toEqual(["kibi"]);
    // The last segment is never dropped.
    expect(sharedPrefix(keyed("kibi", "kibi"))).toEqual([]);
    expect(sharedPrefix(keyed("kibi.cli", "kibi.cli"))).toEqual(["kibi"]);
    expect(sharedPrefix([])).toEqual([]);

    const area = (id: string, ...subjects: string[]) =>
      areaOf(requirement(id, "t", { subjects }), ["kibi"]);
    expect(area("REQ-x", "kibi.search.label")).toBe("search");
    expect(area("REQ-x", "billing.tax")).toBe("billing");
    expect(area("REQ-x", "kibi")).toBe("kibi");
    expect(area("REQ-kibi-search-pin")).toBe("search");
    expect(area("REQ-cli-gc")).toBe("cli");
    expect(area("REQ-kibi")).toBe("kibi");
  });
});

describe("pseudo-nulls", () => {
  test("reads the statuses that no longer govern as retrieval does", () => {
    expect(retrievalRetired).toHaveLength(6);
    for (const status of retrievalRetired)
      expect(
        pseudoNulls([
          ...four,
          requirement("REQ-echo-x", "echo export writes ledger files", {
            status,
          }),
        ]),
      ).toEqual(pseudoNulls(four));
  });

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

  test("tells the areas of a namespaced knowledge base apart", () => {
    const namespaced = ["search", "hooks", "cli", "proof"].flatMap((area) =>
      [1, 2].map((at) =>
        requirement(`REQ-${area}-${at}`, `${area} writes ledger file${at}`, {
          subjects: [`kibi.${area}.behavior${at}`],
        }),
      ),
    );
    const pairs = pseudoNulls(namespaced);
    expect(pairs).toHaveLength(8);
    for (const pair of pairs) {
      const area = pair.query.split(" ")[0] as string;
      expect(pair.documents).toHaveLength(3);
      for (const title of titles(pair.documents))
        expect(title.startsWith(`${area} `)).toBe(false);
    }
  });

  test("samples the modelled requirements first, area by area", () => {
    const mixed = ["big", "mid", "low"].flatMap((area) =>
      Array.from({ length: 14 }, (_, at) =>
        requirement(
          `REQ-${area}-${at}`,
          `${area}word${at} unique${area}${at} shared common`,
          at % 2 === 0 ? { subjects: [`kibi.${area}.x${at}`] } : {},
        ),
      ),
    );
    const laidOut = [...mixed].sort((a, b) => {
      const area = (r: SearchRerankRequirement) => r.id.split("-")[1] as string;
      return (
        b.subjects.length - a.subjects.length ||
        (area(a) === area(b) ? 0 : byHash(area(a), area(b))) ||
        byHash(a.id, b.id)
      );
    });
    expect(pseudoNulls(mixed).map((pair) => pair.query)).toEqual(
      Array.from(
        { length: PSEUDO_NULL_PROBES },
        (_, at) =>
          laidOut[Math.floor(((at + 0.5) * 42) / PSEUDO_NULL_PROBES)]?.title ??
          "",
      ),
    );
  });

  test("gives each area and each modelled share its part of the probes", () => {
    const group = (area: string, size: number, modelled: boolean) =>
      Array.from({ length: size }, (_, at) =>
        requirement(
          `REQ-${area}${modelled ? "m" : "u"}-${at}`,
          `${area}word ${modelled ? "modelled" : "plain"}${at} shared common`,
          modelled ? { subjects: [`kibi.${area}.x${at}`] } : {},
        ),
      );
    const pairs = pseudoNulls([
      ...group("big", 40, true),
      ...group("small", 10, true),
      ...group("loose", 10, false),
    ]);
    expect(pairs).toHaveLength(PSEUDO_NULL_PROBES);
    const asked = (prefix: string) =>
      pairs.filter((pair) => pair.query.startsWith(prefix)).length;
    expect(asked("bigword")).toBeGreaterThanOrEqual(13);
    expect(asked("bigword")).toBeLessThanOrEqual(14);
    expect(asked("smallword")).toBeGreaterThanOrEqual(3);
    expect(asked("smallword")).toBeLessThanOrEqual(4);
    expect(asked("looseword")).toBeGreaterThanOrEqual(3);
    expect(asked("looseword")).toBeLessThanOrEqual(4);
    expect(new Set(pairs.map((pair) => pair.query)).size).toBe(20);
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
      ...retrievalRetired.map((status) =>
        requirement(`REQ-echo-${status}`, `echo ${status} words linger here`, {
          status,
        }),
      ),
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

  test("skips a probe without three requirements of other areas", () => {
    const own = ["export", "import", "purge"].map((verb) =>
      requirement(`REQ-alpha-${verb}`, `alpha ${verb} moves ledger files`),
    );
    const others = four.slice(1);
    // Two requirements elsewhere: the three alpha titles find too few.
    const short = pseudoNulls([...own, ...others.slice(0, 2)]);
    expect(short.map((pair) => pair.query).sort()).toEqual(
      others.slice(0, 2).map((r) => r.title),
    );
    // With three they are asked, and never against one another.
    for (const pair of pseudoNulls([...own, ...others]))
      if (pair.query.startsWith("alpha "))
        expect(titles(pair.documents).sort()).toEqual(
          others.map((r) => r.title),
        );
    expect(pseudoNulls(own)).toEqual([]);
    expect(pseudoNulls(four.slice(0, 3))).toEqual([]);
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
