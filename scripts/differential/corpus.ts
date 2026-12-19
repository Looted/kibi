import path from "node:path";
import type { Scenario } from "./types.js";

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Problems with a scenario's declaration; empty when it is well formed. */
export function validateScenario(scenario: Scenario, file: string): string[] {
  const problems: string[] = [];
  const expected = path.basename(file).replace(/\.scenario\.[cm]?[jt]s$/, "");
  if (typeof scenario.id !== "string" || !ID.test(scenario.id)) {
    problems.push(`${file}: id must be lowercase words joined by hyphens`);
  } else if (scenario.id !== expected) {
    problems.push(
      `${file}: id "${scenario.id}" must match the file name "${expected}"`,
    );
  }
  if (!Array.isArray(scenario.findings) || scenario.findings.length === 0) {
    problems.push(
      `${file}: findings must list the bug-hunt finding numbers it reproduces`,
    );
  }
  if (typeof scenario.summary !== "string" || scenario.summary.trim() === "") {
    problems.push(`${file}: summary is empty`);
  }
  const asserted =
    (scenario.expect?.includes?.length ?? 0) +
    (scenario.expect?.excludes?.length ?? 0);
  if (asserted === 0)
    problems.push(`${file}: expect must assert at least one thing`);
  if (scenario.candidateOnly === true && scenario.knownBugInRelease === true) {
    problems.push(
      `${file}: a candidate-only scenario has no release to carry a bug`,
    );
  }
  if (typeof scenario.run !== "function")
    problems.push(`${file}: run is not a function`);
  return problems;
}

export type LoadedCorpus = Readonly<{
  scenarios: readonly Scenario[];
  problems: readonly string[];
}>;

export async function loadCorpus(
  files: readonly string[],
  importModule: (file: string) => Promise<{ default: Scenario }>,
): Promise<LoadedCorpus> {
  const scenarios: Scenario[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const file of [...files].sort()) {
    const scenario = (await importModule(file)).default;
    problems.push(...validateScenario(scenario, file));
    if (seen.has(scenario.id))
      problems.push(`${file}: duplicate scenario id "${scenario.id}"`);
    seen.add(scenario.id);
    scenarios.push(scenario);
  }
  return { scenarios, problems };
}
