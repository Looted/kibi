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
  exits?: boolean | string[];
  /** With --exits: the git ref to compare tied exits against. */
  base?: string;
  /** With --exits: round 1, every undischarged exit ranked. */
  untied?: boolean;
}

export async function coverageCommand(options: CoverageOptions): Promise<void> {
  if (options.exits !== undefined && options.exits !== false) {
    await exitsReport(options);
    return;
  }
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
  assumption?: Record<string, unknown>;
};

type MutantRow = {
  mutantId: string;
  factId: string;
  original: string;
  mutation: string;
  predicted?: string;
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
      lines.push(
        `  ${row.caseId} ${row.factId} ${row.constraint} -> ${row.predicted}: ${row.coverage}${where}`,
      );
      if (row.coverage === "uncovered" && row.predicted === "rejection")
        lines.push(`    assumes ${JSON.stringify(row.assumption ?? {})}`);
    }
    lines.push(...mutantLines(stage.mutants));
  }
  console.log(lines.join("\n"));
}

function mutantLines(report: MutantReport | undefined): string[] {
  const summary = report?.summary ?? {};
  if (!summary.generated) return [];
  const lines = [
    `  mutants: ${summary.generated} generated, ${summary.equivalent ?? 0} equivalent, ${summary.killed ?? 0} killed, ${summary.survived ?? 0} survived`,
  ];
  for (const row of report?.survivors ?? []) {
    lines.push(
      `  ${row.mutantId} ${row.factId} ${row.original} -> ${row.mutation}: survived`,
      `    assumes ${JSON.stringify(row.assumption ?? {})} expects ${row.predicted ?? "unknown"}`,
    );
  }
  return lines;
}

const EXITS_SHOWN = 10;

// Report-only: the exits of the code implementing each requirement. Nothing
// here reads or changes proof status, and nothing is written to the KB.
async function exitsReport(options: CoverageOptions): Promise<void> {
  const { auditClaimExits } = await import("../traceability/claim-exits.js");
  const only = Array.isArray(options.exits) ? options.exits : [];
  if (options.base !== undefined) {
    const { diffClaimExits } = await import(
      "../traceability/claim-exit-diff.js"
    );
    const diff = diffClaimExits(process.cwd(), options.base, { only });
    if (options.format === "json") {
      console.log(JSON.stringify(diff, null, 2));
      return;
    }
    const lines = [
      `${diff.reported} of ${diff.tied} tied exits are new or changed since ${options.base}`,
    ];
    for (const report of diff.requirements) {
      lines.push(`${report.requirement}:`);
      for (const row of report.rows)
        lines.push(
          `  #${row.rank} ${row.change} ${row.exitId} ${row.kind} ${row.file}:${row.line} ${row.predicate}`,
          `    collection: ${row.tie?.carriers.join(", ") ?? ""}; reads: ${row.reads
            .slice(0, 8)
            .map((read) => read.text)
            .join(", ")}`,
        );
    }
    console.log(lines.join("\n"));
    return;
  }
  const audit = auditClaimExits(process.cwd(), {
    only,
    tie: options.untied !== true,
  });
  if (options.format === "json") {
    console.log(JSON.stringify(audit, null, 2));
    return;
  }
  const lines: string[] = [
    `${audit.requirements.length} requirements with implementing symbols (${audit.symbols.unresolved} of ${audit.symbols.implementing} symbols not walked)`,
  ];
  for (const report of audit.requirements) {
    if (report.exits === 0) continue;
    const done = Object.values(report.discharged).reduce((a, b) => a + b, 0);
    lines.push(
      `${report.requirement}: ${report.exits} exits, ${done} discharged (vacuous ${report.discharged.vacuous}, owned elsewhere ${report.discharged.owned_elsewhere}, claim condition ${report.discharged.claim_condition}), ${report.unaccounted} ${options.untied === true ? "unaccounted" : `tied, ${report.untied} untied`}`,
    );
    for (const row of report.rows
      .filter((r) => !r.discharge)
      .slice(0, EXITS_SHOWN)) {
      lines.push(
        `  #${row.rank} ${row.exitId} ${row.kind} ${row.file}:${row.line} ${row.predicate}`,
        `    reads: ${row.reads
          .slice(0, 8)
          .map((read) => read.text)
          .join(", ")}${row.reads.length > 8 ? ", ..." : ""}`,
      );
    }
  }
  console.log(lines.join("\n"));
}
