import { describe, expect, test } from "bun:test";
import type { EntitySummary } from "@getkibi/agent-core/knowledge-index";
import { pairReviewDoubtWarnings } from "../../../src/operations/mutation/subject-warnings.js";

const summaries: Record<string, EntitySummary> = {
  "REQ-stale": {
    id: "REQ-stale",
    firmness: "firm",
    codeChanged: {
      anchor: "#892",
      changes: [
        {
          commit: "c16661e9",
          subject:
            "fix(intake-emails): no longer use default webhook secret (#1502)",
          date: "2026-09-12T20:27:03Z",
          notes: [".changeset/thirty-chicken-dance.md"],
          lines: ["default: undefined,"],
        },
      ],
    },
  },
  "REQ-recorded": {
    id: "REQ-recorded",
    firmness: "firm",
    contradicted: {
      symbol: "config",
      sourceFile: "src/config.ts",
      note: "no default",
    },
  },
  "REQ-fine": { id: "REQ-fine", firmness: "firm" },
};

describe("pair reviews against a requirement in doubt", () => {
  test("tell the writer to show the person the doubt before the verdict is approved", () => {
    const warnings = pairReviewDoubtWarnings(
      "REQ-new",
      ["REQ-stale", "REQ-recorded", "REQ-fine"],
      "/ws",
      (id) => summaries[id] as EntitySummary,
    );
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toStartWith(
      "pair-review-partner-in-doubt: REQ-new has a pair review with REQ-stale, which is in doubt: its code changed after the change it records (#892): c16661e9",
    );
    expect(warnings[0]).toContain(
      "show them the doubt and that change and ask whether REQ-stale still holds",
    );
    expect(warnings[1]).toContain(
      "REQ-recorded, which is in doubt: the code was recorded as contradicting it (config in src/config.ts)",
    );
  });

  test("say nothing about partners that are not in doubt", () => {
    expect(
      pairReviewDoubtWarnings(
        "REQ-new",
        ["REQ-fine"],
        "/ws",
        (id) => summaries[id] as EntitySummary,
      ),
    ).toEqual([]);
  });
});
