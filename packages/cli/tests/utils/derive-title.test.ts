import { describe, expect, test } from "bun:test";
import {
  MAX_TITLE,
  deriveTitle,
  isCutTitle,
  isKeyShapedFactTitle,
} from "../../src/utils/derive-title.js";
import { countSentences } from "../../src/utils/first-sentence.js";

describe("deriveTitle", () => {
  test("takes the first sentence whole, without its stop", () => {
    expect(deriveTitle("  Keys  must rotate\nyearly. Old ones expire.")).toBe(
      "Keys must rotate yearly",
    );
    expect(deriveTitle("Does it page? Yes.")).toBe("Does it page");
    expect(deriveTitle("No stop at all,;: ")).toBe("No stop at all");
    expect(deriveTitle("")).toBe("");
  });

  test("an abbreviation, a dotted name or backticks end no sentence", () => {
    for (const statement of [
      "Invoices for U.S. states must list the tax rate",
      "Uploads must not exceed max. 5 MB",
      "Form No. 5 must be kept",
      "A limit, e.g. Ten, must hold",
      "v1.2 is the floor",
      "Kibi must run `a. B` once",
    ])
      expect(deriveTitle(`${statement}. Next one.`)).toBe(statement);
  });

  test("never shortens a sentence, so no exception is lost", () => {
    for (const statement of [
      "The server must reject requests larger than ten megabytes, so that memory stays bounded, unless the caller is an admin who passes the override flag",
      "The export job must write one file for each tenant of the whole workspace; archived tenants are exempt from it",
      "The nightly run must upload every report to the shared archive of the company, which does not apply to drafts",
    ]) {
      expect(statement.length).toBeGreaterThan(MAX_TITLE);
      expect(deriveTitle(`${statement}.`)).toBe(statement);
    }
  });

  test("never carries an ellipsis", () => {
    expect(deriveTitle("Keys must rotate…")).toBe("Keys must rotate");
    expect(deriveTitle("Keys must rotate…. Next.")).toBe("Keys must rotate");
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

  test("a key-shaped fact title is one identifier and a value, or a numbered name", () => {
    for (const shaped of [
      "max_upload_mb = 5",
      "auth.password.length >= 12",
      "retry-count != 3",
      "cache/ttl < 60",
      "Mode == on",
      "Bootstrap contract clause 4",
      "kibi.sync.extractors clause 12",
    ])
      expect(isKeyShapedFactTitle(shaped)).toBe(true);
    for (const words of [
      "The password length must be >= 12 characters",
      "A login is retried three times",
      "The clause 4 limit holds",
      "Uploads must obey clause 4",
      "Keys rotate under clause 4",
    ])
      expect(isKeyShapedFactTitle(words)).toBe(false);
  });

  test("the fact's own property key spelled as words is a key too", () => {
    const fact = { property_key: "mcp.registration_mode" };
    expect(
      isKeyShapedFactTitle("Mcp Registration Mode = consumer-local", fact),
    ).toBe(true);
    expect(isKeyShapedFactTitle("Registration is = optional", fact)).toBe(
      false,
    );
    expect(isKeyShapedFactTitle("Max Age = 7")).toBe(false);
  });

  test("no title Kibi derives from claim text is refused", () => {
    const keys = ["max_upload_mb", "auth.password.length", "Max Age", "x"];
    const ops = ["=", "==", "!=", ">=", "<=", ">", "<"];
    const values = ["5", "12 characters", "on", "clause 4"];
    const claims = keys.flatMap((key) =>
      ops.flatMap((op) =>
        values.flatMap((value) => [
          `${key} ${op} ${value}`,
          `${key} ${op} ${value}. It holds.`,
          `The ${key} must be ${op} ${value}.`,
          `${key} clause 4`,
        ]),
      ),
    );
    for (const claim of claims)
      expect(
        isKeyShapedFactTitle(deriveTitle(claim), {
          claim_text: claim,
          property_key: "max_age",
        }),
      ).toBe(false);
  });
});
