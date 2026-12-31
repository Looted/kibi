import { describe, expect, test } from "bun:test";
import { manifestLayoutViolations } from "../../src/traceability/staged-manifest-layout.js";
import { SYMBOLS_MANIFEST_COMMENT_BLOCK } from "../../src/utils/symbols-manifest-canonical.js";

describe("the staged manifest layout finding", () => {
  test("names the manifest and the command that rewrites it", () => {
    expect(
      manifestLayoutViolations(Buffer.from("symbols:\n  - id: SYM-a\n")),
    ).toStrictEqual([
      {
        rule: "symbols-manifest-layout",
        entityId: ".kb/symbols.yaml",
        description:
          ".kb/symbols.yaml is not in the canonical layout CI requires. Run kibi sync --refresh-symbol-coordinates, review the diff, and stage it.",
      },
    ]);
  });

  test("says nothing about a canonical manifest", () => {
    expect(
      manifestLayoutViolations(
        Buffer.from(
          `${SYMBOLS_MANIFEST_COMMENT_BLOCK}symbols:\n  - id: SYM-a\n`,
        ),
      ),
    ).toStrictEqual([]);
  });
});
