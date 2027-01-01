import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { retitleBadTitles } from "../../../src/commands/migrate.js";
import {
  applyShortTitles,
  planShortTitles,
} from "../../../src/operations/migration/short-titles.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function workspace(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-short-titles-"));
  roots.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

const doc = (lines: string[], body = "Body.\n") =>
  ["---", ...lines, "---", body].join("\n");

const REQ = ".kb/requirements/REQ-a.md";
const FACT = ".kb/facts/FACT-a.md";

describe("planShortTitles", () => {
  test("derives a cut requirement title from semantic_text, else the body", () => {
    const root = workspace({
      [REQ]: doc([
        "id: REQ-a",
        'title: "Keys must…"',
        "semantic_text: Keys must rotate yearly.",
      ]),
      ".kb/requirements/REQ-b.md": doc(
        ["title: Logs must..."],
        "Logs must be kept a week.\n\n## Context\n\nAudits.\n",
      ),
      ".kb/requirements/REQ-c.md": doc(["id: REQ-c", "title: Fine"]),
    });
    expect(
      planShortTitles(root).targets.map(({ id, title }) => [id, title]),
    ).toEqual([
      ["REQ-a", "Keys must rotate yearly"],
      ["REQ-b", "Logs must be kept a week"],
    ]);
  });

  test("titles a key-shaped fact from its claim text and changes only that line", () => {
    const before = doc([
      "id: FACT-a",
      "title: Retry Max = 3",
      "claim_text: A login is retried three times.",
      "status: active",
    ]);
    const root = workspace({ [FACT]: before });
    const plan = applyShortTitles(root);
    expect(plan.targets).toHaveLength(1);
    expect(readFileSync(path.join(root, FACT), "utf8")).toBe(
      before.replace(
        "title: Retry Max = 3",
        "title: A login is retried three times",
      ),
    );
    expect(planShortTitles(root).targets).toEqual([]);
  });

  test("skips what it cannot write, and files without front matter", () => {
    const root = workspace({
      ".kb/facts/FACT-none.md": doc(["title: Rule clause 2"]),
      ".kb/facts/FACT-shaped.md": doc([
        "title: A = 1",
        "claim_text: retries = 3",
      ]),
      ".kb/facts/FACT-multi.md": doc([
        "title: >-",
        "  A = 1",
        "claim_text: One retry is made.",
      ]),
      ".kb/facts/FACT-broken.md": "---\n: [\n---\n",
      ".kb/facts/FACT-plain.md": "No front matter.\n",
    });
    const plan = planShortTitles(root);
    expect(plan.targets).toEqual([]);
    expect(
      plan.skipped.map(({ path: file, reason }) => [file, reason]),
    ).toEqual([
      [
        ".kb/facts/FACT-multi.md",
        "its title line cannot be rewritten in place",
      ],
      [".kb/facts/FACT-none.md", "it holds no text to take a title from"],
      [
        ".kb/facts/FACT-shaped.md",
        "its claim text also reads as a key and a value",
      ],
    ]);
  });
});

describe("retitleBadTitles", () => {
  test("reports what it retitles, previews without writing, and warns on a skip", async () => {
    const before = doc([
      "title: Keys must…",
      "semantic_text: Keys must rotate yearly.",
    ]);
    const root = workspace({
      [REQ]: before,
      ".kb/facts/FACT-none.md": doc(["title: Rule clause 2"]),
    });
    const lines: string[] = [];
    const log = spyOn(console, "log").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      expect(await retitleBadTitles(root, true)).toBe(1);
      expect(readFileSync(path.join(root, REQ), "utf8")).toBe(before);
      expect(await retitleBadTitles(root, false)).toBe(1);
      expect(await retitleBadTitles(root, false)).toBe(0);
    } finally {
      log.mockRestore();
    }
    expect(lines[0]).toStartWith(
      "dry run: would retitle 1 requirement(s) whose title was cut with an ellipsis",
    );
    expect(lines.filter((line) => line.startsWith("Retitled 1"))).toHaveLength(
      1,
    );
    expect(lines.join("\n")).toContain(
      "Cannot retitle .kb/facts/FACT-none.md: it holds no text to take a title from.",
    );
  });
});
