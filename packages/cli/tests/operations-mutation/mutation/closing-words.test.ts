import { describe, expect, test } from "bun:test";
import { closingWordNote } from "../../../src/operations/mutation/closing-words.js";

/**
 * A statement that says "only" over words that do not is the agent closing a
 * list the person left open. The note names the word and the person's words;
 * it never fires without a person's quote, with a quote that closes the list,
 * or on a write that leaves the statement as it was.
 */

const QUOTE =
  "Take content out of the webhook payload. Names, ids and dates are fine to send.";

function written(
  statement: string,
  origin: Record<string, unknown> = { kind: "human", ref: QUOTE },
): Record<string, unknown> {
  return { title: "A title", semantic_text: statement, origin };
}

describe("closingWordNote", () => {
  test("names the closing word and the person's words", () => {
    expect(
      closingWordNote(
        "REQ-hook",
        undefined,
        written("The payload must carry only ids, names and dates."),
      ),
    ).toBe(
      `REQ-hook's statement says "only", and the person's words do not: "${QUOTE}". Unless they closed the list, write the statement in their scope (what they allowed is allowed; it does not exclude the rest), so a later change their reason allows is not read as an exception.`,
    );
  });

  test.each([
    ["solely", "It must be sent solely to admins."],
    ["exclusively", "It is exclusively for admins."],
    ["nothing but", "It carries nothing   but ids."],
    ["nothing else", "It carries ids and nothing else."],
    ["no other", "It has no other fields."],
    ["only", "ONLY ids go out."],
  ])("matches %s, whole word and any case", (word, statement) => {
    expect(closingWordNote("REQ-a", undefined, written(statement))).toContain(
      `statement says "${word}"`,
    );
  });

  test("does not match a closing word inside another word", () => {
    for (const statement of [
      "It must be lonely friendly.",
      "Onlyness is fine.",
      "A solelyless thing: exclusivelyish.",
      "Nothing butter, nothing elsewhere, no otherwise.",
    ])
      expect(
        closingWordNote("REQ-a", undefined, written(statement)),
      ).toBeUndefined();
  });

  test("quotes at most the first 160 characters of the person's words", () => {
    const long = `${"a".repeat(150)} ${"b".repeat(100)}`;
    const note = closingWordNote(
      "REQ-a",
      undefined,
      written("It is only this.", { kind: "human", ref: long }),
    ) as string;
    expect(note).toContain(`"${long.slice(0, 160)}".`);
    expect(note).not.toContain(long.slice(0, 161));
  });

  test("stays quiet when the person's words close the list too", () => {
    expect(
      closingWordNote(
        "REQ-a",
        undefined,
        written("Only ids go out.", {
          kind: "human",
          ref: "Send nothing but ids.",
        }),
      ),
    ).toBeUndefined();
  });

  test("needs a person's words as the origin", () => {
    const statement = "Only ids go out.";
    for (const origin of [
      { kind: "agent", ref: QUOTE },
      { kind: "human" },
      { kind: "human", ref: "   " },
      { kind: "human", ref: 7 },
      "human",
      null,
    ])
      expect(
        closingWordNote("REQ-a", undefined, {
          semantic_text: statement,
          origin,
        }),
      ).toBeUndefined();
    expect(
      closingWordNote("REQ-a", undefined, { semantic_text: statement }),
    ).toBeUndefined();
  });

  test("stays quiet when the statement has no closing word", () => {
    expect(
      closingWordNote(
        "REQ-a",
        undefined,
        written("The payload must not carry content."),
      ),
    ).toBeUndefined();
  });

  test("an update fires only when the statement changed", () => {
    const same = written("The payload must carry only ids.");
    expect(closingWordNote("REQ-a", same, same)).toBeUndefined();
    expect(
      closingWordNote("REQ-a", written("The payload must carry ids."), same),
    ).toContain('says "only"');
  });

  test("reads the title when there is no semantic_text", () => {
    const entity = {
      title: "Only ids go out",
      origin: { kind: "human", ref: QUOTE },
    };
    expect(closingWordNote("REQ-a", undefined, entity)).toContain('"only"');
    expect(
      closingWordNote("REQ-a", undefined, { origin: entity.origin }),
    ).toBeUndefined();
  });
});
