import { describe, expect, test } from "bun:test";
import { collectDeclarations, parseMarkers } from "../differential/markers";

describe("differential markers", () => {
  test("reads scenario ids from a comment in the changeset body", () => {
    const text = [
      "---",
      '"@getkibi/cli": minor',
      "---",
      "<!-- release: fix -->",
      "<!-- differential: gates-one, write-two -->",
      "**Title.** Text.",
    ].join("\n");
    expect(parseMarkers("a.md", text)).toEqual({
      declared: [
        { file: "a.md", id: "gates-one" },
        { file: "a.md", id: "write-two" },
      ],
      problems: [],
    });
  });

  test("accepts several markers and ignores text without one", () => {
    const text = "<!--differential:one-->\n<!-- differential: two -->";
    expect(
      parseMarkers("a.md", text).declared.map((entry) => entry.id),
    ).toEqual(["one", "two"]);
    expect(parseMarkers("a.md", "<!-- release: fix -->")).toEqual({
      declared: [],
      problems: [],
    });
  });

  test("reports an empty marker and ids that are not scenario ids", () => {
    const empty = parseMarkers("a.md", "<!-- differential: -->");
    expect(empty.problems).toEqual([
      { file: "a.md", message: "a differential marker names no scenario" },
    ]);
    const bad = parseMarkers("b.md", "<!-- differential: Good_Id, ok-id -->");
    expect(bad.declared).toEqual([{ file: "b.md", id: "ok-id" }]);
    expect(bad.problems[0]?.message).toContain(
      '"Good_Id" is not a scenario id',
    );
  });

  test("collects declarations and problems across files", () => {
    const result = collectDeclarations([
      { file: "a.md", text: "<!-- differential: one -->" },
      { file: "b.md", text: "<!-- differential: -->" },
    ]);
    expect(result.declared).toEqual([{ file: "a.md", id: "one" }]);
    expect(result.problems).toHaveLength(1);
  });
});
