// executable_for TEST-knowledge-write-credential-values
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type StagedHarness, entry, stagedHarness } from "./staged-harness.js";

let h: StagedHarness;
beforeEach(() => {
  h = stagedHarness();
});
afterEach(() => h.restore());

// Built from parts so that no scanner reads this file as holding a key.
const KEY = ["sk_", "live_", "4eC39HqLyjWZ"].join("");
const FILE = ".kb/requirements/REQ-a.md";
const document = entry(FILE, {
  content: `---\nid: REQ-a\ntitle: Uses ${KEY}\n---\n`,
});

describe("staged knowledge that holds a secret value", () => {
  test("blocks before the sources are judged, naming the field", async () => {
    h.world.inventory = [document];
    expect(await h.run()).toBe(1);
    const output = h.output();
    const [violation] = output.violations as Array<Record<string, string>>;
    expect(violation?.rule).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    expect(violation?.message).toContain(
      `${FILE}: a secret value is written in REQ-a: title.`,
    );
    expect(output.count).toBe(1);
    expect(output.messages).toEqual([violation?.message]);
    expect(output.staged).toMatchObject({ version: 1, files: [] });
    expect(JSON.stringify(output)).not.toContain(KEY);
    expect(h.calls.assertSourceAnalysisGate).toBeUndefined();
  });

  test("no line of the result repeats a key in a file's path", async () => {
    h.world.inventory = [
      entry(`.kb/facts/FACT-${KEY}.md`, { content: "Nothing secret.\n" }),
    ];
    for (const format of ["json", "text"] as const) {
      expect(await h.run({ format })).toBe(1);
      const printed = h.logs.join("\n");
      expect(printed).toContain("FACT-<redacted>.md");
      expect(printed).not.toContain(KEY);
    }
  });

  test("a dry run reports it without failing", async () => {
    h.world.inventory = [document];
    expect(await h.run({ dryRun: true })).toBe(0);
    expect(h.output().count).toBe(1);
  });

  test("clean staged knowledge goes on to the other checks", async () => {
    h.world.inventory = [
      entry(FILE, { content: "---\nid: REQ-a\ntitle: Rotate keys\n---\n" }),
    ];
    await h.run();
    expect(h.calls.assertSourceAnalysisGate).toHaveLength(1);
  });
});
