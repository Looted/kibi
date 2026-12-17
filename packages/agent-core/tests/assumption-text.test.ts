import { describe, expect, test } from "bun:test";

import {
  WHOLE_ASSUMPTION_CHARS,
  chooseAssumptions,
  clipClause,
  conditionRoom,
  exceptionClauses,
  meaningfulTerms,
  restsOnCoversException,
  saysNoLongerHolds,
  stopgapSentences,
} from "../src/assumption-text";
import { describeAssumptions } from "../src/snippets";

const BACKSTORY =
  "Last quarter a burst of refunds from one account drained the float and the bank flagged us.";
const CONDITION =
  "Counting per account across all stores was kept for now, since no account uses more than one store.";

describe("chooseAssumptions", () => {
  test("an assumption with a condition cue comes before the story around it, whole", () => {
    expect(chooseAssumptions([BACKSTORY, CONDITION])).toEqual({
      items: [CONDITION, BACKSTORY],
      more: 0,
    });
    expect(describeAssumptions([BACKSTORY, CONDITION])).toBe(
      ` (rests on: ${JSON.stringify(CONDITION)}; ${JSON.stringify(BACKSTORY)})`,
    );
    expect(describeAssumptions([BACKSTORY, CONDITION], { maxChars: 140 })).toBe(
      ` (rests on: ${JSON.stringify(CONDITION)} +1 more)`,
    );
  });

  test("a long backstory item does not push the condition out or cut it", () => {
    const story = `${BACKSTORY} ${"The bank asked for a review and we agreed to answer within a week. ".repeat(4)}`;
    const text = describeAssumptions([story, CONDITION], { maxChars: 150 });
    expect(text).toContain(CONDITION);
    expect(text).not.toContain("…");
  });

  test("a long item shows its condition sentence, cut only at a clause boundary", () => {
    const long = `${BACKSTORY} ${"We looked at several designs over many weeks, ".repeat(6)}The simplest thing is per-account counting, kept for now, until each store has its own float and a person signs it off.`;
    const [shown] = chooseAssumptions([long]).items;
    expect(shown?.length).toBeLessThanOrEqual(WHOLE_ASSUMPTION_CHARS);
    expect(shown).toContain("The simplest thing is per-account counting");
    expect(shown?.endsWith("…") || shown?.endsWith(".")).toBe(true);
    expect(shown).not.toMatch(/\w…$/);
  });

  test("with no cue anywhere the stored order stands", () => {
    expect(chooseAssumptions(["First.", "Second.", "Third."])).toEqual({
      items: ["First.", "Second."],
      more: 1,
    });
  });

  test("an assumption that repeats the reason is skipped unless nothing else is left", () => {
    const why = "Per-account counting is the simplest limit that stops a drain";
    expect(
      chooseAssumptions(
        [
          "per-account counting is the simplest limit that stops a drain",
          "Only one store ships for now",
        ],
        { why },
      ).items,
    ).toEqual(["Only one store ships for now"]);
    expect(
      chooseAssumptions(
        ["Per-account counting is the simplest limit that stops a drain"],
        { why },
      ).items,
    ).toHaveLength(1);
  });

  test("a short budget shows fewer assumptions whole, not more cut", () => {
    const one = "Only one store ships for now";
    const two = "Nobody has asked for a per-store limit yet";
    expect(chooseAssumptions([one, two], { maxChars: 40 }).items).toEqual([
      one,
    ]);
    expect(chooseAssumptions([one, two], { maxChars: 80 }).items).toEqual([
      one,
      two,
    ]);
  });

  test("blanks and duplicates are ignored and nothing recorded shows nothing", () => {
    expect(chooseAssumptions(undefined)).toEqual({ items: [], more: 0 });
    expect(chooseAssumptions(["  ", "a for now", "a for now"]).items).toEqual([
      "a for now",
    ]);
    expect(describeAssumptions([])).toBe("");
    expect(describeAssumptions(["only for now"], { maxChars: 10 })).toBe("");
  });
});

describe("clipClause", () => {
  test("keeps text that fits and cuts longer text at a sentence or clause boundary", () => {
    expect(clipClause("Short.", 20)).toBe("Short.");
    const text =
      "The limit exists to bound how much one account can move in a day, and it is checked on every refund that the server accepts.";
    expect(clipClause(text, 100)).toBe(
      "The limit exists to bound how much one account can move in a day…",
    );
    expect(
      clipClause(
        "One whole sentence here. And then a second one that runs on and on.",
        40,
      ),
    ).toBe("One whole sentence here.");
    expect(clipClause(`${"word ".repeat(40)}end`, 60).endsWith("word…")).toBe(
      true,
    );
  });

  test("a dash is a clause boundary", () => {
    expect(
      clipClause(
        "Every refund is checked against the daily limit — which is read from the settings file at start",
        70,
      ),
    ).toBe("Every refund is checked against the daily limit…");
  });
});

describe("stopgapSentences", () => {
  test("strong cues come before weak ones", () => {
    expect(
      stopgapSentences("Held until a review. Kept for now. Plain."),
    ).toEqual(["Kept for now.", "Held until a review."]);
  });
});

describe("the condition clause of a long assumption", () => {
  const WORKSPACES =
    "Nobody on the team is in more than one workspace, so counting per user across all their workspaces is fine for now.";

  test("shows every clause that carries a cue, whole, when they fit", () => {
    const long = `Per-user counts were chosen after a long review of the exports, ${WORKSPACES.charAt(0).toLowerCase()}${WORKSPACES.slice(1)}`;
    const shown = chooseAssumptions([long], { maxChars: 160 }).items[0];
    expect(shown).toBe(
      "…nobody on the team is in more than one workspace, so counting per user across all their workspaces is fine for now.",
    );
  });

  test("marks clauses left out between two that are kept", () => {
    const text =
      "Nobody has more than one workspace, which the sign-up flow enforces by design, so counting per user is fine for now.";
    expect(chooseAssumptions([text], { maxChars: 100 }).items[0]).toBe(
      "Nobody has more than one workspace… so counting per user is fine for now.",
    );
  });

  test("keeps the shortest cue clause that fits, then cuts at a word", () => {
    expect(chooseAssumptions([WORKSPACES], { maxChars: 62 }).items[0]).toBe(
      "Nobody on the team is in more than one workspace…",
    );
    const shown = chooseAssumptions([WORKSPACES], { maxChars: 30 }).items[0];
    expect(shown?.startsWith("Nobody on the team")).toBe(true);
    expect(shown?.endsWith("…")).toBe(true);
    const head = (shown as string).slice(0, -1);
    expect(WORKSPACES.startsWith(head)).toBe(true);
    expect(WORKSPACES[head.length]).toBe(" ");
  });

  test("a clause that is not the first is cut after a leading ellipsis", () => {
    const text =
      "The counting was settled in a long review with the whole team, so exports are counted per user as long as every user belongs to one workspace only.";
    const shown = chooseAssumptions([text], { maxChars: 45 })
      .items[0] as string;
    expect(shown.startsWith("…so exports")).toBe(true);
    expect(shown.length).toBeLessThanOrEqual(45);
  });

  test("conditionRoom is the room the first condition needs, zero for none", () => {
    expect(conditionRoom([WORKSPACES])).toBe(
      JSON.stringify(WORKSPACES).length + " (rests on: )".length,
    );
    expect(conditionRoom(undefined)).toBe(0);
  });
});

describe("saysNoLongerHolds", () => {
  const ITEM = "Pallets that are already labelled keep the bay they have.";

  test("a sentence with an ending cue that shares two meaningful terms releases the item", () => {
    expect(
      saysNoLongerHolds(
        'Ops lead: "Labelled pallets keeping a bay is no longer true."',
        ITEM,
      ),
    ).toBe(true);
    expect(
      saysNoLongerHolds("Bay rule is gone. The pallet bay was removed.", ITEM),
    ).toBe(true);
  });

  test("a cue without shared terms, or shared terms without a cue, releases nothing", () => {
    expect(saysNoLongerHolds("The old scanner is gone.", ITEM)).toBe(false);
    expect(saysNoLongerHolds("Pallets keep their bay from now on.", ITEM)).toBe(
      false,
    );
    expect(saysNoLongerHolds("", ITEM)).toBe(false);
  });

  test("terms are stems of non-stopwords of three letters or more", () => {
    expect([
      ...meaningfulTerms("The keys were deleted, and it is an end."),
    ]).toEqual(["key", "delet", "end"]);
  });
});

describe("exceptionClauses", () => {
  const BINS =
    "Existing warehouse bins are left untouched. Every new bin gets a label.";

  test("each cue finds the sentence that leaves something out", () => {
    for (const sentence of [
      "Existing warehouse bins are left untouched.",
      "Old bins are left alone.",
      "Every bin gets a label, except the ones on the dock.",
      "Every bin gets a label apart from the dock bins.",
      "Every bin gets a label other than dock bins.",
      "Labelling excluding dock bins.",
      "The label rule does not apply to dock bins.",
      "The job does not touch old bins.",
      "Leave the old bins as they are.",
      "The job keeps old labels as it is.",
    ])
      expect(exceptionClauses(sentence)).toEqual([sentence]);
  });

  test("a statement without a cue, or with a cue inside another word, has none", () => {
    expect(exceptionClauses("Every bin gets a label.")).toEqual([]);
    expect(exceptionClauses("An exception is logged per bin.")).toEqual([]);
    expect(exceptionClauses("")).toEqual([]);
  });

  test("only the sentence with the cue is returned, cut at a clause when long", () => {
    expect(exceptionClauses(BINS)).toEqual([
      "Existing warehouse bins are left untouched.",
    ]);
    const long = `Every bin gets a label, ${"and the night shift checks the label against the manifest, ".repeat(4)}except the dock bins.`;
    const [clause] = exceptionClauses(long);
    expect((clause as string).length).toBeLessThanOrEqual(160);
  });
});

describe("restsOnCoversException", () => {
  const CLAUSE = "Existing warehouse bins are left untouched.";
  const QUOTE =
    "Label every new bin. Don't touch the existing warehouse bins: there are only two and the night shift clears them by hand.";
  const SAID = "there are only two and the night shift clears them by hand";

  test("an entry the person said that shares two terms with the clause covers it", () => {
    expect(
      restsOnCoversException(
        CLAUSE,
        ["the existing warehouse bins: there are only two"],
        QUOTE,
      ),
    ).toBe(true);
    expect(
      restsOnCoversException(
        CLAUSE,
        ["Don't touch the existing warehouse bins"],
        QUOTE,
      ),
    ).toBe(true);
  });

  test("an entry the person did not say never covers it", () => {
    expect(
      restsOnCoversException(
        CLAUSE,
        ["A bin past its scan date is treated as if it does not exist"],
        QUOTE,
      ),
    ).toBe(false);
    expect(
      restsOnCoversException(CLAUSE, ["Existing warehouse bins exist"], QUOTE),
    ).toBe(false);
  });

  test("a said entry that shares fewer than two terms with the clause covers nothing", () => {
    expect(restsOnCoversException(CLAUSE, [SAID], QUOTE)).toBe(false);
  });

  test("no quote, no entries or a blank entry cover nothing", () => {
    expect(restsOnCoversException(CLAUSE, ["Existing bins"], undefined)).toBe(
      false,
    );
    expect(restsOnCoversException(CLAUSE, [], QUOTE)).toBe(false);
    expect(restsOnCoversException(CLAUSE, [" "], "")).toBe(false);
  });
});
