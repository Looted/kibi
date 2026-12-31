import { describe, expect, test } from "bun:test";
import {
  MAX_TITLE,
  countSentences,
  deriveTitle,
  isCutTitle,
  isKeyShapedFactTitle,
} from "../../src/utils/derive-title.js";

const title = (statement: string) => deriveTitle(statement).title;
const long =
  " and it keeps every other record of the workspace for later review";

describe("deriveTitle", () => {
  test("takes the first sentence whole when it fits, without its stop", () => {
    expect(
      deriveTitle("  Keys  must rotate\nyearly. Old ones expire."),
    ).toEqual({
      title: "Keys must rotate yearly",
      shortened: false,
    });
    expect(title("Does it page? Yes.")).toBe("Does it page");
    expect(title("No stop at all,;: ")).toBe("No stop at all");
    expect(title("")).toBe("");
  });

  test("a dot inside a word, abbreviation, bracket, backtick or quote ends no sentence", () => {
    expect(title("v1.2 is the floor")).toBe("v1.2 is the floor");
    expect(title("A limit, e.g. ten, must hold. Next.")).toBe(
      "A limit, e.g. ten, must hold",
    );
    expect(title('Kibi (see a. b) must run `a. b` and "c. d". Next.')).toBe(
      'Kibi (see a. b) must run `a. b` and "c. d"',
    );
  });

  test("a long sentence ends at punctuation, never with an ellipsis", () => {
    const got = deriveTitle(
      `The export job must write one file for each tenant of the workspace, which the nightly run then uploads${long}.`,
    );
    expect(got).toEqual({
      title:
        "The export job must write one file for each tenant of the workspace",
      shortened: true,
    });
  });

  test("a list comma is not a place to end", () => {
    const got = title(
      "The report must name the file, the symbol, and the requirement of every blocked edit that the commit gate refuses because no receipt exists.",
    );
    expect(got).toBe(
      "The report must name the file, the symbol, and the requirement of every blocked edit",
    );
  });

  test("ends before a clause word, then before a modifying phrase", () => {
    expect(
      title(
        "The scheduler must retry a failed delivery three times in total unless the receiver has refused the message permanently with a code.",
      ),
    ).toBe("The scheduler must retry a failed delivery three times in total");
    expect(
      title(
        "The scheduler must retry every failed outbound webhook delivery attempt for the whole configured retention period of thirty days.",
      ),
    ).toBe(
      "The scheduler must retry every failed outbound webhook delivery attempt",
    );
  });

  test("takes a shorter cut at punctuation or a clause when no longer one exists", () => {
    expect(title(`The export job must stop early, ${"z".repeat(120)}.`)).toBe(
      "The export job must stop early",
    );
    expect(title(`The export job must stop early if ${"z".repeat(120)}.`)).toBe(
      "The export job must stop early",
    );
  });

  test("prefers a cut that keeps what is required over the subject alone", () => {
    const got = title(
      "The documentation page that new maintainers read first, must list every supported runtime in one table with its oldest supported version.",
    );
    expect(got).toContain("must list");
  });

  test("cuts at a word when there is no boundary, never inside one", () => {
    const statement = `${"word ".repeat(30)}end`;
    expect(title(statement)).toBe("word ".repeat(20).trimEnd());
    expect(title("x".repeat(150))).toBe("x".repeat(150));
    expect(title(`${"x".repeat(150)} y`)).toBe("x".repeat(150));
  });

  test("never ends on a word that leaves the phrase hanging", () => {
    const stem = "s".repeat(84);
    expect(title(`${stem} must go into the archive`)).toBe(`${stem} must go`);
    // "one" hangs after a preposition only.
    expect(title(`${"s".repeat(88)} kept in one archive`)).toBe(
      `${"s".repeat(88)} kept`,
    );
    expect(title(`${"s".repeat(86)} is a new one and more words`)).toBe(
      `${"s".repeat(86)} is a new one`,
    );
  });

  test("never ends inside a bracket or a quote", () => {
    const got = title(
      `The loader must read the manifest of the workspace (the file, its branch, and ${"q ".repeat(40)}) once.`,
    );
    expect(got).toBe("The loader must read the manifest of the workspace");
    expect(got.length).toBeLessThanOrEqual(MAX_TITLE);
  });
});

describe("title shapes", () => {
  test("sentences are counted, a trailing part included", () => {
    expect(countSentences("")).toBe(0);
    expect(countSentences("One. Two! Three?")).toBe(3);
    expect(countSentences("One. And a tail")).toBe(2);
    expect(countSentences("Use v1.2, e.g. here (a. b).")).toBe(1);
  });

  test("a cut title ends in an ellipsis", () => {
    expect(isCutTitle("Keys must…")).toBe(true);
    expect(isCutTitle("Keys must... ")).toBe(true);
    expect(isCutTitle("Keys must rotate")).toBe(false);
  });

  test("a key-shaped fact title names a value or a numbered clause", () => {
    for (const shaped of [
      "Max Retry = 3",
      "Flag != false",
      "Count >= 2",
      "Count <= 2",
      "Mode == on",
      "Manifest rule clause 4",
    ])
      expect(isKeyShapedFactTitle(shaped)).toBe(true);
    expect(isKeyShapedFactTitle("A login is retried three times")).toBe(false);
    expect(isKeyShapedFactTitle("The clause 4 limit holds")).toBe(false);
  });
});
