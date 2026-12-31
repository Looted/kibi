import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * The pre-commit hook runs `kibi check --staged`. An edit that moves a
 * requirement's body away from its recorded `semantic_text` must fail there,
 * while one that corrects the body to that text must pass. The fixture is a
 * parcel locker.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const ID = "REQ-locker-hold-time";
const PATH = `.kb/requirements/${ID}.md`;
const RECORDED =
  "A parcel locker must hold a small or large parcel for 3 days.";
const OUTDATED = "A parcel locker must hold a small parcel for 3 days.";

function requirement(statement: string): string {
  return doc(
    `
id: ${ID}
title: Locker hold time
type: req
status: open
semantic_text: ${RECORDED}
`,
    `${statement}\n\n## Why\n\nCouriers empty the lockers twice a week.`,
  );
}

function stagedCheck(ws: ConsumerWorkspace) {
  ws.stage();
  const run = ws.kibi(["check", "--staged", "--format", "json"]);
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as {
    violations: Array<{ rule: string; entityId: string }>;
  };
  return {
    status: run.status,
    violations: structured.violations.map(({ rule, entityId }) => ({
      rule,
      entityId,
    })),
  };
}

describe("kibi check --staged requirement statement", () => {
  test("accepts a body corrected to the recorded text and refuses one that leaves it", () => {
    const ws = createConsumerWorkspace("kibi-staged-statement-drift-");
    workspace = ws;
    ws.write(PATH, requirement(OUTDATED));
    ws.stage();
    ws.git("commit", "-q", "-m", "locker hold time");

    ws.write(PATH, requirement(RECORDED));
    expect(stagedCheck(ws)).toEqual({ status: 0, violations: [] });
    ws.git("commit", "-q", "-m", "correct the body");

    ws.write(PATH, requirement(OUTDATED));
    expect(stagedCheck(ws)).toEqual({
      status: 1,
      violations: [{ rule: "requirement-statement-drift", entityId: ID }],
    });
  }, 600_000);
});
