import Table from "cli-table3";
import { CARD_SUBJECTS_LEAD } from "../decision-search.js";

import { negativePathTitle } from "../negative-path-facts.js";
import { titleOfCardLine } from "../public/operations/discovery-executors.js";

const EMPTY_FIELDS: Readonly<Record<string, unknown>> = Object.freeze({});

export function renderDiscoveryTable(structured: unknown): string | null {
  if (!isFields(structured)) {
    return null;
  }

  const payload = structured;

  if (Array.isArray(payload.results)) {
    return renderSearchTable(payload);
  }

  if (
    typeof payload.branch === "string" &&
    typeof payload.syncState === "string"
  ) {
    return renderStatusTable(payload);
  }

  if (Array.isArray(payload.nodes) && Array.isArray(payload.edges)) {
    return renderGraphTable(payload);
  }

  if (Array.isArray(payload.rows) && isFields(payload.summary)) {
    return renderCoverageTable(payload);
  }

  if (Array.isArray(payload.rows)) {
    return renderGapsTable(payload);
  }

  return null;
}

function renderSearchTable(payload: Readonly<Record<string, unknown>>): string {
  // The dispatcher routes only payloads whose results are an array.
  const rows = payload.results as readonly unknown[];
  const analysis = fieldsFrom(payload.queryAnalysis);
  const isDecision =
    analysis.unit === "decision" ||
    rows.some((row) => typeof fieldsFrom(row).line === "string");
  const table = new Table({
    head: ["ID", "Type", "Title", "Score", "Reasons", "Snippet"],
    wordWrap: true,
    colWidths: [20, 10, 32, 8, 28, 44],
  });

  for (const row of rows) {
    const match = fieldsFrom(row);
    const entity = fieldsFrom(match.entity);
    const reasons = Array.isArray(match.reasons)
      ? match.reasons.join(", ")
      : "";
    // A negative-path fact's title states a situation that must not happen.
    // A card row leaves out the title its line spells out.
    const line = typeof match.line === "string" ? match.line : "";
    const spelledTitle =
      entity.title === undefined ? titleOfCardLine(line) : undefined;
    const shownTitle = stringifyCell(spelledTitle ?? entity.title);
    const title = isFields(match.negativePath)
      ? negativePathTitle(shownTitle)
      : shownTitle;
    const snippet = line !== "" ? line : stringifyCell(match.snippet);
    table.push([
      stringifyCell(entity.id),
      stringifyCell(entity.type),
      title,
      stringifyCell(match.score),
      reasons,
      snippet,
    ]);
  }

  const lines: string[] = [];
  if (isDecision) {
    if (analysis.weak === true) {
      lines.push(
        rows.length === 0
          ? "No matching decisions found in this workspace's scope."
          : "No strong match in this workspace's scope; showing nearest decisions (not confirmed to govern).",
      );
    }
    const answer = fieldsFrom(payload.answer);
    if (Array.isArray(answer.governing)) {
      const governingIds = answer.governing
        .map((entry) => fieldsFrom(entry).id)
        .filter((id): id is string => typeof id === "string" && id !== "");
      const label =
        analysis.ambiguous === true && governingIds.length > 0
          ? "Candidate requirements, not confirmed to govern"
          : "Governing";
      lines.push(
        `${label}: ${governingIds.join(", ") || "no current requirement among the cards"}.`,
      );
      for (const entry of answer.governing)
        lines.push(...governingLines(entry));
    }
    if (
      Array.isArray(analysis.uncoveredTerms) &&
      analysis.uncoveredTerms.length > 0
    ) {
      lines.push(
        `Not in any card: ${analysis.uncoveredTerms.map(String).join(", ")}.`,
      );
    }
    if (Array.isArray(payload.notes)) {
      lines.push(
        ...payload.notes
          .map(String)
          .filter((note) => note.startsWith(CARD_SUBJECTS_LEAD)),
      );
    }
    const hints = fieldsFrom(analysis.hints);
    if (Array.isArray(hints.items)) {
      const hintIds = hints.items
        .map((entry) => fieldsFrom(entry).id)
        .filter((id): id is string => typeof id === "string" && id !== "");
      if (hintIds.length > 0)
        lines.push(`Related by meaning: ${hintIds.join(", ")}.`);
    }
  }
  lines.push(`Search results: ${stringifyCell(payload.count)} total`);
  lines.push(table.toString());
  return lines.join("\n");
}

/**
 * What a governing requirement says and why, under the `Governing:` line,
 * with the marker that says when the text is cut and the call that shows it
 * whole; the JSON route carries the same fields.
 */
function governingLines(entry: unknown): string[] {
  const requirement = fieldsFrom(entry);
  const id = stringifyCell(requirement.id);
  const lines: string[] = [];
  if (typeof requirement.statement === "string")
    lines.push(`  ${id}: ${requirement.statement}`);
  if (typeof requirement.statementCut === "string")
    lines.push(`    (statement cut: ${requirement.statementCut})`);
  const why = fieldsFrom(requirement.why);
  if (typeof why.text === "string") lines.push(`    Why: ${why.text}`);
  else if (why.recorded === false)
    lines.push("    Why: no reason is recorded.");
  if (typeof why.cut === "string") lines.push(`    (reason cut: ${why.cut})`);
  return lines;
}

function renderStatusTable(payload: Readonly<Record<string, unknown>>): string {
  const table = new Table({
    head: ["Field", "Value"],
    colWidths: [18, 72],
    wordWrap: true,
  });

  table.push(
    ["Branch", stringifyCell(payload.branch)],
    ["Sync State", stringifyCell(payload.syncState)],
    ["Dirty", stringifyCell(payload.dirty)],
    ["Snapshot", stringifyCell(payload.snapshotId)],
    ["Synced At", stringifyCell(payload.syncedAt)],
    ["KB Path", stringifyCell(payload.kbPath)],
  );

  return table.toString();
}

function renderGapsTable(payload: Readonly<Record<string, unknown>>): string {
  // The dispatcher routes only payloads whose rows are an array.
  const rows = payload.rows as readonly unknown[];
  const table = new Table({
    head: ["ID", "Type", "Status", "Missing", "Present", "Source"],
    colWidths: [20, 10, 12, 24, 24, 40],
    wordWrap: true,
  });

  for (const row of rows) {
    const item = fieldsFrom(row);
    table.push([
      stringifyCell(item.id),
      stringifyCell(item.type),
      stringifyCell(item.status),
      joinCells(item.missingRelationships),
      joinCells(item.presentRelationships),
      stringifyCell(item.source),
    ]);
  }

  return [`Gap rows: ${stringifyCell(payload.count)}`, table.toString()].join(
    "\n",
  );
}

export function renderCoverageTable(
  payload: Readonly<Record<string, unknown>>,
): string {
  const summary = fieldsFrom(payload.summary);
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const summaryTable = new Table({
    head: ["Metric", "Value"],
    colWidths: [24, 16],
    wordWrap: true,
  });

  // Traceability counts (scenario/test links) and proof counts (receipt
  // evidence) use similar names, e.g. notApplicable vs proofNotApplicable:
  // group them so the two families read apart.
  // Link coverage judges only priority: must requirements; say so in the
  // heading rather than as a row.
  const mustOnly = summary.linkCoverageScope === "priority_must";
  const entries = Object.entries(summary).filter(
    ([key]) => key !== "linkCoverageScope",
  );
  const isProofKey = (key: string) =>
    key.startsWith("proof") ||
    key === "evidenceLevels" ||
    key === "evidenceFloors";
  const groups: [string, [string, unknown][]][] = [
    [
      mustOnly ? "Links (priority: must)" : "Traceability (links)",
      entries.filter(([key]) => !isProofKey(key)),
    ],
    ["Proof (evidence)", entries.filter(([key]) => isProofKey(key))],
  ];
  const grouped = groups.every(([, members]) => members.length > 0);
  for (const [label, members] of groups) {
    if (grouped) summaryTable.push([label, ""]);
    for (const [key, value] of members) {
      summaryTable.push([grouped ? `  ${key}` : key, summaryCell(value)]);
    }
  }

  const firstRow = firstFields(rows);
  const isRequirementCoverage =
    firstRow !== undefined && Object.hasOwn(firstRow, "scenarioCount");
  const table = isRequirementCoverage
    ? new Table({
        head: [
          "ID",
          "Status",
          "Priority",
          "Coverage",
          "Depth",
          "Proof",
          "Evidence",
          "Floor",
          "Scen",
          "Tests",
          "Symbols",
          "Structural gaps",
          "Proof gaps",
        ],
        colWidths: [20, 12, 12, 18, 36, 12, 12, 12, 8, 8, 10, 24, 36],
        wordWrap: true,
      })
    : new Table({
        head: ["ID", "Type", "Coverage", "Details", "Gaps"],
        colWidths: [20, 10, 18, 28, 28],
        wordWrap: true,
      });

  for (const row of rows) {
    const item = fieldsFrom(row);
    if (isRequirementCoverage) {
      table.push([
        stringifyCell(item.id),
        stringifyCell(item.status),
        stringifyCell(item.priority),
        stringifyCell(item.coverageStatus),
        stringifyCell(item.coverageDepth),
        stringifyCell(item.proofStatus),
        evidenceCell(item),
        floorCell(item),
        stringifyCell(item.scenarioCount),
        stringifyCell(item.testCount),
        stringifyCell(item.transitiveSymbolCount),
        joinCells(item.gaps),
        joinCells(item.proofGaps),
      ]);
    } else {
      table.push([
        stringifyCell(item.id),
        stringifyCell(item.traceabilityRole ?? item.type),
        stringifyCell(item.coverageStatus),
        `req=${stringifyCell(item.directRequirementCount)} covered=${stringifyCell(item.testCount)} executable=${stringifyCell(item.executableTestCount)} count=${stringifyCell(item.count)}`,
        joinCells(item.gaps),
      ]);
    }
  }

  const sections = [summaryTable.toString(), table.toString()];
  const repairPlan = fieldsFrom(payload.repairPlan);
  if (typeof repairPlan.version === "string") {
    sections.push(renderRepairPlanTable(repairPlan));
  }
  const legacyMigrationPlan = fieldsFrom(payload.legacyMigrationPlan);
  if (typeof legacyMigrationPlan.version === "string") {
    sections.push(renderLegacyMigrationPlanTable(legacyMigrationPlan));
  }
  return sections.join("\n\n");
}

function renderLegacyMigrationPlanTable(
  plan: Readonly<Record<string, unknown>>,
): string {
  const scope = fieldsFrom(plan.scope);
  const summary = fieldsFrom(plan.summary);
  const batches = Array.isArray(plan.batches) ? plan.batches : [];
  const summaryTable = new Table({
    head: ["Legacy migration preview", "Value"],
    colWidths: [28, 72],
    wordWrap: true,
  });
  summaryTable.push(
    ["Plan ID", stringifyCell(plan.planId)],
    ["Status", stringifyCell(plan.status)],
    ["Repair scope complete", stringifyCell(scope.repairPlanComplete)],
    ["Candidate requirements", stringifyCell(scope.candidateRequirements)],
    ["Selected requirements", stringifyCell(scope.selectedRequirements)],
    ["Next offset", stringifyCell(scope.nextOffset)],
    ["Propositions", stringifyCell(summary.propositionCount)],
    ["Unresolved", stringifyCell(summary.unresolvedPropositionCount)],
  );

  const batchTable = new Table({
    head: [
      "Requirement",
      "State",
      "Source binding",
      "Claims",
      "Predicate candidates",
      "Diagnostics",
    ],
    colWidths: [24, 18, 18, 10, 20, 46],
    wordWrap: true,
  });
  for (const rawBatch of batches) {
    const batch = fieldsFrom(rawBatch);
    const sourceBinding = fieldsFrom(batch.sourceBinding);
    const propositions = Array.isArray(batch.propositions)
      ? batch.propositions
      : [];
    const candidateCount = propositions.reduce((count, proposition) => {
      const candidates = fieldsFrom(proposition).predicateCandidates;
      return count + (Array.isArray(candidates) ? candidates.length : 0);
    }, 0);
    batchTable.push([
      stringifyCell(batch.requirementId),
      stringifyCell(batch.state),
      stringifyCell(sourceBinding.status),
      propositions.length,
      candidateCount,
      joinCells(batch.diagnostics),
    ]);
  }
  return [summaryTable.toString(), batchTable.toString()].join("\n\n");
}

function renderRepairPlanTable(
  repairPlan: Readonly<Record<string, unknown>>,
): string {
  const scope = fieldsFrom(repairPlan.scope);
  const summary = fieldsFrom(repairPlan.summary);
  const batches = Array.isArray(repairPlan.batches) ? repairPlan.batches : [];
  const displayedBatches = batches.slice(0, 25);
  const summaryTable = new Table({
    head: ["Repair plan", "Value"],
    colWidths: [24, 72],
    wordWrap: true,
  });
  summaryTable.push(
    ["Plan ID", stringifyCell(repairPlan.planId)],
    ["Status", stringifyCell(repairPlan.status)],
    ["Complete scope", stringifyCell(scope.complete)],
    ["Requirements", stringifyCell(summary.requirementCount)],
    ["Repairs", stringifyCell(summary.repairCount)],
    ["Batches", stringifyCell(summary.batchCount)],
  );

  const batchTable = new Table({
    head: ["Order", "Requirement", "Phase", "State", "Depends on", "Gaps"],
    colWidths: [8, 24, 24, 10, 28, 32],
    wordWrap: true,
  });
  for (const rawBatch of displayedBatches) {
    const batch = fieldsFrom(rawBatch);
    batchTable.push([
      stringifyCell(batch.order),
      stringifyCell(batch.requirementId),
      stringifyCell(batch.phase),
      stringifyCell(batch.state),
      joinCells(batch.dependsOn),
      joinCells(
        Array.isArray(batch.repairs)
          ? batch.repairs.map((repair) => fieldsFrom(repair).gap)
          : [],
      ),
    ]);
  }

  const suffix =
    displayedBatches.length < batches.length
      ? `\nShowing ${displayedBatches.length} of ${batches.length} repair batches; use --format json for the complete plan.`
      : "";
  return [summaryTable.toString(), batchTable.toString()].join("\n\n") + suffix;
}

function renderGraphTable(payload: Readonly<Record<string, unknown>>): string {
  // The dispatcher routes only payloads whose nodes and edges are arrays.
  const nodes = payload.nodes as readonly unknown[];
  const edges = payload.edges as readonly unknown[];

  const nodeTable = new Table({
    head: ["Node ID", "Type", "Title", "Status"],
    colWidths: [22, 10, 36, 12],
    wordWrap: true,
  });
  for (const row of nodes) {
    const item = fieldsFrom(row);
    nodeTable.push([
      stringifyCell(item.id),
      stringifyCell(item.type),
      stringifyCell(item.title),
      stringifyCell(item.status),
    ]);
  }

  const edgeTable = new Table({
    head: ["Relationship", "From", "To"],
    colWidths: [18, 22, 22],
    wordWrap: true,
  });
  for (const row of edges) {
    const item = fieldsFrom(row);
    edgeTable.push([
      stringifyCell(item.type),
      stringifyCell(item.from),
      stringifyCell(item.to),
    ]);
  }

  return [
    `Nodes: ${nodes.length}  Edges: ${edges.length}  Truncated: ${stringifyCell(payload.truncated)}`,
    nodeTable.toString(),
    edgeTable.toString(),
  ].join("\n\n");
}

function isFields(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object";
}

function fieldsFrom(value: unknown): Readonly<Record<string, unknown>> {
  return isFields(value) ? value : EMPTY_FIELDS;
}

function firstFields(
  values: readonly unknown[],
): Readonly<Record<string, unknown>> | undefined {
  const first = values[0];
  return isFields(first) ? first : undefined;
}

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  return String(value);
}

// The evidence level, with how many applicable claims a certificate proves.
function evidenceCell(item: Record<string, unknown>): string {
  const level = stringifyCell(item.evidenceLevel);
  const summary = item.claimSummary;
  if (!isFields(summary)) return level;
  const { applicable, proved } = summary;
  if (typeof applicable !== "number" || applicable === 0) return level;
  return `${level}\n${typeof proved === "number" ? proved : 0}/${applicable} claims proved`;
}

// The evidence floor and whether the level reaches it; empty without a floor.
function floorCell(item: Record<string, unknown>): string {
  const floor = item.evidenceFloor;
  if (!isFields(floor)) return "";
  const { required, status } = floor;
  if (typeof required !== "string" || required === "unverified") return "";
  return typeof status === "string"
    ? `${required} ${status.replaceAll("_", " ")}`
    : required;
}

// A nested summary count, such as evidenceLevels, reads as key=value pairs.
function summaryCell(value: unknown): string {
  if (isFields(value) && !Array.isArray(value)) {
    return Object.entries(value)
      .map(([key, count]) => `${key}=${stringifyCell(count)}`)
      .join(" ");
  }
  return stringifyCell(value);
}

function joinCells(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) {
    return "-";
  }
  return value.map((item) => stringifyCell(item)).join(", ");
}
