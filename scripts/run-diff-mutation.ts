#!/usr/bin/env bun
/**
 * Diff-scoped mutation target selector for fast PR mutation checks.
 *
 * Maps changed production TypeScript and Prolog files against a base ref
 * to their package/module mutation targets so PRs mutate only what they touch
 * while scheduled mutation workflows cover the full repository.
 */

import { execFileSync } from "node:child_process";

export type DiffMutationTarget = Readonly<{
  file: string;
  kind: "typescript" | "prolog";
  packageName: string;
}>;

export function selectDiffMutationTargets(
  changedFiles: readonly string[],
): readonly DiffMutationTarget[] {
  const targets: DiffMutationTarget[] = [];
  for (const raw of changedFiles) {
    const file = raw.trim().replace(/\\/g, "/");
    if (!file) continue;
    const tsMatch = /^packages\/([^/]+)\/src\/.+\.[cm]?tsx?$/.exec(file);
    if (tsMatch && !file.endsWith(".d.ts")) {
      targets.push({
        file,
        kind: "typescript",
        packageName: tsMatch[1] as string,
      });
      continue;
    }
    const plMatch = /^packages\/([^/]+)\/src\/.+\.pl$/.exec(file);
    if (plMatch) {
      targets.push({
        file,
        kind: "prolog",
        packageName: plMatch[1] as string,
      });
    }
  }
  return targets;
}

export function listChangedFiles(baseRef: string, cwd = process.cwd()): string[] {
  const output = execFileSync(
    "git",
    ["diff", "--name-only", "--diff-filter=ACMR", `${baseRef}...HEAD`],
    { cwd, encoding: "utf8" },
  );
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const baseIdx = args.indexOf("--base");
  const baseRef = (baseIdx !== -1 ? args[baseIdx + 1] : undefined) ?? "origin/develop";
  const jsonMode = args.includes("--json");
  const changed = listChangedFiles(baseRef);
  const targets = selectDiffMutationTargets(changed);
  if (jsonMode) {
    console.log(JSON.stringify({ baseRef, targets }, null, 2));
  } else {
    console.log(
      `Diff-scoped mutation targets vs ${baseRef}: ${targets.length} file(s)`,
    );
    for (const t of targets) {
      console.log(`  [${t.kind}] ${t.packageName}: ${t.file}`);
    }
  }
}
