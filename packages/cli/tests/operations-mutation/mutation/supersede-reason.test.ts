import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

type Row = Record<string, unknown>;

/** The entities loadEntities answers with, by id. */
const STORE = new Map<string, Row>();

// A copy: the module's own exports are replaced by the mock below.
const entities = {
  ...(await import("../../../src/public/operations/discovery-entities.js")),
};

mock.module("../../../src/public/operations/discovery-entities.js", () => ({
  ...entities,
  loadEntities: async (_prolog: unknown, input: { id?: string }) => {
    const row = input.id === undefined ? undefined : STORE.get(input.id);
    return row === undefined ? [] : [row];
  },
}));

const {
  assertSupersededReasons,
  carriedReason,
  droppedReasonNote,
  dropsOnCitedWords,
  supersedeReasonRefusal,
  supersedeReasons,
  SUPERSEDE_REASON_ISSUE,
} = await import("../../../src/operations/mutation/supersede-reason.js");

type Input = Parameters<typeof supersedeReasons>[0];

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-supersede-reason-"));
  mkdirSync(path.join(root, "docs"));
  writeFileSync(
    path.join(root, "docs", "old.md"),
    "# Old\n\n## Context\n\nMail must stay out of the archive unless a sender is listed.\n",
  );
  writeFileSync(
    path.join(root, "docs", "adr.md"),
    "# ADR\n\n## Decision\n\nKeep a decision record.\n",
  );
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  // Other files in this process read the real module.
  mock.module(
    "../../../src/public/operations/discovery-entities.js",
    () => entities,
  );
});

/** A prolog whose stored supersedes links and linked ADRs are given. */
function context(stored: readonly string[] = [], adrs: readonly string[] = []) {
  return {
    workspaceRoot: root,
    prolog: {
      query: async (goal: string) => {
        if (goal.startsWith("kb_relationship(supersedes,")) {
          return {
            success: stored.some((id) => goal.includes(`'${id}')`)),
            bindings: {},
          };
        }
        return { success: true, bindings: { As: `[${adrs.join(",")}]` } };
      },
    },
  } as unknown as Parameters<typeof supersedeReasons>[1];
}

function write(overrides: Row = {}, relationships: Row[] = []): Input {
  return {
    type: "req",
    id: "REQ-new",
    properties: { title: "New", status: "open" },
    relationships: [
      { type: "supersedes", from: "REQ-new", to: "REQ-old" },
      ...relationships,
    ],
    ...overrides,
  } as unknown as Input;
}

const EARLIER = "Owners forget to add themselves to the allowed senders.";

describe("supersede reasons", () => {
  test("a write that is not a requirement, or supersedes nothing, leaves no gap", async () => {
    STORE.clear();
    const none = { reason: undefined, gaps: [], dropped: [] };
    expect(await supersedeReasons(write({ type: "fact" }), context())).toEqual(
      none,
    );
    expect(
      await supersedeReasons(write({ relationships: [] }), context()),
    ).toEqual(none);
  });

  test("a stored supersedes link is not asked about again", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", rationale: EARLIER });
    const reasons = await supersedeReasons(
      write({ why: "Another reason." }),
      context(["REQ-old"]),
    );
    expect(reasons.gaps).toEqual([]);
  });

  test("a requirement without a reason, or one that is missing, leaves no gap", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", rationale: "Reason not stated" });
    const reasons = await supersedeReasons(
      write({ why: "New reason." }, [
        { type: "supersedes", from: "REQ-new", to: "REQ-gone" },
      ]),
      context(),
    );
    expect(reasons).toEqual({
      reason: "New reason.",
      gaps: [],
      dropped: [],
    });
  });

  test("a reason that is not carried is a gap, and carrying it closes the gap", async () => {
    STORE.clear();
    STORE.set("REQ-old", {
      id: "REQ-old",
      rationale: `${EARLIER}\nSuperseded by REQ-x.`,
    });
    const gap = await supersedeReasons(
      write({ why: "A forged mail got in." }),
      context(),
    );
    expect(gap.gaps).toEqual([{ id: "REQ-old", reason: EARLIER }]);
    expect(carriedReason(gap.reason, gap.gaps)).toContain(EARLIER);
    expect(carriedReason(gap.reason, gap.gaps)).toContain(
      "A forged mail got in.",
    );
    const carried = await supersedeReasons(
      write({ why: carriedReason(gap.reason, gap.gaps) }),
      context(),
    );
    expect(carried.gaps).toEqual([]);
    expect(carried.dropped).toEqual([]);
  });

  test("the reason is read from the rationale property sent, else the stored requirement", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", rationale: EARLIER });
    const sent = await supersedeReasons(
      write({
        properties: { title: "New", rationale: `New. ${EARLIER}` },
      }),
      context(),
    );
    expect(sent.gaps).toEqual([]);

    STORE.set("REQ-new", { id: "REQ-new", rationale: `Stored. ${EARLIER}` });
    expect((await supersedeReasons(write(), context())).gaps).toEqual([]);
    STORE.set("REQ-new", { id: "REQ-new", rationale: "Reason not stated" });
    const unrecorded = await supersedeReasons(write(), context());
    expect(unrecorded.reason).toBeUndefined();
    expect(unrecorded.gaps).toHaveLength(1);
    STORE.delete("REQ-new");
    expect((await supersedeReasons(write(), context())).reason).toBeUndefined();
  });

  test("the reason of an old requirement is read from its body section, not from a linked decision record", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", source: "docs/old.md" });
    const section = await supersedeReasons(write({ why: "New." }), context());
    expect(section.gaps).toEqual([
      {
        id: "REQ-old",
        reason: "Mail must stay out of the archive unless a sender is listed.",
      },
    ]);

    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old" });
    STORE.set("ADR-1", {
      id: "ADR-1",
      status: "accepted",
      source: "docs/adr.md",
    });
    const adr = await supersedeReasons(
      write({ why: "New." }),
      context([], ["'ADR-1'"]),
    );
    expect(adr.gaps).toEqual([]);
  });

  test("words cited as origin.ref drop a reason, from the write or from the stored requirement", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", rationale: EARLIER });
    const words = "that no longer applies to the archive";
    const dropped = await supersedeReasons(
      write({
        why: "A forged mail got in.",
        dropsReason: words,
        properties: {
          title: "New",
          origin: { kind: "human", ref: `The owner said: ${words}.` },
        },
      }),
      context(),
    );
    expect(dropped.gaps).toEqual([]);
    expect(dropped.dropped).toEqual([{ id: "REQ-old", reason: EARLIER }]);

    STORE.set("REQ-new", {
      id: "REQ-new",
      origin: { kind: "human", ref: `The owner said: ${words}.` },
    });
    const stored = await supersedeReasons(
      write({ why: "A forged mail got in.", dropsReason: words }),
      context(),
    );
    expect(stored.dropped).toHaveLength(1);

    STORE.delete("REQ-new");
    const uncited = await supersedeReasons(
      write({ why: "A forged mail got in.", dropsReason: words }),
      context(),
    );
    expect(uncited.gaps).toHaveLength(1);
  });

  test("a dropping needs two words that the cited words hold", () => {
    expect(dropsOnCitedWords("no longer", "It is no longer needed")).toBe(true);
    expect(dropsOnCitedWords("longer", "It is no longer needed")).toBe(false);
    expect(dropsOnCitedWords("no  LONGER", "It is no longer needed")).toBe(
      true,
    );
    expect(dropsOnCitedWords("no more", "It is no longer needed")).toBe(false);
    expect(dropsOnCitedWords(undefined, "It is no longer needed")).toBe(false);
  });

  test("a reason of two parts, one carried from an earlier supersede, is quoted whole and the retry passes", async () => {
    STORE.clear();
    const owner =
      "Owners forget to add themselves to the allowed senders, so their own mail is held back until someone notices the queue, and by then the sender has usually written again from another address. The allowlist is reviewed only when a person asks for it, never on a schedule, which is why a missing name stays missing for weeks.";
    const carried = "Junk in the archive made every later search noisy.";
    // The earlier supersede stored the owner reason with its own carried on.
    STORE.set("REQ-old", {
      id: "REQ-old",
      rationale: `${owner} ${carried}\nSuperseded by REQ-older.`,
    });
    expect(owner.length).toBeGreaterThan(300);
    const input = write({ why: "A forged mail got in." });
    let refusal: Error | undefined;
    await assertSupersededReasons(input, context()).catch((error) => {
      refusal = error as Error;
    });
    expect(refusal?.message).toContain(`REQ-old: "${owner} ${carried}"`);
    const reasons = await supersedeReasons(input, context());
    const retry = carriedReason(reasons.reason, reasons.gaps);
    const again = await supersedeReasons(write({ why: retry }), context());
    expect(again.gaps).toEqual([]);
    // Everything the refusal quotes, sent alone, passes too.
    const quotedText = /REQ-old: "([^"]*)"/.exec(refusal?.message ?? "")?.[1];
    const sent = await supersedeReasons(
      write({ why: `A forged mail got in. ${quotedText}` }),
      context(),
    );
    expect(sent.gaps).toEqual([]);
  });

  test("the refusal quotes each earlier reason and names the fixed rule", () => {
    const long = "word ".repeat(120).trim();
    const refusal = supersedeReasonRefusal("REQ-new", {
      reason: "New.",
      gaps: [
        { id: "REQ-a", reason: EARLIER },
        { id: "REQ-b", reason: long },
      ],
      dropped: [],
    });
    expect(refusal.message).toContain("supersedes REQ-a, REQ-b");
    expect(refusal.message).toContain(`REQ-a: "${EARLIER}"`);
    expect(refusal.message).toContain("REQ-b: ");
    expect(refusal.message.length).toBeLessThan(1200);
    expect(SUPERSEDE_REASON_ISSUE).toEqual({
      rule: "supersede_reason_dropped",
      field: "why",
    });
    expect(
      droppedReasonNote(
        "REQ-new",
        [{ id: "REQ-a", reason: EARLIER }],
        "gone now",
      ),
    ).toContain('"gone now"');
  });

  test("assertSupersededReasons refuses a gap, returns the note of a drop, and is silent otherwise", async () => {
    STORE.clear();
    STORE.set("REQ-old", { id: "REQ-old", rationale: EARLIER });
    await expect(
      assertSupersededReasons(write({ why: "Other." }), context()),
    ).rejects.toThrow("neither carries nor drops");
    expect(
      await assertSupersededReasons(write({ why: EARLIER }), context()),
    ).toEqual([]);
    const notes = await assertSupersededReasons(
      write({
        why: "Other.",
        dropsReason: "it no longer applies",
        properties: {
          title: "New",
          origin: { kind: "human", ref: "Owner: it no longer applies." },
        },
      }),
      context(),
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("it no longer applies");
  });
});
