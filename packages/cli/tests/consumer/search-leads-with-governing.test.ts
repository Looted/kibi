import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * Consumer view of a kb_search result's order: through the built CLI, on a KB
 * where several requirements govern the question beside many look-alikes, the
 * serialized result opens with the answer layer and the top governing
 * requirement's reason ends well inside the first 3,000 characters, which is
 * all an agent that clips a result may read.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const CLIP = 3_000;

/** A reason of `count` sentences of about 130 characters each. */
const reasonOf = (topic: string, count: number) =>
  Array.from(
    { length: count },
    (_, n) => `Reason ${n + 1} for ${topic} ${"w".repeat(110)}.`,
  ).join(" ");

function requirement(id: string, title: string, extra: string) {
  return doc(
    `
id: ${id}
title: ${title}
type: req
status: open
priority: must
${extra}
`,
    `${title}.`,
  );
}

function writeFixture(ws: ConsumerWorkspace, reasonSentences: number) {
  for (let index = 0; index < 4; index += 1) {
    ws.write(
      `.kb/requirements/REQ-EXPORT-RETRY-${index}.md`,
      requirement(
        `REQ-EXPORT-RETRY-${index}`,
        `Export retries stop after ${index + 3} attempts`,
        `rationale: ${reasonOf(`retry rule ${index}`, reasonSentences)}\nsemantic_text: ${`Export retries stop after ${index + 3} attempts. `.repeat(2)}${"Each stop is logged. ".repeat(18)}`,
      ),
    );
  }
  // Look-alikes: same words, other rules.
  for (let index = 0; index < 14; index += 1) {
    ws.write(
      `.kb/requirements/REQ-EXPORT-NEIGHBOUR-${index}.md`,
      requirement(
        `REQ-EXPORT-NEIGHBOUR-${index}`,
        `Export report ${index} lists failures`,
        "rationale: Reporting needs the failures.",
      ),
    );
  }
}

describe("kb_search leads with what governs, through the kibi CLI", () => {
  test("the answer is the first key, and the top governing reason ends within the first 3,000 characters", () => {
    const ws = createConsumerWorkspace("kibi-search-leads-");
    workspace = ws;
    writeFixture(ws, 14);
    ws.sync();

    const run = ws.kibi(["search"], {
      input: { query: "export retries stop after attempts" },
    });
    expect(run.status).toBe(0);
    const raw = run.stdout;
    const data = (JSON.parse(raw) as Json).data as Json;
    expect(Object.keys(data)[0]).toBe("answer");
    const answer = data.answer as Json;
    expect(Object.keys(answer)[0]).toBe("governing");
    const governing = answer.governing as Array<Json & { why: Json }>;
    expect(governing.length).toBeGreaterThan(1);
    const [top] = governing;
    // id, title (left out when the statement opens with it), statement, why.
    expect(
      Object.keys(top as Json)
        .filter((key) => key !== "title")
        .slice(0, 3),
    ).toEqual(["id", "statement", "why"]);
    // The reason is cut at 1,200 characters, and its marker follows it.
    const why = (top as Json).why as Json;
    expect(String(why.text).length).toBeLessThanOrEqual(1_200);
    const marker = String(why.cut);
    expect(marker).toContain(
      `kb_query {"id":"${String((top as Json).id)}"} shows it whole`,
    );
    const markerEnd = raw.indexOf(JSON.stringify(marker)) + marker.length + 2;
    expect(markerEnd).toBeGreaterThan(0);
    expect(markerEnd).toBeLessThanOrEqual(CLIP);
    // Nothing the top requirement says comes after the ranked cards.
    expect(raw.indexOf('"results"')).toBeGreaterThan(markerEnd);
    // A reason was shortened, so the answer says so; the result's own flag
    // still says whether more ranked rows exist.
    expect(answer.truncated).toBe(true);
    expect(typeof data.truncated).toBe("boolean");
    expect(data.count as number).toBeGreaterThan(data.returned as number);
    expect(data.truncated).toBe(true);
  }, 300_000);

  test("evidence left out is counted, not flagged", () => {
    const ws = createConsumerWorkspace("kibi-search-dropped-evidence-");
    workspace = ws;
    ws.write(
      ".kb/requirements/REQ-EXPORT-RETRY-SOLO.md",
      requirement(
        "REQ-EXPORT-RETRY-SOLO",
        "Export retries stop after three attempts",
        `rationale: The provider bans clients that retry more.\nsemantic_text: Export retries stop after three attempts.\nlinks:\n${Array.from(
          { length: 6 },
          (_, n) =>
            `  - type: specified_by\n    target: SCEN-EXPORT-RETRY-${n}`,
        ).join("\n")}`,
      ),
    );
    for (let index = 0; index < 6; index += 1) {
      ws.write(
        `.kb/scenarios/SCEN-EXPORT-RETRY-${index}.md`,
        doc(
          `
id: SCEN-EXPORT-RETRY-${index}
title: Export retry case ${index}
type: scenario
status: active
`,
          `Export retry case ${index}.`,
        ),
      );
    }
    ws.sync();

    const data = (
      ws.json(["search"], { query: "export retries attempts" }) as Json
    ).data as Json;
    expect(Object.keys(data)[0]).toBe("answer");
    const answer = data.answer as Json;
    expect(answer.truncated).toBeUndefined();
    expect(answer.droppedEvidence as number).toBeGreaterThan(0);
  }, 300_000);
});
