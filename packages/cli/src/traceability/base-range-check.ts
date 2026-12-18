import { prepareBaseRange } from "./base-range.js";

/**
 * Runs `fn` with the process inside a scratch repository that holds the
 * commit range merge-base(`base`, HEAD)..HEAD as one staged commit, then
 * returns to `workspaceRoot` and removes the scratch repository. Only a
 * one-shot CLI process uses it: it changes the process's working
 * directory.
 */
export async function withBaseRange<T>(
  workspaceRoot: string,
  base: string,
  fn: () => Promise<T>,
  prepare: typeof prepareBaseRange = prepareBaseRange,
): Promise<T> {
  const range = prepare(workspaceRoot, base);
  try {
    process.stderr.write(
      `Judging ${range.mergeBase.slice(0, 12)}..HEAD (merge-base of ${base}) as one commit.\n`,
    );
    process.chdir(range.root);
    return await fn();
  } finally {
    process.chdir(workspaceRoot);
    range.dispose();
  }
}
