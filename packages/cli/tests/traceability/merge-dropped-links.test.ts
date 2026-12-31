import { describe, expect, test } from "bun:test";
import {
  type FirmEditReceipt,
  firmEditLegacyReceiptPath,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  type MergeDroppedRecord,
  judgeMergeDroppedRecords,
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
  keptTitles?: [string, string][];
  records?: MergeDroppedRecord[];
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
        commit: `tip${index}`,
        tree: `tip${index}`,
        ...(side.base === undefined ? {} : { baseTree: `base${index}` }),
      })),
    },
    result,
    readGit,
    readBlobs: () => new Map(),
  })
    .map((record) => {
      input.keptTitles?.push([record.entity.id, record.entity.title]);
      input.records?.push(record);
      return record;
    })
    .map((record) => [
      record.entity.id,
      record.relationships.map((link) => [link.type, link.to] as Link),
    ]);
}

const coverageIds = (...args: Parameters<typeof judgeMergeDroppedRecords>) =>
  judgeMergeDroppedRecords(...args).coverageIds;
const linkWarnings = (...args: Parameters<typeof judgeMergeDroppedRecords>) =>
  judgeMergeDroppedRecords(...args).warnings;

const IMPLEMENTS: Link = ["implements", "REQ-a"];
const OTHER: Link = ["implements", "REQ-b"];
const COVERED: Link = ["covered_by", "TEST-a"];

describe("code links a merge would lose", () => {
  const both = manifest({ "SYM-a": [IMPLEMENTS, COVERED] });

  test("a link both sides hold and the result lacks, with all the record's links", () => {
    for (const kept of [[COVERED], [IMPLEMENTS]] as Link[][])
      expect(
        dropped({
          head: both,
          incoming: [{ base: both, tip: both }],
          result: { "SYM-a": kept },
        }),
      ).toStrictEqual([["SYM-a", [IMPLEMENTS, COVERED]]]);
  });

  test("a link only HEAD added that the result lacks", () => {
    const before = manifest({ "SYM-a": [COVERED] });
    expect(
      dropped({
        head: both,
        incoming: [{ base: before, tip: before }],
        result: { "SYM-a": [COVERED] },
      }),
    ).toStrictEqual([["SYM-a", [IMPLEMENTS, COVERED]]]);
  });

  test("not a record a merged side renamed, which keeps the new name", () => {
    const tip = manifest(
      { "SYM-a": [IMPLEMENTS, COVERED] },
      { "SYM-a": "renamed" },
    );
    const merge = (result: Link[]) => {
      const keptTitles: [string, string][] = [];
      const records = dropped({
        head: both,
        incoming: [{ base: both, tip }],
        result: { "SYM-a": result },
        titles: { "SYM-a": "renamed" },
        keptTitles,
      });
      return { records, keptTitles };
    };
    expect(merge([IMPLEMENTS, COVERED]).records).toStrictEqual([]);
    expect(merge([COVERED]).keptTitles).toStrictEqual([["SYM-a", "renamed"]]);
  });

  test("a rename only HEAD made that the result undid", () => {
    expect(
      dropped({
        head: manifest({ "SYM-a": [IMPLEMENTS] }, { "SYM-a": "renamed" }),
        incoming: [{ base: both, tip: both }],
        result: { "SYM-a": [IMPLEMENTS, COVERED] },
      }).map(([id]) => id),
    ).toStrictEqual(["SYM-a"]);
  });

  test("a link both sides added is one link", () => {
    const before = manifest({ "SYM-a": [COVERED] });
    expect(
      dropped({
        head: both,
        incoming: [{ base: before, tip: both }],
        result: { "SYM-a": [COVERED] },
      }),
    ).toStrictEqual([["SYM-a", [IMPLEMENTS, COVERED]]]);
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
    expect(coverageIds(records, result)).toStrictEqual(["SYM-firm"]);
  });

  test("none once another requirement supersedes the firm one", () => {
    expect(
      coverageIds(records, [
        ...result,
        requirement("REQ-next", {}, [["supersedes", "REQ-firm"]]),
      ]),
    ).toStrictEqual([]);
  });
});

describe("the warnings for dropped links", () => {
  const record = (title: string, links: Link[]) =>
    ({
      entity: { id: "SYM-a", type: "symbol", title },
      relationships: links.map(([type, to]) => ({ type, from: "SYM-a", to })),
    }) as unknown as ExtractionResult;

  test("one for each link the result lacks, naming symbol, type and target", () => {
    const warnings = linkWarnings(
      [record("a", [IMPLEMENTS, COVERED])],
      [record("a", [IMPLEMENTS])],
    );
    expect(warnings).toStrictEqual([
      {
        id: "merge_dropped_code_link",
        severity: "warning",
        blocking: false,
        symbolId: "SYM-a",
        linkType: "covered_by",
        target: "TEST-a",
        message:
          "The merge drops the covered_by link from SYM-a (a) to TEST-a.",
        suggestion:
          "Restore the link and stage it if the merge resolution lost it.",
      },
    ]);
  });

  test("no advice to restore a link of a symbol HEAD removed itself", () => {
    const before = manifest({ "SYM-a": [COVERED] });
    const records: MergeDroppedRecord[] = [];
    dropped({
      head: "symbols: []\n",
      incoming: [
        { base: before, tip: manifest({ "SYM-a": [COVERED, IMPLEMENTS] }) },
      ],
      result: {},
      records,
    });
    expect(
      linkWarnings(records, []).map((warning) => warning.suggestion),
    ).toStrictEqual([
      "HEAD removed this symbol itself, so there is nothing to restore: leave the link out, and remove any review receipt recorded for it.",
    ]);
  });

  test("nothing for a link a merged side removed", () => {
    expect(
      linkWarnings(
        [
          {
            ...record("a", [IMPLEMENTS]),
            removedByMergedSide: new Set(["implements\0REQ-a"]),
          },
        ],
        [],
      ),
    ).toStrictEqual([]);
  });

  test("restoring is advised unless HEAD removed the symbol and the result has none", () => {
    const restore =
      "Restore the link and stage it if the merge resolution lost it.";
    const advice = (records: MergeDroppedRecord[], result: ExtractionResult[]) =>
      linkWarnings(records, result).map((warning) => warning.suggestion);
    expect(
      advice(
        [{ ...record("a", [IMPLEMENTS]), removedByHead: true }],
        [record("a", [])],
      ),
    ).toStrictEqual([restore]);
    const held: MergeDroppedRecord[] = [];
    const before = manifest({ "SYM-a": [IMPLEMENTS] });
    dropped({
      head: before,
      incoming: [{ base: before, tip: before }],
      result: {},
      records: held,
    });
    expect(advice(held, [])).toStrictEqual([restore]);
  });

  test("every link of a record the result removed or renamed", () => {
    for (const result of [[], [record("b", [IMPLEMENTS, COVERED])]])
      expect(
        linkWarnings([record("a", [IMPLEMENTS, COVERED])], result).map(
          (warning) => warning.linkType,
        ),
      ).toStrictEqual(["implements", "covered_by"]);
  });
});

describe("a link a merged side removed", () => {
  const before = manifest({ "SYM-a": [IMPLEMENTS, COVERED] });
  const after = manifest({ "SYM-a": [COVERED] });
  const path = firmEditReceiptPath("REQ-a", "a.ts", "SYM-a") as string;
  const receipt = (change: Partial<FirmEditReceipt> = {}) =>
    serializeFirmEditReceipt({
      version: 1,
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "SYM-a",
      verdict: "keeps",
      note: "The link moved.",
      statementHash: firmEditStatementHash("Body."),
      codeHash: "removed",
      startLine: 0,
      endLine: 0,
      recordedAt: "2026-12-29T00:00:00.000Z",
      ...change,
    } as FirmEditReceipt);

  /**
   * The records reported when the merged side's tip is `tip`, its receipt
   * files are `files`, and the commit that last wrote one is `written`.
   */
  function reported(input: {
    files?: Record<string, string>;
    written?: string;
    baseCommit?: string;
    tip?: string;
    requirementGone?: boolean;
    asked?: string[][];
    result?: string[];
    links?: string[];
    head?: string;
    reads?: string[];
    shared?: string;
  }) {
    const trees: Record<string, string> = {
      head: input.head ?? before,
      base0: input.shared ?? before,
      tip0: input.tip ?? after,
    };
    const readGit = (args: readonly string[]) => {
      if (args[0] === "log") {
        input.asked?.push([...args]);
        return Buffer.from(`${input.written ?? "wrote"}\n`);
      }
      if (args[0] === "show") {
        const [revision, file] = (args[1] as string).split(":") as [
          string,
          string,
        ];
        const held =
          revision === "tip0"
            ? input.files?.[file]
            : file === ".kb/requirements/REQ-a.md"
              ? document("REQ-a")
              : undefined;
        if (held === undefined) throw new Error("missing");
        return Buffer.from(held);
      }
      if (args[0] === "ls-tree") {
        const tree = args[3] as string;
        input.reads?.push(tree);
        const targets =
          tree === "wrote" && input.requirementGone ? ["TEST-a"] : TARGETS;
        return Buffer.from(
          [`symbols:${tree}\t.kb/symbols.yaml`]
            .concat(
              targets.map((id) => `${id}:${tree}\t.kb/requirements/${id}.md`),
            )
            .map((entry) => `100644 blob ${entry}\0`)
            .join(""),
        );
      }
      const [kind, tree] = (args[2] as string).split(":") as [string, string];
      return Buffer.from(
        kind === "symbols" ? (trees[tree] ?? before) : document(kind),
      );
    };
    return mergeDroppedSymbolRecords({
      sides: {
        headTree: "head",
        incoming: [
          {
            commit: "theirs",
            ...(input.baseCommit === undefined
              ? {}
              : { baseCommit: input.baseCommit }),
            tree: "tip0",
            baseTree: "base0",
          },
        ],
      },
      result: [
        {
          entity: { id: "SYM-a", type: "symbol", title: "SYM-a" },
          relationships: (input.result ?? ["covered_by"]).map((type) => ({
            type,
            from: "SYM-a",
            to: "TEST-a",
          })),
        } as unknown as ExtractionResult,
      ],
      readGit,
      readBlobs: () => new Map(),
    }).map((record) => {
      input.links?.push(...record.relationships.map((link) => link.type));
      return record.entity.id;
    });
  }

  test("is exempt with a keeps receipt current where it was written", () => {
    const asked: string[][] = [];
    expect(
      reported({ files: { [path]: receipt() }, baseCommit: "shared", asked }),
    ).toStrictEqual([]);
    const legacy = firmEditLegacyReceiptPath(
      "REQ-a",
      "a.ts",
      "SYM-a",
    ) as string;
    expect(asked).toStrictEqual([
      ["log", "-1", "--format=%H", "shared..theirs", "--", path, legacy],
    ]);
    expect(reported({ files: { [legacy]: receipt() }, asked })).toStrictEqual(
      [],
    );
    expect(asked[1]?.[3]).toBe("theirs");
  });

  test("is a drop without a receipt that was accepted", () => {
    const asked: string[][] = [];
    expect(reported({ asked })).toStrictEqual(["SYM-a"]);
    expect(asked).toStrictEqual([]);
    const files = { [path]: receipt() };
    for (const refused of [
      { files, written: "" },
      { files, requirementGone: true },
      { files: { [path]: receipt({ verdict: "changes" }) } },
      {
        files: {
          [path]: receipt({ statementHash: firmEditStatementHash("Other.") }),
        },
      },
      {
        files: {
          [path]: receipt({ codeHash: firmEditStatementHash("code") }),
        },
      },
    ])
      expect(reported(refused)).toStrictEqual(["SYM-a"]);
  });

  test("is exempt when the branch removed the record whole", () => {
    expect(
      reported({
        files: { [path]: receipt() },
        tip: "symbols: []\n",
        result: [],
        head: manifest({ "SYM-a": [IMPLEMENTS] }),
      }),
    ).toStrictEqual([]);
  });

  test("reads the knowledge of the commit that wrote two receipts once", () => {
    const other = firmEditReceiptPath("REQ-b", "a.ts", "SYM-a") as string;
    const two = manifest({ "SYM-a": [IMPLEMENTS, ["implements", "REQ-b"]] });
    const reads: string[] = [];
    reported({
      files: {
        [path]: receipt(),
        [other]: receipt({ requirementId: "REQ-b" }),
      },
      head: two,
      shared: two,
      reads,
    });
    expect(reads.filter((tree) => tree === "wrote")).toHaveLength(1);
  });

  test("has no receipt when it is a covered_by link", () => {
    const links: string[] = [];
    expect(
      reported({
        files: { [path]: receipt() },
        tip: manifest({ "SYM-a": [] }),
        result: [],
        links,
      }),
    ).toStrictEqual(["SYM-a"]);
    expect(links).toStrictEqual(["covered_by"]);
  });
});

describe("an implements link a merged side removed with no receipt", () => {
  const held = manifest({
    "SYM-a": [IMPLEMENTS, COVERED],
    "SYM-b": [IMPLEMENTS],
  });
  const gone = manifest({ "SYM-a": [COVERED], "SYM-b": [IMPLEMENTS] });
  const requirement = (firmness: string) =>
    `---\nid: REQ-a\ntitle: REQ-a\nstatus: open\nfirmness: ${firmness}\n---\nBody.\n`;
  type Revision = {
    manifest: string;
    firmness?: string;
    removedRequirement?: boolean;
    superseded?: boolean;
  };
  const successor =
    "---\nid: REQ-b\ntitle: REQ-b\nstatus: open\nlinks:\n  - type: supersedes\n    target: REQ-a\n---\nBody.\n";

  /**
   * The records reported when the merged side's commits are `history`, newest
   * first, over `revisions`, and the result holds `result` as SYM-a's links.
   */
  function reported(input: {
    history: string;
    revisions: Record<string, Revision>;
    result?: Link[];
    asked?: string[][];
    reads?: string[];
    calls?: number;
    /** Revisions merged in beside `tip0`, from the same merge base. */
    others?: string[];
    /** Set when the default branch already holds the merged commit. */
    published?: boolean;
  }) {
    const revisions: Record<string, Revision> = {
      head: { manifest: held, firmness: "default" },
      base0: { manifest: held },
      tip0: { manifest: gone },
      ...input.revisions,
    };
    const readGit = (args: readonly string[]) => {
      if (args[0] === "log") {
        input.asked?.push([...args]);
        return Buffer.from(input.history);
      }
      if (args[0] === "show") throw new Error("missing");
      const spec = args[0] === "ls-tree" ? `:${args[3]}` : (args[2] as string);
      const [kind, tree] = spec.split(":") as [string, string];
      const revision = revisions[tree];
      if (revision === undefined) throw new Error(`no revision ${tree}`);
      if (args[0] === "ls-tree") {
        input.reads?.push(tree);
        const requirements = revision.removedRequirement ? ["TEST-a"] : TARGETS;
        return Buffer.from(
          [`symbols:${tree}\t.kb/symbols.yaml`]
            .concat(
              requirements.map(
                (id) => `${id}:${tree}\t.kb/requirements/${id}.md`,
              ),
            )
            .map((entry) => `100644 blob ${entry}\0`)
            .join(""),
        );
      }
      if (kind === "symbols") return Buffer.from(revision.manifest);
      if (kind === "REQ-a")
        return Buffer.from(requirement(revision.firmness ?? "firm"));
      return Buffer.from(
        kind === "REQ-b" && revision.superseded ? successor : document(kind),
      );
    };
    const link = ([type, to]: Link) => ({ type, from: "SYM-a", to });
    const merge = {
      sides: {
        headTree: "head",
        incoming: [
          {
            commit: "theirs",
            baseCommit: "shared",
            tree: "tip0",
            baseTree: "base0",
            ...(input.published === undefined
              ? {}
              : { published: input.published }),
          },
          ...(input.others ?? []).map((tree) => ({
            commit: tree,
            baseCommit: "shared",
            tree,
            baseTree: "base0",
          })),
        ],
      },
      result: [
        {
          entity: {
            id: "REQ-a",
            type: "req",
            title: "REQ-a",
            status: "open",
            firmness: "firm",
          },
          relationships: [],
        },
        {
          entity: { id: "SYM-a", type: "symbol", title: "SYM-a" },
          relationships: (input.result ?? [COVERED]).map(link),
        },
        {
          entity: { id: "SYM-b", type: "symbol", title: "SYM-b" },
          relationships: [link(IMPLEMENTS)],
        },
      ] as unknown as ExtractionResult[],
      readGit,
      readBlobs: () => new Map<string, Buffer>(),
    };
    for (let call = 1; call < (input.calls ?? 1); call += 1)
      mergeDroppedSymbolRecords(merge);
    return mergeDroppedSymbolRecords(merge);
  }
  const ids = (input: Parameters<typeof reported>[0]) =>
    reported(input).map((record) => record.entity.id);

  test("is exempt when the commit that removed it held no firm requirement", () => {
    const asked: string[][] = [];
    expect(
      ids({
        history: "late c1\nc1 base0\n",
        revisions: {
          late: { manifest: gone },
          c1: { manifest: gone, firmness: "default" },
        },
        asked,
      }),
    ).toStrictEqual([]);
    expect(asked).toStrictEqual([
      [
        "log",
        "--topo-order",
        "--format=%H %P",
        "-n",
        "201",
        "shared..theirs",
        "--",
        ".kb/symbols.yaml",
        ".kb/symbols.yml",
        ".kb/relationships",
      ],
    ]);
  });

  test("is exempt when that commit had superseded or removed the requirement", () => {
    for (const change of [{ superseded: true }, { removedRequirement: true }])
      expect(
        ids({
          history: "c1 base0\n",
          revisions: { c1: { manifest: gone, ...change } },
        }),
      ).toStrictEqual([]);
  });

  test("is reported when the commit that removed it held a firm requirement", () => {
    expect(
      ids({
        history: "kept c1\nc1 base0\n",
        revisions: {
          kept: { manifest: held, firmness: "default" },
          c1: { manifest: gone },
        },
      }),
    ).toStrictEqual(["SYM-a"]);
  });

  test("passes over a merge commit one of whose parents had already lost it", () => {
    expect(
      ids({
        history: "join base0 c1\nc1 base0\n",
        revisions: {
          join: { manifest: gone, firmness: "default" },
          c1: { manifest: gone },
        },
      }),
    ).toStrictEqual(["SYM-a"]);
  });

  test("is exempt when the default branch already holds the removal", () => {
    const firmAllAlong = { history: "", revisions: {} };
    expect(ids({ ...firmAllAlong, published: true })).toStrictEqual([]);
    expect(ids({ ...firmAllAlong, published: false })).toStrictEqual([
      "SYM-a",
    ]);
  });

  test("is reported when no commit of the branch removed it", () => {
    expect(ids({ history: "", revisions: {} })).toStrictEqual(["SYM-a"]);
    expect(
      ids({ history: "late late\n", revisions: { late: { manifest: gone } } }),
    ).toStrictEqual(["SYM-a"]);
  });

  test("is reported when HEAD holds the target as a firm requirement", () => {
    const asked: string[][] = [];
    expect(
      ids({
        history: "c1 shared\n",
        revisions: {
          head: { manifest: held },
          c1: { manifest: gone, firmness: "default" },
        },
        asked,
      }),
    ).toStrictEqual(["SYM-a"]);
    expect(asked).toStrictEqual([]);
  });

  const promotedLater = {
    history: "c1 base0\n",
    revisions: { c1: { manifest: gone, firmness: "default" } },
  };

  test("is reported when another merged side holds the link to a firm rule", () => {
    expect(
      ids({
        history: promotedLater.history,
        revisions: {
          ...promotedLater.revisions,
          tip1: { manifest: held, firmness: "firm" },
        },
        others: ["tip1"],
      }),
    ).toStrictEqual(["SYM-a"]);
  });

  test("is exempt when another merged side holds the link to no firm rule, or a firm rule without the link", () => {
    for (const tip1 of [
      { manifest: held, firmness: "default" },
      { manifest: gone, firmness: "firm" },
    ])
      expect(
        ids({
          history: promotedLater.history,
          revisions: { ...promotedLater.revisions, tip1 },
          others: ["tip1"],
        }),
      ).toStrictEqual([]);
  });

  test("searches only the newest commits of a long branch, and says so", () => {
    const later = (count: number) => "late late\n".repeat(count);
    const search = (history: string) =>
      reported({
        history,
        revisions: {
          late: { manifest: gone },
          ...promotedLater.revisions,
        },
      });
    expect(search(`${later(199)}c1 base0\n`)).toStrictEqual([]);
    const capped = search(`${later(200)}c1 base0\n`);
    expect(capped.map((record) => record.historyCapped)).toStrictEqual([
      new Set(["implements\0REQ-a"]),
    ]);
    expect(
      search(later(200)).map((record) => record.historyCapped),
    ).toStrictEqual([undefined]);
    const kept = {
      entity: { id: "SYM-a", type: "symbol", title: "SYM-a" },
      relationships: [{ type: "covered_by", from: "SYM-a", to: "TEST-a" }],
    } as unknown as ExtractionResult;
    expect(linkWarnings(capped, [kept])).toStrictEqual([
      {
        id: "merge_dropped_code_link",
        severity: "warning",
        blocking: false,
        symbolId: "SYM-a",
        linkType: "implements",
        target: "REQ-a",
        message:
          "The merged branch removed the implements link from SYM-a (SYM-a) to REQ-a. Only the newest 200 of its commits that changed the knowledge base were searched for the one that removed it, so the removal is judged as unreviewed.",
        suggestion:
          "Answer the finding the gate raises for this link, or restore the link.",
      },
    ]);
  });

  test("reads the merge base from the tree already compiled", () => {
    const reads: string[] = [];
    expect(
      ids({
        history: "c1 shared\n",
        revisions: { c1: { manifest: gone, firmness: "default" } },
        reads,
      }),
    ).toStrictEqual([]);
    expect(reads.toSorted()).toStrictEqual(["base0", "c1", "head", "tip0"]);
  });

  test("compiles each revision once over the calls on one snapshot", () => {
    const reads: string[] = [];
    ids({
      history: "c1 shared\n",
      revisions: { c1: { manifest: gone, firmness: "default" } },
      reads,
      calls: 2,
    });
    expect(reads.toSorted()).toStrictEqual(["base0", "c1", "head", "tip0"]);
  });

  test("marks only the links the merged side removed", () => {
    const records = reported({
      history: "c1 base0\n",
      revisions: { c1: { manifest: gone } },
      result: [],
    });
    expect(records.map((record) => record.removedByMergedSide)).toStrictEqual([
      new Set(["implements\0REQ-a"]),
    ]);
  });
});
