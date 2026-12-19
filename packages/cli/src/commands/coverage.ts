import {
  coverageSpec,
  withFullListing,
} from "../public/operations/specs/reporting.js";
import {
  executeReportingSpec,
  printDiscoveryResult,
} from "./discovery-shared.js";

interface CoverageOptions {
  by?: "req" | "symbol" | "type";
  tag?: string;
  includePassing?: boolean;
  status?: string;
  includeTransitive?: boolean;
  limit?: string;
  offset?: string;
  includeMigrationPreview?: boolean;
  migrationLimit?: string;
  migrationOffset?: string;
  migrationPredicateLimit?: string;
  migrationPredicateMinScore?: string;
  format?: "json" | "table";
  cases?: boolean;
}

export async function coverageCommand(options: CoverageOptions): Promise<void> {
  // The command prints the whole report; kb_coverage keeps to its budget.
  const result = await executeReportingSpec(
    coverageSpec,
    withFullListing({
      by: options.by ?? "req",
      tags: options.tag
        ? options.tag
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        : [],
      includePassing: options.includePassing ?? false,
      statuses: options.status
        ? options.status
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        : [],
      includeTransitive: options.includeTransitive ?? true,
      limit: Number.parseInt(options.limit || "100", 10),
      offset: Number.parseInt(options.offset || "0", 10),
      includeMigrationPreview: options.includeMigrationPreview ?? false,
      migrationLimit: Number.parseInt(options.migrationLimit || "1", 10),
      migrationOffset: Number.parseInt(options.migrationOffset || "0", 10),
      migrationPredicateLimit: Number.parseInt(
        options.migrationPredicateLimit || "5",
        10,
      ),
      migrationPredicateMinScore: Number.parseFloat(
        options.migrationPredicateMinScore || "0.35",
      ),
    }),
  );
  if (options.cases === true) {
    printCaseTable(options.format, result.structuredContent);
    return;
  }
  printDiscoveryResult(
    options.format,
    result.structuredContent,
    result.content[0]?.text ?? "Coverage summary unavailable.",
  );
}

type CaseRow = {
  caseId: string;
  factId: string;
  constraint: string;
  predicted: string;
  coverage: string;
  scenarios?: string[];
  witnessedBy?: string[];
  assumption?: Record<string, unknown>;
};

type ContradictingWitness = {
  testId: string;
  caseId: string;
  factId: string;
  value: unknown;
  observed: string;
  predicted: string;
};

type MutantRow = {
  mutantId: string;
  factId: string;
  original: string;
  mutation: string;
  predicted?: string;
  witnessedBy?: string[];
  assumption?: Record<string, unknown>;
};

type MutantReport = {
  summary?: Record<string, number>;
  survivors?: MutantRow[];
};

// The edge cases of each returned requirement: one line per case with its
// predicted outcome and coverage, and the assumption an uncovered rejection
// case needs.  Then the claim mutants no linked scenario tells apart from
// the claim, each with the assumption and expects a scenario would need.
// JSON keeps the requirement id with its cases stage.
function printCaseTable(
  format: "json" | "table" | undefined,
  structured: unknown,
): void {
  const rows = (structured as { rows?: unknown } | undefined)?.rows;
  const withCases = Array.isArray(rows)
    ? (rows as Record<string, unknown>[]).flatMap((row) => {
        const stages = row.proofStages as Record<string, unknown> | undefined;
        const stage = stages?.cases as
          | {
              status?: string;
              cases?: CaseRow[];
              contradictingWitnesses?: ContradictingWitness[];
              summary?: Record<string, number>;
              mutants?: MutantReport;
            }
          | undefined;
        return stage?.cases?.length
          ? [{ id: String(row.id), stage, cases: stage.cases }]
          : [];
      })
    : [];
  if (format === "json") {
    console.log(
      JSON.stringify(
        { rows: withCases.map(({ id, stage }) => ({ id, cases: stage })) },
        null,
        2,
      ),
    );
    return;
  }
  if (withCases.length === 0) {
    console.log("No requirement in this page has derived edge cases.");
    return;
  }
  const lines: string[] = [];
  for (const { id, stage, cases } of withCases) {
    const summary = stage.summary ?? {};
    lines.push(
      `${id}: ${stage.status} (${summary.covered ?? 0} covered, ${summary.uncovered ?? 0} uncovered, ${summary.unspecified ?? 0} unspecified, ${summary.waived ?? 0} waived)`,
    );
    for (const row of cases) {
      const where =
        row.coverage === "covered"
          ? ` by ${(row.scenarios ?? []).join(", ")}`
          : "";
      const observed = row.witnessedBy?.length
        ? `; observed by ${row.witnessedBy.join(", ")}`
        : "";
      lines.push(
        `  ${row.caseId} ${row.factId} ${row.constraint} -> ${row.predicted}: ${row.coverage}${where}${observed}`,
      );
      if (row.coverage === "uncovered" && row.predicted === "rejection")
        lines.push(`    assumes ${JSON.stringify(row.assumption ?? {})}`);
    }
    lines.push(...witnessLines(cases, stage.contradictingWitnesses ?? []));
    lines.push(...mutantLines(stage.mutants));
  }
  console.log(lines.join("\n"));
}

// Report-only: how many rejection cases tests observed, and each observation
// whose outcome the claim does not predict.  Silent when no test recorded one.
function witnessLines(
  cases: CaseRow[],
  contradicting: ContradictingWitness[],
): string[] {
  const rejection = cases.filter((row) => row.predicted === "rejection");
  const lines: string[] = [];
  const observed =
    cases.some((row) => row.witnessedBy?.length) || contradicting.length > 0;
  if (observed && rejection.length > 0)
    lines.push(
      `  Tests observed ${rejection.filter((row) => row.witnessedBy?.length).length} of ${rejection.length} rejection cases`,
    );
  for (const row of contradicting)
    lines.push(
      `  ${row.testId} saw ${row.observed} at ${JSON.stringify(row.value)} for ${row.caseId} (${row.factId}), where the claim predicts ${row.predicted}`,
    );
  return lines;
}

function mutantLines(report: MutantReport | undefined): string[] {
  const { summary = {}, survivors = [] } = report ?? {};
  if (!summary.generated) return [];
  const lines = [
    `  mutants: ${summary.generated} generated, ${summary.equivalent ?? 0} equivalent, ${summary.killed ?? 0} killed, ${summary.survived ?? 0} survived`,
  ];
  for (const row of survivors) {
    const observed = row.witnessedBy?.length
      ? `; observed apart by ${row.witnessedBy.join(", ")}`
      : "";
    lines.push(
      `  ${row.mutantId} ${row.factId} ${row.original} -> ${row.mutation}: survived${observed}`,
      `    assumes ${JSON.stringify(row.assumption ?? {})} expects ${row.predicted ?? "unknown"}`,
    );
  }
  return lines;
}
