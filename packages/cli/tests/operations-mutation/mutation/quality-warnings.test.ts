import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
  type QualityWarningInput,
  qualityWarnings,
} from "../../../src/operations/mutation/quality-warnings.js";
import * as discovery from "../../../src/public/operations/discovery-entities.js";

const restores: Array<() => void> = [];
beforeEach(() => {
  const load = spyOn(discovery, "loadEntities").mockImplementation((async (
    _prolog: unknown,
    filter: { id: string },
  ) => [{ id: filter.id, title: `Title of ${filter.id}` }]) as never);
  restores.push(() => load.mockRestore());
});
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
});

/** A store where `shared` requirements hold each proof, and `current` are current. */
function store(
  options: { shared?: string[]; current?: string[]; fail?: boolean } = {},
) {
  const goals: string[] = [];
  return {
    goals,
    query: async (goal: string) => {
      goals.push(goal);
      const list = goal.includes("member(R,")
        ? (options.current ?? [])
        : (options.shared ?? []);
      return {
        success: options.fail !== true,
        bindings: { Rs: `[${list.map((id) => `'${id}'`).join(",")}]` },
      };
    },
  };
}

function warn(input: Partial<QualityWarningInput> = {}) {
  return qualityWarnings({
    type: "req",
    id: "REQ-a",
    before: undefined,
    after: { title: "Keys rotate", semantic_text: "Keys must rotate." },
    relationships: [],
    prolog: store(),
    similar: async () => [],
    ...input,
  });
}

const kinds = (warnings: string[]) =>
  warnings.map((warning) => warning.split(":")[0]);

describe("title warnings", () => {
  test("a clean write raises none", async () => {
    expect(await warn()).toEqual([]);
  });

  test("warns on a title ending in an ellipsis or inside a word", async () => {
    for (const title of ["Keys must…", "Keys must...", "Keys mus"])
      expect(
        kinds(
          await warn({
            after: { title, semantic_text: "Keys must rotate." },
          }),
        ),
      ).toEqual(["title-cut"]);
    for (const title of ["Keys must", "Rotation", "Keys must rotate."])
      expect(
        await warn({ after: { title, semantic_text: "Keys must rotate." } }),
      ).toEqual([]);
  });

  test("says nothing about a title the write did not change", async () => {
    const after = { title: "Keys must…", semantic_text: "Keys must rotate." };
    expect(await warn({ before: after, after })).toEqual([]);
  });

  test("warns on a fact title that names a key or a clause", async () => {
    for (const title of ["max_age = 7", "Retention clause 2"])
      expect(
        kinds(await warn({ type: "fact", id: "FACT-a", after: { title } })),
      ).toEqual(["fact-title-key-shaped"]);
    expect(
      await warn({
        type: "fact",
        after: { title: "Orders are kept a week" },
      }),
    ).toEqual([]);
    // A fact's own key spelled as words is a key too.
    expect(
      kinds(
        await warn({
          type: "fact",
          after: { title: "Max Age = 7", property_key: "max_age" },
        }),
      ),
    ).toEqual(["fact-title-key-shaped"]);
    expect(
      await warn({
        type: "fact",
        after: { title: "Max Age = 7", claim_text: "Max Age = 7." },
      }),
    ).toEqual([]);
    expect(
      await warn({ type: "adr", after: { title: "max_age = 7" } }),
    ).toEqual([]);
  });
});

describe("long titles", () => {
  const titled = (length: number) => ({
    title: `${"k".repeat(length - 5)} rule`,
    semantic_text: "Keys must rotate.",
  });

  test("warns on a requirement title over 100 characters, and not at 100", async () => {
    expect(await warn({ after: titled(100) })).toEqual([]);
    expect(await warn({ after: titled(101) })).toEqual([
      "title-long: the title of REQ-a is 101 characters, over 100. Pass a short title that names the rule: title in kb_record or kb_supersede, properties.title in kb_upsert.",
    ]);
  });

  test("is about requirement titles only", async () => {
    expect(
      await warn({ type: "adr", id: "ADR-a", after: titled(140) }),
    ).toEqual([]);
  });

  test("does not ask again for a title that was also shortened", async () => {
    const long = {
      title: `Keys ${"x".repeat(120)}`,
      semantic_text: `Keys ${"x".repeat(120)} must rotate.`,
      firmness: "default",
    };
    expect(kinds(await warn({ after: long }))).toEqual(["title-long"]);
  });
});

describe("bundled requirements", () => {
  const bundled = (semantic_text: string, extra: object = {}) =>
    warn({ after: { title: "Rules", semantic_text, ...extra } });

  test("warns on four normative words or five sentences", async () => {
    expect(
      kinds(await bundled("A must b, never c, always d and shall e.")),
    ).toEqual(["requirement-bundled"]);
    expect(kinds(await bundled("A. B. C. D. E."))).toEqual([
      "requirement-bundled",
    ]);
    expect(await bundled("A must b, never c and always d. E. F. G.")).toEqual(
      [],
    );
  });

  test("leaves an umbrella or epic alone", async () => {
    for (const tag of ["umbrella", "epic"])
      expect(await bundled("A. B. C. D. E.", { tags: [tag] })).toEqual([]);
  });

  test("judges a statement only when it is new or changed, read from the body without semantic_text", async () => {
    const after = { title: "Rules", semantic_text: "A. B. C. D. E." };
    expect(await warn({ before: after, after })).toEqual([]);
    expect(kinds(await warn({ before: { title: "Rules" }, after }))).toEqual([
      "requirement-bundled",
    ]);
    expect(
      kinds(
        await warn({
          after: { title: "Rules" },
          body: "A must b. It must c. It must d. It must e.\n",
        }),
      ),
    ).toEqual(["requirement-bundled"]);
    expect(await warn({ after: { title: "Rules" } })).toEqual([]);
  });
});

describe("shared proofs", () => {
  const four = ["REQ-a", "REQ-b", "REQ-c", "REQ-d"];

  test("warns when a proof the write links or writes serves four requirements", async () => {
    const prolog = store({ shared: four });
    const got = await warn({
      after: { title: "Keys rotate" },
      prolog,
      relationships: [
        { type: "verified_by", from: "REQ-a", to: "TEST-b" },
        { type: "specified_by", from: "REQ-a", to: "SCEN-a" },
        { type: "validates", from: "TEST-c", to: "REQ-a" },
        { type: "relates_to", from: "REQ-a", to: "ADR-a" },
      ],
    });
    expect(got.map((warning) => warning.split(" ")[1])).toEqual([
      "SCEN-a",
      "TEST-b",
      "TEST-c",
    ]);
    expect(got[0]).toContain("4 current requirements (REQ-a, REQ-b");
    for (const type of ["scenario", "test"])
      expect(
        kinds(
          await warn({
            type,
            id: "TEST-own",
            after: { title: "Own" },
            prolog: store({ shared: four }),
          }),
        ),
      ).toEqual(["linked-to-many-requirements"]);
  });

  test("says nothing for three, or when the read fails or throws", async () => {
    const test = { type: "test", id: "TEST-own", after: { title: "Own" } };
    expect(
      await warn({ ...test, prolog: store({ shared: four.slice(1) }) }),
    ).toEqual([]);
    expect(
      await warn({ ...test, prolog: store({ shared: four, fail: true }) }),
    ).toEqual([]);
    expect(
      await warn({
        ...test,
        prolog: {
          query: async () => {
            throw new Error("down");
          },
        },
      }),
    ).toEqual([]);
  });
});

describe("similar requirements", () => {
  test("lists the three closest current requirements, not itself or a replaced one", async () => {
    const prolog = store({
      current: ["REQ-1", "REQ-2", "REQ-3", "REQ-4"],
    });
    const got = await warn({
      prolog,
      relationships: [{ type: "supersedes", from: "REQ-a", to: "REQ-old" }],
      similar: async () => [
        "REQ-a",
        "REQ-old",
        "REQ-closed",
        "REQ-1",
        "REQ-2",
        "REQ-3",
        "REQ-4",
      ],
    });
    expect(got).toEqual([
      "similar-requirements: check that none of these already says this; if one does, supersede it or link to it instead of keeping a duplicate: REQ-1 (Title of REQ-1); REQ-2 (Title of REQ-2); REQ-3 (Title of REQ-3).",
    ]);
    expect(prolog.goals.join()).not.toContain("'REQ-old'");
  });

  test("says nothing when nothing current is close, or the search fails", async () => {
    const found = async () => ["REQ-1"];
    expect(await warn({ similar: found })).toEqual([]);
    expect(
      await warn({ similar: found, prolog: store({ fail: true }) }),
    ).toEqual([]);
    expect(
      await warn({
        similar: async () => {
          throw new Error("no index");
        },
      }),
    ).toEqual([]);
  });

  test("compares only a new requirement, never a restated one", async () => {
    let asked = 0;
    const similar = async () => {
      asked += 1;
      return ["REQ-1"];
    };
    const before = { title: "Keys rotate", semantic_text: "Keys may rotate." };
    await warn({ similar, before });
    expect(asked).toBe(0);
    await warn({ similar });
    expect(asked).toBe(1);
    expect(await warn({ similar: undefined })).toEqual([]);
  });

  test("says the list was left out for time and names kb_search", async () => {
    expect(await warn({ similar: async () => null })).toEqual([
      "similar-requirements: skipped for time, so REQ-a was not compared with the requirements already recorded. Run kb_search with its statement to see them.",
    ]);
  });
});
