import { describe, expect, test } from "bun:test";
import { normalizeOutput } from "../differential/normalize";

const context = {
  roots: [
    ["/tmp/run/ws", "<ws>"],
    ["/tmp/run", "<tmp>"],
  ] as const,
  versions: ["2.48.0", "3.32.0"],
};

describe("normalizeOutput", () => {
  test("replaces workspace paths, the longest root first, also JSON-escaped", () => {
    const text =
      "file /tmp/run/ws/src/a.ts and /tmp/run/other and \\\\tmp\\\\run\\\\ws";
    expect(normalizeOutput(text, context)).toBe(
      "file <ws>/src/a.ts and <tmp>/other and <ws>",
    );
  });

  test("masks versions, releases, times, durations, hashes and process ids", () => {
    const text = [
      "Kibi 2026.12.3 (@getkibi/cli 2.48.0) and mcp 3.32.0",
      "at 2026-12-18T14:43:19.193Z or 2026-12-18T14-43-19.104Z",
      "Duration: 1529ms, took 2.5s",
      `tree ${"a".repeat(40)} short fea7a268 plain deadbeef 20261218`,
      "still running as pid 21959; ran as 19112",
      "Commit: 60574667 commit abcdefab COMMIT: 1a2b3c4",
    ].join("\n");
    expect(normalizeOutput(text, context)).toBe(
      [
        "Kibi <release> (@getkibi/cli <version>) and mcp <version>",
        "at <time> or <time>",
        "Duration: <duration>, took <duration>",
        "tree <hash> short <hash> plain deadbeef 20261218",
        "still running as pid <pid>; ran as <pid>",
        "Commit: <hash> commit <hash> COMMIT: <hash>",
      ].join("\n"),
    );
  });

  test("strips ANSI codes and carriage returns, trailing spaces and blank runs", () => {
    const text = "\u001b[31mred\u001b[0m  \r\nnext\t\n\n\n\nlast\n";
    expect(normalizeOutput(text, context)).toBe("red\nnext\n\nlast");
  });

  test("an empty literal root or version changes nothing", () => {
    expect(
      normalizeOutput("abc", { roots: [["", "<x>"]], versions: [""] }),
    ).toBe("abc");
  });

  test("is stable: normalizing twice gives the same text", () => {
    const once = normalizeOutput("pid 1234 at /tmp/run/ws 2.48.0", context);
    expect(normalizeOutput(once, context)).toBe(once);
  });
});
