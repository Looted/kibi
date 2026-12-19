/**
 * A changeset declares an intended difference from the last release in its
 * body with `<!-- differential: scenario-id, other-scenario-id -->`. The
 * front matter of a changeset takes only package bumps, so the marker is a
 * comment, like the release marker.
 */
const MARKER = /<!--\s*differential:([^>]*?)-->/g;
const SCENARIO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type Declaration = Readonly<{
  /** The changeset file the marker is in. */
  file: string;
  id: string;
}>;

export type MarkerProblem = Readonly<{ file: string; message: string }>;

export type Declarations = Readonly<{
  declared: readonly Declaration[];
  problems: readonly MarkerProblem[];
}>;

export function parseMarkers(file: string, text: string): Declarations {
  const declared: Declaration[] = [];
  const problems: MarkerProblem[] = [];
  for (const match of text.matchAll(MARKER)) {
    const ids = (match[1] ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    if (ids.length === 0) {
      problems.push({
        file,
        message: "a differential marker names no scenario",
      });
    }
    for (const id of ids) {
      if (SCENARIO_ID.test(id)) declared.push({ file, id });
      else {
        problems.push({
          file,
          message: `"${id}" is not a scenario id (lowercase words joined by hyphens)`,
        });
      }
    }
  }
  return { declared, problems };
}

export function collectDeclarations(
  files: readonly Readonly<{ file: string; text: string }>[],
): Declarations {
  const declared: Declaration[] = [];
  const problems: MarkerProblem[] = [];
  for (const { file, text } of files) {
    const parsed = parseMarkers(file, text);
    declared.push(...parsed.declared);
    problems.push(...parsed.problems);
  }
  return { declared, problems };
}

export type Changelog = Readonly<{
  /** The package's name and its CHANGELOG.md. */
  name: string;
  file: string;
  text: string;
}>;

const SECTION = /^## (\d+)\.(\d+)\.(\d+)[^\n]*$/gm;

function newerThan(version: readonly number[], base: readonly number[]) {
  for (let index = 0; index < 3; index += 1) {
    const difference = (version[index] ?? 0) - (base[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

/** Whether the dotted version `version` is newer than `base`. */
export function isNewerVersion(version: string, base: string): boolean {
  return newerThan(version.split(".").map(Number), base.split(".").map(Number));
}

/**
 * The text of the changelog sections for versions newer than `published`
 * (all of them when it is undefined). `changeset version` moves a pending
 * changeset's text, marker included, into the changelog of each package it
 * bumps, so a marker of a change the last release lacks stays readable there
 * once the changeset file is gone.
 */
export function unreleasedChangelog(
  text: string,
  published: string | undefined,
): string {
  const base = (published ?? "0.0.0").split(".").map(Number);
  const starts = [...text.matchAll(SECTION)];
  const kept: string[] = [];
  starts.forEach((match, index) => {
    if (newerThan([match[1], match[2], match[3]].map(Number), base)) {
      kept.push(text.slice(match.index, starts[index + 1]?.index));
    }
  });
  return kept.join("\n");
}

/**
 * Declarations in the changelog entries the published release lacks. A
 * package the baseline lists no published version for contributes none: its
 * changelog has no boundary to tell released sections from new ones, and a
 * change the corpus can see also lands in the changelog of a listed package.
 */
export function collectChangelogDeclarations(
  changelogs: readonly Changelog[],
  published: Readonly<Record<string, string>>,
): Declarations {
  return collectDeclarations(
    changelogs
      .filter(({ name }) => published[name] !== undefined)
      .map(({ name, file, text }) => ({
        file,
        text: unreleasedChangelog(text, published[name]),
      })),
  );
}
