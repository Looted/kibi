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
