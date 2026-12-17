import { describe, expect, test } from "bun:test";
import {
  EARLIER_REASON_CHARS,
  MAX_EARLIER_REASONS,
  REASON_NOT_RECORDED,
  RECORD_REASON_ASK,
  earlierReasonsText,
  missingReasonAsk,
  reasonCarried,
  recordReasonStep,
  recordedReasonText,
  withEarlierReason,
} from "../src/reason-text.js";

describe("recordedReasonText", () => {
  test("a blank reason and the import placeholder record none", () => {
    expect(recordedReasonText(undefined)).toBeUndefined();
    expect(recordedReasonText("  \n ")).toBeUndefined();
    expect(recordedReasonText("Reason not stated")).toBeUndefined();
    expect(recordedReasonText("  reason   not stated. ")).toBeUndefined();
  });

  test("a recorded reason comes back with its spacing collapsed", () => {
    expect(recordedReasonText("  Junk\n  in the archive. ")).toBe(
      "Junk in the archive.",
    );
  });
});

describe("reasonCarried", () => {
  const earlier = "Owners forget to add themselves. Staff cannot do it.";

  test("a reason holding every sentence carries it, whatever the case or punctuation", () => {
    expect(
      reasonCarried(
        "A forged mail got in. owners forget to add themselves; Staff cannot do it",
        earlier,
      ),
    ).toBe(true);
  });

  test("a reason missing one sentence, or none, does not carry it", () => {
    expect(
      reasonCarried(
        "A forged mail got in. Owners forget to add themselves.",
        earlier,
      ),
    ).toBe(false);
    expect(reasonCarried(undefined, earlier)).toBe(false);
    expect(reasonCarried("", earlier)).toBe(false);
  });

  test("words only count whole: a longer word does not carry a shorter one", () => {
    expect(
      reasonCarried("Owners forget to add themselves daily", "add them"),
    ).toBe(false);
  });

  test("a reason cut for display carries when each piece occurs", () => {
    const cut = "Opening sentence here. … Closing sentence here.";
    expect(
      reasonCarried(
        "Opening sentence here. A middle one. Closing sentence here.",
        cut,
      ),
    ).toBe(true);
    expect(reasonCarried("Opening sentence here.", cut)).toBe(false);
  });

  test("an earlier reason with nothing to compare is carried", () => {
    expect(reasonCarried("anything", "…")).toBe(true);
    expect(reasonCarried("anything", "...")).toBe(true);
  });
});

describe("withEarlierReason", () => {
  test("appends the earlier reason after the reason sent", () => {
    expect(withEarlierReason("A forged mail got in.", "Owners forget.")).toBe(
      "A forged mail got in. Owners forget.",
    );
  });

  test("a reason that already carries it is left as it is", () => {
    expect(
      withEarlierReason(
        "Owners forget. A forged mail got in.",
        "Owners forget.",
      ),
    ).toBe("Owners forget. A forged mail got in.");
  });

  test("no reason, or only the placeholder, becomes the earlier reason", () => {
    expect(withEarlierReason(undefined, " Owners forget. ")).toBe(
      "Owners forget.",
    );
    expect(withEarlierReason("Reason not stated", "Owners forget.")).toBe(
      "Owners forget.",
    );
    expect(withEarlierReason("  ", "Owners forget.")).toBe("Owners forget.");
  });
});

describe("earlierReasonsText", () => {
  test("lists each earlier requirement with its reason, or that none is recorded", () => {
    expect(
      earlierReasonsText([
        { id: "REQ-a", reason: "Owners forget to add themselves." },
        { id: "REQ-b" },
        { id: "REQ-c", reason: "Reason not stated" },
      ]),
    ).toBe(
      'earlier reasons: REQ-a (superseded): "Owners forget to add themselves."; REQ-b (superseded): reason not recorded; REQ-c (superseded): reason not recorded',
    );
    expect(REASON_NOT_RECORDED).toBe("reason not recorded");
  });

  test("none, or no list, says nothing", () => {
    expect(earlierReasonsText([])).toBeUndefined();
    expect(earlierReasonsText(undefined)).toBeUndefined();
  });

  test("lists at most MAX_EARLIER_REASONS and counts the rest", () => {
    const rows = Array.from(
      { length: MAX_EARLIER_REASONS + 2 },
      (_, index) => ({
        id: `REQ-${index}`,
        reason: "Short reason.",
      }),
    );
    const text = earlierReasonsText(rows) as string;
    expect(text.match(/\(superseded\)/g)).toHaveLength(MAX_EARLIER_REASONS);
    expect(text.endsWith(" +2 more")).toBe(true);
  });

  test("a long reason is cut at a clause boundary", () => {
    const reason = `${"Owners forget to add themselves to the list, ".repeat(10)}so staff do it.`;
    const text = earlierReasonsText([{ id: "REQ-a", reason }]) as string;
    expect(text).toContain(
      '…" (reason cut; kb_query {"id":"REQ-a"} shows it whole)',
    );
    expect(text.length).toBeLessThan(
      "earlier reasons: REQ-a (superseded): ".length +
        EARLIER_REASON_CHARS +
        80,
    );
    // A reason cut before it reached this text says so with its own note.
    expect(
      earlierReasonsText([
        { id: "REQ-a", reason: "Short.", cut: "cut: 2 more" },
      ]),
    ).toBe('earlier reasons: REQ-a (superseded): "Short." (cut: 2 more)');
    // A whole reason carries no note.
    expect(earlierReasonsText([{ id: "REQ-a", reason: "Short." }])).toBe(
      'earlier reasons: REQ-a (superseded): "Short."',
    );
  });

  test("a budget shortens each reason first, then lists fewer requirements", () => {
    const rows = [
      { id: "REQ-a", reason: `${"Alpha beta gamma, ".repeat(12)}done.` },
      { id: "REQ-b", reason: `${"Delta epsilon zeta, ".repeat(12)}done.` },
    ];
    const roomy = earlierReasonsText(rows, { maxChars: 420 }) as string;
    expect(roomy).toContain("REQ-a");
    expect(roomy).toContain("REQ-b");
    expect(roomy.length).toBeLessThanOrEqual(420);
    const tight = earlierReasonsText(rows, { maxChars: 200 }) as string;
    expect(tight).toContain("REQ-a");
    expect(tight).not.toContain("REQ-b");
    expect(tight.endsWith(" +1 more")).toBe(true);
    expect(tight.length).toBeLessThanOrEqual(200);
    expect(earlierReasonsText(rows, { maxChars: 20 })).toBeUndefined();
  });
});

describe("missingReasonAsk", () => {
  test("names the requirements and asks for the person's reason, never one of the agent's", () => {
    expect(missingReasonAsk(["REQ-a", "REQ-b"])).toBe(
      `No reason is recorded for REQ-a, REQ-b. ${RECORD_REASON_ASK}`,
    );
    expect(RECORD_REASON_ASK).toContain("If the person has given one");
  });

  test("none, none to ask", () => {
    expect(missingReasonAsk([])).toBeUndefined();
  });
});

describe("recordReasonStep", () => {
  test("names the requirements and asks for the person's reason, or for the word that they gave none", () => {
    expect(recordReasonStep(["REQ-a", "REQ-b"])).toBe(
      "No reason is recorded for REQ-a, REQ-b. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.",
    );
  });

  test("none, no step", () => {
    expect(recordReasonStep([])).toBeUndefined();
  });
});
