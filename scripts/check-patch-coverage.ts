import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Executable-line hit counts per source file, from an LCOV report. */
export type LineHits = ReadonlyMap<string, ReadonlyMap<number, number>>;
/** Added or changed line numbers per file, from a zero-context diff. */
export type AddedLines = ReadonlyMap<string, readonly number[]>;

export type UncoveredLine = Readonly<{ file: string; line: number }>;

export function parseLcovLineHits(lcov: string): LineHits {
  const files = new Map<string, Map<number, number>>();
  let current: Map<number, number> | undefined;
  for (const raw of lcov.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      const file = line.slice(3);
      current = files.get(file) ?? new Map<number, number>();
      files.set(file, current);
    } else if (line === "end_of_record") {
      current = undefined;
    } else if (line.startsWith("DA:") && current !== undefined) {
      const [number, hits] = line.slice(3).split(",");
      const lineNumber = Number(number);
      const hitCount = Number(hits);
      current.set(lineNumber, (current.get(lineNumber) ?? 0) + hitCount);
    }
  }
  return files;
}

/** Parse `git diff --unified=0` output into the new-side line numbers it adds. */
export function parseAddedLines(diff: string): AddedLines {
  const files = new Map<string, number[]>();
  let current: number[] | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      const target = line.slice(4);
      current = target.startsWith("b/") ? [] : undefined;
      if (current !== undefined) files.set(target.slice(2), current);
      continue;
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk !== null && current !== undefined) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      for (let offset = 0; offset < count; offset += 1) {
        current.push(start + offset);
      }
    }
  }
  return files;
}

/**
 * Added lines that the coverage run instruments (they have an LCOV DA record)
 * and never executed. Files absent from LCOV are exactly the files the
 * repository already excludes from coverage (bunfig.toml
 * coveragePathIgnorePatterns: tests, .d.ts, dist/build output, non-source
 * files), so they are not checked here; the manifest audit in
 * run-unit-coverage.ts separately fails a production source missing from LCOV.
 */
export function findUncoveredAddedLines(
  hits: LineHits,
  added: AddedLines,
): UncoveredLine[] {
  const uncovered: UncoveredLine[] = [];
  for (const [file, lines] of [...added].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const fileHits = hits.get(file);
    if (fileHits === undefined) continue;
    for (const line of lines) {
      if (fileHits.get(line) === 0) uncovered.push({ file, line });
    }
  }
  return uncovered;
}

export function formatUncovered(uncovered: readonly UncoveredLine[]): string {
  const byFile = new Map<string, number[]>();
  for (const { file, line } of uncovered) {
    byFile.set(file, [...(byFile.get(file) ?? []), line]);
  }
  return [...byFile]
    .map(([file, lines]) => `  ${file}: ${lines.join(", ")}`)
    .join("\n");
}

export function parseBaseArgument(argv: readonly string[]): string {
  const equals = argv.find((arg) => arg.startsWith("--base="));
  if (equals !== undefined) return equals.slice("--base=".length);
  const index = argv.indexOf("--base");
  return argv[index + 1] ?? "origin/develop";
}

function gitOutput(args: readonly string[]): string {
  const result = spawnSync("git", [...args], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/** Added lines of HEAD relative to its merge-base with `base`. */
export function addedLinesSinceMergeBase(base: string): AddedLines {
  const mergeBase = gitOutput(["merge-base", base, "HEAD"]).trim();
  return parseAddedLines(
    gitOutput([
      "diff",
      "--unified=0",
      "--no-color",
      "--no-ext-diff",
      "--diff-filter=AM",
      `${mergeBase}..HEAD`,
    ]),
  );
}

export function runPatchCoverageCheck(
  argv: readonly string[],
  lcovPath = "coverage/unit/lcov.info",
): number {
  const base = parseBaseArgument(argv);
  const uncovered = findUncoveredAddedLines(
    parseLcovLineHits(readFileSync(lcovPath, "utf8")),
    addedLinesSinceMergeBase(base),
  );
  if (uncovered.length > 0) {
    console.error(
      `Patch coverage: ${uncovered.length} added or changed executable line(s) are not covered by unit tests (diff against ${base}):\n${formatUncovered(uncovered)}`,
    );
    return 1;
  }
  console.log(
    `Patch coverage: every added or changed executable line is covered (diff against ${base}).`,
  );
  return 0;
}

export function runPatchCoverageIfMain(
  isMain: boolean = import.meta.main,
  argv: readonly string[] = process.argv.slice(2),
): void {
  if (isMain) process.exitCode = runPatchCoverageCheck(argv);
}

runPatchCoverageIfMain();
