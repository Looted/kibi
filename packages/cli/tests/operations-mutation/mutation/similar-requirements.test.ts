import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as search from "../../../src/decision-search.js";
import {
  SIMILAR_BUDGET_MS,
  similarRequirementIds,
} from "../../../src/operations/mutation/similar-requirements.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function workspace(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-similar-"));
  roots.push(root);
  mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
  for (const [id, statement] of [
    ["REQ-rotate", "Signing keys must be rotated every year."],
    ["REQ-export", "Reports must be exported as CSV files."],
  ])
    writeFileSync(
      path.join(root, ".kb", "requirements", `${id}.md`),
      `---\nid: ${id}\ntype: req\ntitle: ${statement}\nstatus: open\n---\n${statement}\n`,
    );
  return root;
}

describe("similarRequirementIds", () => {
  test("ranks the authored requirements by the statement", async () => {
    const ids = await similarRequirementIds(
      "Signing keys must rotate yearly.",
      workspace(),
    );
    expect(ids?.[0]).toBe("REQ-rotate");
  });

  test("gives up once its time is spent", async () => {
    expect(SIMILAR_BUDGET_MS).toBe(2000);
    expect(
      await similarRequirementIds("Signing keys.", workspace(), 0),
    ).toBeNull();
  });

  test("passes on any other failure", async () => {
    const failing = spyOn(search, "searchDecisions").mockRejectedValue(
      new Error("broken"),
    );
    try {
      await expect(
        similarRequirementIds("Signing keys.", workspace()),
      ).rejects.toThrow("broken");
    } finally {
      failing.mockRestore();
    }
  });
});
