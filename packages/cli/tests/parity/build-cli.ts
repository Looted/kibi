import { expect } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

const REPOSITORY_ROOT = path.resolve(import.meta.dir, "../../../..");
const CLI_ROOT = path.join(REPOSITORY_ROOT, "packages/cli");

/**
 * The last file `kibi-cli`'s build script writes, after tsc has emitted every
 * module. Its modification time marks a build that finished.
 */
const BUILD_COMPLETE_MARKER = path.join(
  CLI_ROOT,
  "dist/report/html-report.css",
);

function newestModification(directory: string): number {
  let newest = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const modified = entry.isDirectory()
      ? newestModification(entryPath)
      : statSync(entryPath).mtimeMs;
    if (modified > newest) newest = modified;
  }
  return newest;
}

/** True when packages/cli/dist was built after its sources last changed. */
export function cliBuildIsCurrent(): boolean {
  let built: number;
  try {
    built = statSync(BUILD_COMPLETE_MARKER).mtimeMs;
  } catch {
    return false;
  }
  const inputs = Math.max(
    newestModification(path.join(CLI_ROOT, "src")),
    statSync(path.join(CLI_ROOT, "tsconfig.json")).mtimeMs,
    statSync(path.join(CLI_ROOT, "package.json")).mtimeMs,
  );
  return inputs <= built;
}

/**
 * Builds kibi-cli unless its dist is already current. The proof runner runs
 * other tests that execute packages/cli/dist at the same time, and a rebuild
 * rewrites those files in place, so a needless rebuild makes them read
 * half-written modules.
 */
export async function ensureCliBuilt(): Promise<void> {
  if (cliBuildIsCurrent()) return;
  const child = Bun.spawn(["bun", "run", "build:cli"], {
    cwd: REPOSITORY_ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  const exitCode = await child.exited;
  expect(exitCode, await new Response(child.stderr).text()).toBe(0);
}
