import { describe, expect, test } from "bun:test";
import {
  collectChangelogDeclarations,
  collectDeclarations,
  isNewerVersion,
  parseMarkers,
  unreleasedChangelog,
} from "../differential/markers";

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

describe("changelog markers", () => {
  const log = [
    "# kibi-cli",
    "",
    "## 2.50.0",
    "- <!-- differential: newest -->",
    "## 2.49.1",
    "- <!-- differential: patch -->",
    "## 2.49.0 (note)",
    "- <!-- differential: minor -->",
    "## 2.48.0",
    "- <!-- differential: shipped -->",
    "## 1.99.9",
    "- <!-- differential: ancient -->",
  ].join("\n");

  test("keeps only the sections newer than the published version", () => {
    const text = unreleasedChangelog(log, "2.48.0");
    expect(text).toContain("newest");
    expect(text).toContain("patch");
    expect(text).toContain("minor");
    expect(text).not.toContain("shipped");
    expect(text).not.toContain("ancient");
    expect(unreleasedChangelog(log, "2.49.1")).not.toContain("minor");
    expect(unreleasedChangelog(log, "2.49.1")).toContain("newest");
    expect(unreleasedChangelog(log, "1.99.9")).not.toContain("ancient");
    expect(unreleasedChangelog(log, "3.0.0")).toBe("");
    expect(unreleasedChangelog(log, undefined)).toContain("ancient");
  });

  test("reads every package against its own published version", () => {
    const result = collectChangelogDeclarations(
      [
        { name: "@getkibi/cli", file: "packages/cli/CHANGELOG.md", text: log },
        { name: "@getkibi/new", file: "packages/new/CHANGELOG.md", text: log },
      ],
      { "@getkibi/cli": "2.49.1" },
    );
    expect(
      result.declared.filter((entry) => entry.file.includes("cli")),
    ).toEqual([{ file: "packages/cli/CHANGELOG.md", id: "newest" }]);
    expect(
      result.declared.filter((entry) => entry.file.includes("new")),
    ).toHaveLength(0);
  });

  test("a package the baseline lists no version for declares nothing", () => {
    const result = collectChangelogDeclarations(
      [
        {
          name: "kibi-claude",
          file: "packages/claude/CHANGELOG.md",
          text: log,
        },
      ],
      { "@getkibi/cli": "2.48.0" },
    );
    expect(result.declared).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  test("orders dotted versions", () => {
    expect(isNewerVersion("2.49.0", "2.48.9")).toBe(true);
    expect(isNewerVersion("2.48.0", "2.48.0")).toBe(false);
    expect(isNewerVersion("1.99.9", "2.0.0")).toBe(false);
  });
});
