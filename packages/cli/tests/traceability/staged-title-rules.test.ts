import { describe, expect, test } from "bun:test";
import { isKibiRetitle } from "../../src/firm-decision-edit.js";
import { stagedTitleViolations } from "../../src/traceability/staged-title-rules.js";

const STATEMENT = "Keys must rotate yearly.";
const CUT = "Keys must…";
const DERIVED = "Keys must rotate yearly";

function doc(
  title: string,
  extra: {
    type?: string;
    firmness?: string;
    statement?: string;
    ref?: string;
  } = {},
): string {
  return [
    "---",
    "id: REQ-a",
    `type: ${extra.type ?? "req"}`,
    `title: "${title}"`,
    "status: open",
    `firmness: ${extra.firmness ?? "firm"}`,
    "origin:",
    "  kind: human",
    `  ref: ${extra.ref ?? "rotate the keys"}`,
    `semantic_text: ${extra.statement ?? STATEMENT}`,
    "---",
    extra.statement ?? STATEMENT,
    "",
  ].join("\n");
}

const judge = (before: string | null, after: string | undefined) =>
  stagedTitleViolations({
    stagedFiles: [
      {
        path: ".kb/requirements/REQ-a.md",
        ...(after === undefined ? {} : { content: after }),
      },
    ],
    readBase: () => before,
  }).map((violation) => violation.rule);

describe("staged titles of firm decisions", () => {
  test("refuses a hand-written change of a firm title", () => {
    expect(judge(doc("Keys rotate"), doc("Keys may rotate"))).toEqual([
      "decision-firm-edited",
    ]);
    expect(judge(doc(CUT), doc("Keys rotate"))).toEqual([
      "decision-firm-edited",
    ]);
    // The derived title of a title that was not cut is still a hand edit.
    expect(judge(doc("Keys rotate"), doc(DERIVED))).toEqual([
      "decision-firm-edited",
    ]);
    expect(
      judge(doc("Keys rotate", { type: "adr" }), doc("Other", { type: "adr" })),
    ).toEqual(["decision-firm-edited"]);
  });

  test("takes Kibi's retitle, a change citing new words and everything else", () => {
    expect(judge(doc(CUT), doc(DERIVED))).toEqual([]);
    expect(
      judge(doc("Keys rotate"), doc("Keys expire", { ref: "expire them" })),
    ).toEqual([]);
    expect(
      judge(
        doc("Keys rotate", { firmness: "default" }),
        doc("Other", { firmness: "default" }),
      ),
    ).toEqual([]);
    expect(judge(doc("Keys rotate"), doc("Keys rotate"))).toEqual([]);
    expect(judge(null, doc("Keys rotate"))).toEqual([]);
    expect(judge("not a document", doc("Keys rotate"))).toEqual([]);
    expect(judge(doc("A", { type: "fact" }), doc("B"))).toEqual([]);
    expect(judge(doc("Keys rotate"), undefined)).toEqual([]);
    expect(judge(doc("Keys rotate"), "not a document")).toEqual([]);
  });
});

describe("isKibiRetitle", () => {
  const version = (title: string, statement = STATEMENT, type = "req") => ({
    type,
    data: { title, semantic_text: statement, firmness: "firm" },
    body: statement,
  });

  test("is only the derived title of an unchanged statement replacing a cut one", () => {
    expect(isKibiRetitle(version(CUT), version(DERIVED))).toBe(true);
    expect(isKibiRetitle(version(CUT), version("Keys rotate"))).toBe(false);
    expect(isKibiRetitle(version("Keys"), version(DERIVED))).toBe(false);
    expect(
      isKibiRetitle(version(CUT), version(DERIVED, "Keys must never rotate.")),
    ).toBe(false);
    expect(
      isKibiRetitle(version(CUT, STATEMENT, "adr"), version(DERIVED)),
    ).toBe(false);
  });
});

describe("several staged titles", () => {
  test("are listed by entity id", () => {
    const changed = (id: string, title: string) =>
      doc(title).replace("id: REQ-a", `id: ${id}`);
    const found = stagedTitleViolations({
      stagedFiles: ["REQ-b", "REQ-a"].map((id) => ({
        path: `.kb/requirements/${id}.md`,
        content: changed(id, "Other"),
      })),
      readBase: (file) =>
        changed(file.split("/").at(-1)?.replace(".md", "") ?? "", "Title"),
    });
    expect(found.map((violation) => violation.entityId)).toEqual([
      "REQ-a",
      "REQ-b",
    ]);
  });
});
