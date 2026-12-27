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

import { readFileSync } from "node:fs";
import path from "node:path";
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
