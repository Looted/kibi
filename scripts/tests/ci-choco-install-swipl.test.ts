import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dir, "..", "ci-choco-install-swipl.sh");
const temporary: string[] = [];
afterAll(() => {
  for (const dir of temporary) rmSync(dir, { recursive: true, force: true });
});

/** Run the installer with a `choco` that fails the first `failures` calls. */
function install(failures: number) {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-choco-"));
  temporary.push(root);
  const bin = path.join(root, "bin");
  mkdirSync(bin);
  const calls = path.join(root, "calls");
  const githubPath = path.join(root, "github-path");
  const fake = (name: string, body: string): void => {
    writeFileSync(path.join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(path.join(bin, name), 0o755);
  };
  fake(
    "choco",
    [
      'echo "$*" >> "$CALLS"',
      `[ "$(wc -l < "$CALLS")" -le ${failures} ] && exit 1`,
      'mkdir -p "$CHOCO_PROGRAM_FILES/swipl/bin"',
      'touch "$CHOCO_PROGRAM_FILES/swipl/bin/swipl.exe"',
      'chmod +x "$CHOCO_PROGRAM_FILES/swipl/bin/swipl.exe"',
    ].join("\n"),
  );
  fake("cygpath", 'echo "$2"');
  const result = spawnSync("bash", [SCRIPT], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
      CALLS: calls,
      GITHUB_PATH: githubPath,
      CHOCO_PROGRAM_FILES: path.join(root, "programs"),
      CHOCO_ATTEMPTS: "3",
      CHOCO_RETRY_DELAY_SECONDS: "0",
    },
  });
  return {
    status: result.status,
    calls: readFileSync(calls, "utf8").trim().split("\n"),
    added: existsSync(githubPath) ? readFileSync(githubPath, "utf8") : "",
  };
}

describe.skipIf(process.platform === "win32")(
  "Windows SWI-Prolog install retry",
  () => {
    test("a transient Chocolatey failure is retried and SWI-Prolog reaches PATH", () => {
      const run = install(2);
      expect(run.status).toBe(0);
      expect(run.calls).toHaveLength(3);
      expect(run.calls[0]).not.toContain("--force");
      expect(run.calls[2]).toContain("--force");
      expect(run.added).toContain("swipl/bin");
    });

    test("the install fails once every attempt has failed", () => {
      const run = install(5);
      expect(run.status).toBe(1);
      expect(run.calls).toHaveLength(3);
      expect(run.added).toBe("");
    });
  },
);
