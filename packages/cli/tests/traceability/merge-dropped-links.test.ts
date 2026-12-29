import { describe, expect, test } from "bun:test";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  mergeDroppedCoverageIds,
  mergeDroppedSymbolRecords,
} from "../../src/traceability/merge-dropped-links.js";

type Link = [type: string, to: string];

/** One tree: a symbols manifest, and the entities its links name. */
function manifest(records: Record<string, Link[]>, titles = {}): string {
  return `symbols:\n${Object.entries(records)
    .map(
      ([id, links]) =>
        `  - id: ${id}\n    title: ${(titles as Record<string, string>)[id] ?? id}\n    sourceFile: a.ts\n    status: active\n    relationships:${links.length === 0 ? " []" : ""}\n${links.map(([type, to]) => `      - type: ${type}\n        target: ${to}\n`).join("")}`,
    )
    .join("")}`;
}

const TARGETS = ["REQ-a", "REQ-b", "TEST-a"];
const document = (id: string) =>
  `---\nid: ${id}\ntitle: ${id}\nstatus: open\n---\nBody.\n`;

function dropped(input: {
  head: string;
  incoming: { tip: string; base?: string }[];
  result: Record<string, Link[]>;
  titles?: Record<string, string>;
}): [string, Link[]][] {
  const trees = new Map<string, string>([["head", input.head]]);
  input.incoming.forEach((side, index) => {
    trees.set(`tip${index}`, side.tip);
    if (side.base !== undefined) trees.set(`base${index}`, side.base);
  });
  const readGit = (args: readonly string[]) => {
    if (args[0] === "ls-tree") {
      const tree = args[3] as string;
      return Buffer.from(
        [`symbols:${tree}\t.kb/symbols.yaml`]
          .concat(
            TARGETS.map((id) => `${id}:${tree}\t.kb/requirements/${id}.md`),
          )
          .map((entry) => `100644 blob ${entry}\0`)
          .join(""),
      );
    }
    const [kind, tree] = (args[2] as string).split(":") as [string, string];
    return Buffer.from(
      kind === "symbols" ? (trees.get(tree) as string) : document(kind),
    );
  };
  const result: ExtractionResult[] = Object.entries(input.result).map(
    ([id, links]) =>
      ({
        entity: {
          id,
          type: "symbol",
          title: input.titles?.[id] ?? id,
        },
        relationships: links.map(([type, to]) => ({ type, from: id, to })),
      }) as unknown as ExtractionResult,
  );
  return mergeDroppedSymbolRecords({
    sides: {
      headTree: "head",
      incoming: input.incoming.map((side, index) => ({
        tree: `tip${index}`,
        ...(side.base === undefined ? {} : { baseTree: `base${index}` }),
      })),
    },
    result,
    readGit,
    readBlobs: () => new Map(),
  }).map((record) => [
    record.entity.id,
    record.relationships.map((link) => [link.type, link.to] as Link),
  ]);
}

const IMPLEMENTS: Link = ["implements", "REQ-a"];
const OTHER: Link = ["implements", "REQ-b"];
const COVERED: Link = ["covered_by", "TEST-a"];

describe("code links a merge would lose", () => {
  const both = manifest({ "SYM-a": [IMPLEMENTS, COVERED] });

  test("a link HEAD holds and the result lacks, with all the record's links", () => {
    for (const kept of [[COVERED], [IMPLEMENTS]] as Link[][])
      expect(
        dropped({
          head: both,
          incoming: [{ base: both, tip: manifest({ "SYM-a": kept }) }],
          result: { "SYM-a": kept },
        }),
      ).toStrictEqual([["SYM-a", [COVERED, IMPLEMENTS].sort().reverse()]]);
  });

  test("a record the result no longer has, or names after another symbol", () => {
    const sides = [{ base: both, tip: both }];
    expect(
      dropped({ head: both, incoming: sides, result: {} }).map(([id]) => id),
    ).toStrictEqual(["SYM-a"]);
    expect(
      dropped({
        head: both,
        incoming: sides,
        result: { "SYM-a": [IMPLEMENTS, COVERED] },
        titles: { "SYM-a": "renamed" },
      }).map(([id]) => id),
    ).toStrictEqual(["SYM-a"]);
  });

  test("nothing when the result keeps every link", () => {
    expect(
      dropped({
        head: both,
        incoming: [{ base: both, tip: both }],
        result: { "SYM-a": [IMPLEMENTS, COVERED] },
      }),
    ).toStrictEqual([]);
  });

  test("not a link HEAD removed earlier that the other side still holds", () => {
    const without = manifest({ "SYM-a": [COVERED] });
    expect(
      dropped({
        head: without,
        incoming: [{ base: both, tip: both }],
        result: { "SYM-a": [COVERED] },
      }),
    ).toStrictEqual([]);
  });

  test("a link a merged side added that the merge did not take", () => {
    const before = manifest({ "SYM-a": [IMPLEMENTS] });
    expect(
      dropped({
        head: before,
        incoming: [
          {
            base: before,
            tip: manifest({ "SYM-a": [IMPLEMENTS, OTHER], "SYM-b": [OTHER] }),
          },
        ],
        result: { "SYM-a": [IMPLEMENTS] },
      }),
    ).toStrictEqual([
      ["SYM-a", [IMPLEMENTS, OTHER]],
      ["SYM-b", [OTHER]],
    ]);
  });

  test("every link of a side that shares no history counts as added", () => {
    expect(
      dropped({
        head: manifest({}).replace("symbols:\n", "symbols: []\n"),
        incoming: [{ tip: manifest({ "SYM-b": [OTHER] }) }],
        result: {},
      }),
    ).toStrictEqual([["SYM-b", [OTHER]]]);
  });

  test("only implements and covered_by are code links", () => {
    expect(
      dropped({
        head: manifest({ "SYM-a": [["relates_to", "REQ-a"]] }),
        incoming: [],
        result: { "SYM-a": [] },
      }),
    ).toStrictEqual([]);
  });
});

describe("dropped records whose coverage is judged", () => {
  const symbol = (id: string, links: Link[]) =>
    ({
      entity: { id, type: "symbol", title: id },
      relationships: links.map(([type, to]) => ({ type, from: id, to })),
    }) as unknown as ExtractionResult;
  const requirement = (id: string, extra: object, links: Link[] = []) =>
    ({
      entity: { id, type: "req", title: id, status: "open", ...extra },
      relationships: links.map(([type, to]) => ({ type, from: id, to })),
    }) as unknown as ExtractionResult;
  const records = [
    symbol("SYM-firm", [
      ["covered_by", "TEST-a"],
      ["implements", "REQ-firm"],
    ]),
    symbol("SYM-loose", [
      ["implements", "REQ-loose"],
      ["covered_by", "REQ-firm"],
      ["implements", "REQ-gone"],
    ]),
    symbol("SYM-removed", [["implements", "REQ-firm"]]),
  ];
  const result = [
    requirement("REQ-firm", { firmness: "firm" }),
    requirement("REQ-loose", { firmness: "default" }),
    symbol("SYM-firm", []),
    symbol("SYM-loose", []),
  ];

  test("those the result still has that implemented a current firm requirement", () => {
    expect(mergeDroppedCoverageIds(records, result)).toStrictEqual([
      "SYM-firm",
    ]);
  });

  test("none once another requirement supersedes the firm one", () => {
    expect(
      mergeDroppedCoverageIds(records, [
        ...result,
        requirement("REQ-next", {}, [["supersedes", "REQ-firm"]]),
      ]),
    ).toStrictEqual([]);
  });
});
