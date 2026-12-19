import type { Declaration, MarkerProblem } from "./markers.js";
import type { Expectation, Scenario } from "./types.js";

export type Verdict = Readonly<{
  failures: readonly string[];
  notes: readonly string[];
}>;

export type JudgeInput = Readonly<{
  scenarios: readonly Scenario[];
  /** Normalized transcripts by scenario id. */
  baseline: ReadonlyMap<string, string>;
  candidate: ReadonlyMap<string, string>;
  declared: readonly Declaration[];
  markerProblems: readonly MarkerProblem[];
  /** For messages, for example `2026.12.3`. */
  release: string;
}>;

function matches(transcript: string, pattern: string | RegExp): boolean {
  return typeof pattern === "string"
    ? transcript.includes(pattern)
    : pattern.test(transcript);
}

/** What `expectation` asks for that `transcript` does not show. */
export function unmetExpectations(
  expectation: Expectation,
  transcript: string,
): string[] {
  const unmet: string[] = [];
  for (const pattern of expectation.includes ?? []) {
    if (!matches(transcript, pattern))
      unmet.push(`output lacks ${String(pattern)}`);
  }
  for (const pattern of expectation.excludes ?? []) {
    if (matches(transcript, pattern))
      unmet.push(`output still shows ${String(pattern)}`);
  }
  return unmet;
}

/** Lines only one side has, as a short `-`/`+` listing. */
export function describeDifference(
  baseline: string,
  candidate: string,
  limit = 12,
): string {
  const remaining = new Map<string, number>();
  for (const line of baseline.split("\n"))
    remaining.set(line, (remaining.get(line) ?? 0) + 1);
  const added: string[] = [];
  for (const line of candidate.split("\n")) {
    const count = remaining.get(line) ?? 0;
    if (count > 0) remaining.set(line, count - 1);
    else added.push(`+ ${line}`);
  }
  const removed: string[] = [];
  for (const [line, count] of remaining) {
    for (let index = 0; index < count; index += 1) removed.push(`- ${line}`);
  }
  const all = [...removed, ...added];
  const shown = all.slice(0, limit);
  if (all.length > limit) shown.push(`... ${all.length - limit} more lines`);
  if (shown.length === 0) shown.push("(same lines in a different order)");
  return shown.map((line) => `    ${line}`).join("\n");
}

export function judge(input: JudgeInput): Verdict {
  const failures: string[] = input.markerProblems.map(
    (problem) => `${problem.file}: ${problem.message}`,
  );
  const notes: string[] = [];
  const byId = new Map(
    input.scenarios.map((scenario) => [scenario.id, scenario]),
  );
  const declaredIds = new Set(input.declared.map((entry) => entry.id));

  for (const entry of input.declared) {
    if (!byId.has(entry.id)) {
      failures.push(
        `${entry.file}: differential marker names "${entry.id}", which is not a corpus scenario`,
      );
    }
  }

  for (const scenario of input.scenarios) {
    const candidate = input.candidate.get(scenario.id) ?? "";
    const unmet = unmetExpectations(scenario.expect, candidate);
    const declared = declaredIds.has(scenario.id);

    if (scenario.pendingFix !== undefined) {
      if (unmet.length === 0) {
        failures.push(
          `${scenario.id}: the candidate now shows the fixed behaviour; remove pendingFix ("${scenario.pendingFix}")`,
        );
      } else {
        notes.push(`${scenario.id}: still open (${scenario.pendingFix})`);
      }
    } else if (unmet.length > 0) {
      failures.push(
        `${scenario.id}: the candidate does not show the fixed behaviour (${scenario.summary}):\n    ${unmet.join("\n    ")}`,
      );
    }

    if (scenario.candidateOnly === true) {
      if (declared) {
        failures.push(
          `${scenario.id}: a candidate-only scenario has no release output to differ from, so it cannot be declared`,
        );
      }
      continue;
    }

    const baseline = input.baseline.get(scenario.id) ?? "";
    if (
      scenario.knownBugInRelease === true &&
      unmetExpectations(scenario.expect, baseline).length === 0
    ) {
      notes.push(
        `${scenario.id}: marked knownBugInRelease, but release ${input.release} already shows the fixed behaviour; drop the flag`,
      );
    }
    const differs = baseline !== candidate;
    if (differs && !declared) {
      failures.push(
        `${scenario.id}: output differs from release ${input.release} and no changeset declares it. Declare an intended difference with <!-- differential: ${scenario.id} --> in a changeset body.\n${describeDifference(baseline, candidate)}`,
      );
    }
    if (!differs && declared) {
      const files = input.declared
        .filter((entry) => entry.id === scenario.id)
        .map((entry) => entry.file);
      failures.push(
        `${scenario.id}: declared as different from release ${input.release} (${files.join(", ")}), but the output is identical; remove it from the marker`,
      );
    }
  }
  return { failures, notes };
}
