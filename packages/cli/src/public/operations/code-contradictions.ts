/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ASSUMPTION_ANSWER_STEPS,
  describeAssumption,
  openAssumptions,
} from "@getkibi/agent-core/assumptions";
import {
  type CodeContradiction,
  workspaceCodeContradictions,
} from "@getkibi/agent-core/code-contradictions";
import { contradictedCodeNote } from "@getkibi/agent-core/code-drift";
import { supersedingRequirement } from "@getkibi/agent-core/knowledge-index";
import type { Violation } from "../../utils/rule-registry.js";
import { createCodeContradictionDiagnostics } from "../impact/firm-edit-gate.js";
import { readWorkspaceRequirement } from "../impact/requirement-statements.js";

/**
 * `firm-requirement-contradicted`: a current firm requirement the agent
 * recorded the code as contradicting (kb_review_firm_edit verdict
 * `contradicted`) is in doubt until the person decides. The commit gate
 * reports the same finding as `firm_requirement_contradicted`; this is the
 * whole-KB check's view of it.
 */
export const FIRM_REQUIREMENT_CONTRADICTED_RULE =
  "firm-requirement-contradicted";

/** A document's text, or undefined when it cannot be read. */
export function readDocumentText(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    // A missing or unreadable document has no text.
  }
  return undefined;
}

/** The rule's findings over the workspace's recorded contradictions. */
export function collectFirmRequirementContradictedViolations(
  rules: ReadonlySet<string>,
  workspaceRoot: string,
  readContradictions: (
    workspaceRoot: string,
  ) => readonly CodeContradiction[] = workspaceCodeContradictions,
): Violation[] {
  if (!rules.has(FIRM_REQUIREMENT_CONTRADICTED_RULE)) return [];
  return createCodeContradictionDiagnostics({
    readContradictions: () => readContradictions(workspaceRoot),
    contradictedCodeNote: (record) =>
      contradictedCodeNote(workspaceRoot, record),
    readRequirement: (id) => readWorkspaceRequirement(workspaceRoot, id),
    readRequirementText: (requirement) =>
      readDocumentText(path.resolve(workspaceRoot, requirement.source)),
    supersededBy: (id) => supersedingRequirement(workspaceRoot, id),
    readAssumptions: () => openAssumptions(workspaceRoot),
  }).map((diagnostic) => ({
    rule: FIRM_REQUIREMENT_CONTRADICTED_RULE,
    // Every finding names its requirement.
    entityId: diagnostic.entityId as string,
    description: diagnostic.message,
    suggestion: diagnostic.suggestion,
    source: `.kb/requirements/${diagnostic.entityId}.md`,
    // Every finding carries its requirement, statement and contradictions.
    evidence: diagnostic.evidence as Readonly<Record<string, unknown>>,
  }));
}

/**
 * `open-assumption`: the agent chose for itself where only the person can
 * decide. The commit gate lets the change commit; the whole-KB check, which
 * CI runs, keeps it from merging until the person answers.
 */
export const OPEN_ASSUMPTION_RULE = "open-assumption";

/** The file a finding points at; a level change is made in package.json. */
const requirementSource = (id: string | undefined): string =>
  id ? `.kb/requirements/${id}.md` : "package.json";

/** One finding per open assumption, of every kind. */
export function collectOpenAssumptionViolations(
  rules: ReadonlySet<string>,
  workspaceRoot: string,
): Violation[] {
  if (!rules.has(OPEN_ASSUMPTION_RULE)) return [];
  return openAssumptions(workspaceRoot).map((assumption) => ({
    rule: OPEN_ASSUMPTION_RULE,
    // A level change names no requirement.
    entityId: assumption.requirementId ?? "kibi-level",
    description: `Open assumption waiting for the person: ${describeAssumption(assumption)}`,
    suggestion: ASSUMPTION_ANSWER_STEPS,
    source: requirementSource(assumption.requirementId),
    evidence: { assumption },
  }));
}

/** A workflow command's message: GitHub reads these three characters encoded. */
function annotationText(text: string): string {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

/**
 * In GitHub Actions, writes each open-assumption finding to the job summary
 * and as an error annotation, so the person sees the question where the merge
 * stopped. Elsewhere it does nothing. Annotations go to stderr, so JSON
 * output stays JSON.
 */
export function reportOpenAssumptionsToCi(
  violations: ReadonlyArray<Pick<Violation, "rule" | "description">>,
  env: Readonly<Record<string, string | undefined>> = process.env,
  annotate: (line: string) => void = (line) =>
    void process.stderr.write(`${line}\n`),
): void {
  const found = violations.filter(({ rule }) => rule === OPEN_ASSUMPTION_RULE);
  if (env.GITHUB_ACTIONS !== "true" || found.length === 0) return;
  for (const { description } of found)
    annotate(`::error title=Open assumption::${annotationText(description)}`);
  if (env.GITHUB_STEP_SUMMARY === undefined) return;
  try {
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      `## Open assumptions waiting for you\n\n${found.map(({ description }) => `- ${description}`).join("\n")}\n\n${ASSUMPTION_ANSWER_STEPS}\n`,
    );
  } catch {
    // The annotations and the findings already say it.
  }
}
