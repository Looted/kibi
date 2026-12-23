import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/**
 * Runs `work` with a `git` first on PATH that logs each call's arguments
 * before running the real one; returns the logged calls.
 */
export function loggedGitCalls(work: () => void): string[][] {
  const bin = mkdtempSync(join(tmpdir(), "kibi-git-spy-"));
  const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const log = join(bin, "calls.log");
  const script = join(bin, "git");
  writeFileSync(
    script,
    `#!/bin/sh\nprintf '%s\\037' "$@" >> '${log}'\nprintf '\\n' >> '${log}'\nexec '${realGit}' "$@"\n`,
  );
  chmodSync(script, 0o755);
  writeFileSync(log, "");
  const previous = process.env.PATH;
  process.env.PATH = `${bin}${delimiter}${previous ?? ""}`;
  try {
    work();
    return readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\u001f").filter(Boolean));
  } finally {
    process.env.PATH = previous;
    rmSync(bin, { recursive: true, force: true });
  }
}
