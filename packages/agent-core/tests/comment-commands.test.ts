import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checksWorkingTree,
  commandOpensPullRequest,
  shellKibiChecks,
  stripShellComments,
} from "../src/bash-command.js";
import { createHookEngine } from "../src/hook-engine.js";
import { kibiCliEffect, kibiCliOperation } from "../src/kb-mcp-tools.js";

const dirs: string[] = [];
const directory = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-comment-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

describe("a command named only in a shell comment", () => {
  test.each([
    "echo hi # ; kibi check",
    "echo hi # && npx --no-install kibi check",
    "true;# kibi check",
    "# kibi check",
  ])("is no check: %s", (command) => {
    expect(shellKibiChecks(command)).toEqual([]);
    expect(kibiCliOperation(command)).toBeUndefined();
  });

  test.each([
    "echo 'a # b' && kibi check",
    'echo "#" ; kibi check',
    "echo \\# ; kibi check",
    "echo a#b ; kibi check",
    "echo ${#HOME} $# ; kibi check",
    "# first\nkibi check",
    "echo $(date)#x; kibi check",
    "diff <(sort a)#x b; kibi check",
    "kibi check # of the change",
  ])("leaves a # that opens no comment alone: %s", (command) => {
    expect(shellKibiChecks(command)).toHaveLength(1);
    expect(kibiCliOperation(command)).toBe("kb_check");
  });

  test.each(["(true); # kibi check", "true |# kibi check", "(# kibi check"])(
    "opens after a separator or an opening parenthesis: %s",
    (command) => {
      expect(shellKibiChecks(command)).toEqual([]);
    },
  );

  test("neither writes, opens a pull request nor narrows a check", () => {
    expect(kibiCliEffect("echo done # kibi upsert")).toBe("read");
    expect(commandOpensPullRequest("ls # ; gh pr create")).toBe(false);
    expect(checksWorkingTree("kibi check # --staged")).toBe(true);
    expect(stripShellComments("a # b\nc '#'")).toBe("a    \nc '#'");
  });

  test("leaves an edit unchecked at stop", () => {
    const root = directory();
    fs.mkdirSync(path.join(root, ".kb"));
    fs.writeFileSync(path.join(root, ".kb/manifest.json"), "{}");
    fs.mkdirSync(path.join(root, "src"));
    const options = {
      cwd: root,
      sessionId: "comment",
      stateBaseDir: directory(),
      env: {},
    };
    fs.writeFileSync(`${root}/src/a.ts`, "export const a = 2;\n");
    const engine = createHookEngine(options);
    engine.onPostToolUse({ toolName: "Edit", filePath: `${root}/src/a.ts` });
    engine.onPostToolUse({
      toolName: "Bash",
      toolInput: { command: "echo hi # ; kibi check" },
      exitCode: 0,
    });
    expect(engine.onStop().advisory).toContain("src/a.ts");
  });
});
