import type { Violation } from "@getkibi/runtime";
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
import type { ChangedFileImpactResult } from "@getkibi/runtime";
import type { QualityDiagnostic } from "@getkibi/runtime";
import type { MigrationPlan } from "@getkibi/runtime";

export interface CheckArgs {
  rules?: string[];
  workspaceRoot?: string;
  sourceFiles?: string[];
  staged?: boolean;
  includeWorkingTreeDiff?: boolean;
  includeImpactDiagnostics?: boolean;
  maxDiagnostics?: number;
}

export interface Diagnostic {
  category: string;
  severity: "error" | "warning";
  message: string;
  file?: string;
  suggestion?: string;
}

export interface CheckResult {
  readonly content: readonly {
    readonly type: string;
    readonly text?: string;
  }[];
  readonly structuredContent?: {
    readonly violations: readonly Violation[];
    readonly count: number;
    readonly diagnostics: readonly {
      readonly category: string;
      readonly severity: string;
      readonly message: string;
      readonly file?: string;
      readonly suggestion?: string;
    }[];
    readonly qualityDiagnostics?: readonly QualityDiagnostic[];
    impactDiagnostics?: readonly (Omit<
      ChangedFileImpactResult["impactDiagnostics"][number],
      "suggestion"
    > & { readonly suggestion?: string; readonly advice?: number })[];
    impactAdvice?: readonly string[];
    sourceFiles?: ChangedFileImpactResult["sourceFiles"];
    extractedSymbols?: readonly Omit<
      ChangedFileImpactResult["extractedSymbols"][number],
      "linkedEntityIds"
    >[];
    linkedEntities?: ChangedFileImpactResult["linkedEntities"];
    nextActions?: ChangedFileImpactResult["nextActions"];
    migrationPlan?: MigrationPlan;
  };
}
