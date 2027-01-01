/** How the two views list what waits for the person. */
import { describe, expect, test } from "bun:test";
import { renderSignoffHtml } from "../../src/signoff/html.js";
import {
  renderQuestionsMarkdownBody,
  renderSummaryMarkdownBody,
} from "../../src/signoff/markdown.js";
import {
  type SignoffQuestions,
  type SignoffSummary,
  unapprovedLabel,
} from "../../src/signoff/model.js";

const LEVEL = { level: "test", setting: "the default" } as const;

const summary = (extra: Partial<SignoffSummary> = {}): SignoffSummary => ({
  version: "kibi.signoff.v1",
  kind: "summary",
  scope: "working",
  generatedAt: "2024-01-01T00:00:00Z",
  level: LEVEL,
  decisions: [],
  requirements: [],
  notes: [],
  ...extra,
});

const assumption = {
  requirement: "REQ-<a>",
  question: "Keep <it>?",
  recommendation: "Yes & go.",
  confirm: "say <so>.",
  reverse: "git revert abc.",
};
const full = {
  ...assumption,
  requirement: "REQ-b",
  took: "kept the code",
  code: "f in <a>.ts",
  behaviourCommit: "abc1234",
};
const unapproved = {
  requirement: "REQ-u",
  title: "A <rule>",
  symbols: ["a", "b"],
};

describe("an unapproved requirement's line", () => {
  test("names up to four symbols and counts the rest", () => {
    const line = (symbols: string[]) =>
      unapprovedLabel({ requirement: "REQ-u", title: "T", symbols });
    expect(line(["a", "b", "c", "d"])).toBe(
      "REQ-u (T), implemented by a, b, c, d",
    );
    expect(line(["a", "b", "c", "d", "e", "f"])).toBe(
      "REQ-u (T), implemented by a, b, c, d (+2 more)",
    );
  });
});

describe("the Markdown view", () => {
  test("lists assumptions and unapproved requirements line by line", () => {
    const body = renderSummaryMarkdownBody(
      summary({
        assumptions: [
          assumption,
          full,
          { ...full, requirement: "REQ-c", behaviourCommit: "" },
        ],
        unapproved: [unapproved],
      }),
    );
    expect(body).toContain(
      [
        "### Assumptions waiting for you (3)",
        "",
        "- **REQ-<a>**: Keep <it>?",
        "  - Recommendation: Yes & go.",
        "  - Confirm: say <so>.",
        "  - Reverse: git revert abc.",
        "",
        "- **REQ-b**: Keep <it>?",
        "  - Recommendation: Yes & go. (the agent kept the code)",
        "  - Code: f in <a>.ts, from abc1234",
        "  - Confirm: say <so>.",
        "  - Reverse: git revert abc.",
        "",
        "- **REQ-c**: Keep <it>?",
        "  - Recommendation: Yes & go. (the agent kept the code)",
        "  - Code: f in <a>.ts",
        "  - Confirm: say <so>.",
        "  - Reverse: git revert abc.",
        "",
        "### Implemented requirements nobody approved (1)",
        "",
        "- REQ-u (A <rule>), implemented by a, b",
        "",
        "Kibi level: test (the default)",
      ].join("\n"),
    );
  });

  test("lists neither section when nothing waits", () => {
    const body = renderSummaryMarkdownBody(summary());
    expect(body).not.toContain("Assumptions waiting");
    expect(body).not.toContain("nobody approved");
    expect(body.split("\n")).toHaveLength(3);
  });

  test("names the code a conflict's requirement is older than", () => {
    const questions = (codeOrigin?: string): SignoffQuestions => ({
      version: "kibi.signoff.v1",
      kind: "questions",
      generatedAt: "2024-01-01T00:00:00Z",
      level: LEVEL,
      notes: [],
      questions: [
        {
          number: 1,
          statement: "New rule.",
          conflicts: [
            {
              id: "REQ-old",
              title: "Old rule",
              statement: "Old rule.",
              firmness: "firm",
              ...(codeOrigin ? { codeOrigin } : {}),
            },
          ],
        },
      ],
    });
    expect(renderQuestionsMarkdownBody(questions("src/a.ts: 1"))).toContain(
      "  - Its code now: src/a.ts: 1",
    );
    expect(renderQuestionsMarkdownBody(questions())).not.toContain("Its code");
    const html = (codeOrigin?: string) =>
      renderSignoffHtml(questions(codeOrigin));
    expect(html("src/<a>.ts")).toContain(
      "Old rule.<br>Its code now: src/&lt;a&gt;.ts",
    );
    expect(html()).not.toContain("Its code");
  });
});

const contradiction = {
  requirement: "REQ-<a>",
  code: "f in <a>.ts",
  note: "Sends <it>.",
  behaviourCommit: "abc1234",
  question: "Keep <it>?",
  confirm: "say <so>.",
};
const bare = {
  requirement: "REQ-b",
  code: "g in b.ts",
  note: "Other.",
  confirm: "say so.",
};

describe("open contradictions", () => {
  test("are listed in Markdown after assumptions, counted in the headline", () => {
    const body = renderSummaryMarkdownBody(
      summary({
        assumptions: [assumption],
        contradictions: [contradiction, bare],
      }),
    );
    expect(body.split("\n")[0]).toContain(
      "2 open contradictions, no requirement changes",
    );
    expect(body).toContain(
      [
        "  - Reverse: git revert abc.",
        "",
        "### Contradictions waiting for you (2)",
        "",
        "- **REQ-<a>**: Keep <it>?",
        "  - Contradicted: Sends <it>.",
        "  - Code: f in <a>.ts, from abc1234",
        "  - Confirm: say <so>.",
        "",
        "- **REQ-b**: which holds, the requirement or the code?",
        "  - Contradicted: Other.",
        "  - Code: g in b.ts",
        "  - Confirm: say so.",
        "",
        "Kibi level: test (the default)",
      ].join("\n"),
    );
    const one = renderSummaryMarkdownBody(summary({ contradictions: [bare] }));
    expect(one.split("\n")[0]).toBe(
      "## Requirements signoff: 1 open contradiction, no requirement changes",
    );
  });

  test("are listed in HTML, escaped", () => {
    const html = renderSignoffHtml(
      summary({ contradictions: [contradiction, bare] }),
    );
    expect(html).toContain("<h2>Contradictions waiting for you (2)</h2>");
    expect(html).toContain(
      '<p class="callout"><span class="id">REQ-&lt;a&gt;</span> Keep &lt;it&gt;?<br>Contradicted: Sends &lt;it&gt;.<br>Code: f in &lt;a&gt;.ts, from abc1234<br>Confirm: say &lt;so&gt;.</p>',
    );
    expect(html).toContain(
      '<p class="callout"><span class="id">REQ-b</span> which holds, the requirement or the code?<br>Contradicted: Other.<br>Code: g in b.ts<br>Confirm: say so.</p>',
    );
    expect(renderSignoffHtml(summary())).not.toContain("Contradictions");
    expect(renderSummaryMarkdownBody(summary())).not.toContain("ontradiction");
  });
});

describe("the HTML view", () => {
  test("lists assumptions and unapproved requirements, escaped", () => {
    const html = renderSignoffHtml(
      summary({
        assumptions: [assumption, full],
        unapproved: [unapproved],
      }),
    );
    expect(html).toContain("<h2>Assumptions waiting for you (2)</h2>");
    expect(html).toContain(
      '<p class="callout"><span class="id">REQ-&lt;a&gt;</span> Keep &lt;it&gt;?<br>Recommendation: Yes &amp; go.<br>Confirm: say &lt;so&gt;.<br>Reverse: git revert abc.</p>',
    );
    expect(html).toContain(
      "Recommendation: Yes &amp; go. (the agent kept the code)<br>Code: f in &lt;a&gt;.ts, from abc1234<br>Confirm: say &lt;so&gt;.",
    );
    const bare = renderSignoffHtml(
      summary({ assumptions: [{ ...full, behaviourCommit: "" }] }),
    );
    expect(bare).toContain("<br>Code: f in &lt;a&gt;.ts<br>Confirm:");
    expect(html).toContain(
      "<h2>Implemented requirements nobody approved (1)</h2>",
    );
    expect(html).toContain(
      '<p class="callout">REQ-u (A &lt;rule&gt;), implemented by a, b</p>',
    );
  });

  test("lists neither section when nothing waits", () => {
    const html = renderSignoffHtml(summary());
    expect(html).not.toContain("Assumptions waiting");
    expect(html).not.toContain("nobody approved");
  });
});
