import { describe, expect, test } from "bun:test";
import {
  MAX_TITLE,
  countSentences,
  deriveTitle,
  isCutTitle,
  isKeyShapedFactTitle,
} from "../../src/utils/derive-title.js";

const title = (statement: string) => deriveTitle(statement).title;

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

  const workspace = "for each tenant of the whole workspace";

  test("a long sentence ends before a break that leaves a whole rule", () => {
    for (const rest of [
      "; the nightly run then uploads it to the shared archive of the company.",
      " — the nightly run then uploads it to the shared archive of the company.",
      " – the nightly run then uploads it to the shared archive of the company.",
      ", which the nightly run then uploads to the shared archive of the company.",
      ", so the nightly run can upload it to the shared archive of the company.",
      ", because the nightly run uploads it to the shared archive of the company.",
    ])
      expect(
        deriveTitle(`The export job must write one file ${workspace}${rest}`),
      ).toEqual({
        title: `The export job must write one file ${workspace}`,
        shortened: true,
      });
  });

  test("the longest such part that fits is taken", () => {
    expect(
      title(
        `Logs must be kept; exports must be signed, which auditors check; ${"z".repeat(90)}.`,
      ),
    ).toBe("Logs must be kept; exports must be signed, which auditors check");
  });

  test("keeps the whole sentence rather than leave off what narrows it", () => {
    const tail =
      " the receiver has refused the message permanently with a code.";
    for (const narrows of [
      "; except when",
      "; only while",
      " — unless",
      " — but not if",
      " unless",
      " when",
      " if",
      " that",
      ",",
      ":",
    ]) {
      const statement = `The scheduler must retry a failed delivery three times in total${narrows}${tail}`;
      expect(deriveTitle(statement)).toEqual({
        title: statement.slice(0, -1),
        shortened: false,
      });
    }
  });

  test("keeps the whole sentence when no part before a break says what is required", () => {
    for (const statement of [
      "The documentation page that new maintainers read first; it must list every supported runtime with its oldest supported version.",
      `Keys must rotate; ${"the schedule is fixed ".repeat(6)}.`,
      `The loader must read the manifest of the workspace (the file; its branch ${"q ".repeat(40)}) once.`,
      `${"word ".repeat(30)}end.`,
    ])
      expect(deriveTitle(statement).shortened).toBe(false);
    expect(title("x".repeat(150))).toBe("x".repeat(150));
  });

  test("never carries an ellipsis", () => {
    expect(title("Keys must rotate…")).toBe("Keys must rotate");
    expect(title("Keys must rotate…. Next.")).toBe("Keys must rotate");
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
