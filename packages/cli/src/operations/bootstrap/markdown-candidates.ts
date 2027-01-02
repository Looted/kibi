import path from "node:path";

import { buildStrictWriteSet } from "../../utils/strict-modeling.js";
import {
  asImportedRule,
  bootstrapProvenance,
  confidenceBand,
  provenanceBody,
  provenanceRequirementBody,
  slug,
  strictPlan,
  upsert,
  withDocumentBody,
} from "./candidate-helpers.js";
import {
  credentialContextLines,
  looksLikeCredentialText,
} from "./credential-screen.js";
import {
  type SubjectKeyRegistry,
  claimFor,
  normalizeClaimStatement,
  planSubjectKey,
} from "./requirement-claims.js";
import type {
  BootstrapEvidence,
  Candidate,
  SourceOnlySignal,
} from "./types.js";

export type CandidateBuildResult = {
  readonly candidates: readonly Candidate[];
  readonly sourceOnlySignals: readonly SourceOnlySignal[];
  readonly diagnostics: readonly string[];
  readonly suppressed: readonly Readonly<Record<string, unknown>>[];
};

function headingSignals(
  heading: string,
  sourcePath: string,
  textRef: string,
  minConfidence: number,
): SourceOnlySignal[] {
  const result: SourceOnlySignal[] = [];
  for (const [kind, pattern, confidence] of [
    ["req", /\brequirements?\b/i, 0.84],
    ["scenario", /\bscenarios?\b/i, 0.83],
    ["test", /\b(tests?|verification)\b/i, 0.82],
  ] as const) {
    if (pattern.test(heading) && confidence >= minConfidence) {
      result.push({
        kind,
        title: `Author ${kind === "req" ? "requirements" : `${kind}s`} from ${heading}`,
        sourcePath,
        confidence,
        evidence: [`generic_heading:${textRef}`],
      });
    }
  }
  return result;
}

function genericHeadingCandidate(
  item: BootstrapEvidence,
  relativePath: string,
  heading: string,
  line: number,
  existingIds: ReadonlySet<string>,
  minConfidence: number,
): Candidate | null {
  const type = /\badr\b|architectur.*decision/i.test(heading)
    ? "adr"
    : /\b(observations?|facts?|notes?)\b/i.test(heading)
      ? "fact"
      : null;
  if (!type) return null;
  const confidence = type === "adr" ? 0.9 : 0.8;
  if (confidence < minConfidence) return null;
  const id =
    `${type === "adr" ? "ADR" : "FACT"}-GEN-${slug(heading, 60) || slug(path.basename(relativePath))}`.toUpperCase();
  if (existingIds.has(id)) return null;
  const entity = {
    type,
    id,
    title: heading,
    status: type === "adr" ? "proposed" : "active",
    ...(type === "fact" ? { fact_kind: "observation" } : {}),
    source: `bootstrap:generic:${relativePath}`,
    text_ref: `${relativePath}#L${line}`,
  };
  return {
    candidateId: `gen:${relativePath}:${type}:${slug(heading)}`,
    entityType: type,
    title: heading,
    sourceKind: "generic_markdown",
    sourcePath: item.absolutePath ?? relativePath,
    confidence,
    // A heading candidate is never high: an ADR (0.9) and a fact (0.8) both
    // fall short of the 0.95 a heading needs to read as high.
    confidenceBand: "medium",
    evidence: [`generic_heading:${relativePath}#L${line}`],
    relationships: [],
    applyPlan: [
      withDocumentBody(
        upsert(entity),
        provenanceBody(
          heading,
          bootstrapProvenance(
            "generic markdown",
            `${relativePath} line ${line}`,
            confidence,
          ),
        ),
      ),
    ],
  };
}

/** File and directory names that say what a document is, not what it covers. */
const GENERIC_DOCUMENT_NAMES = new Set([
  "readme",
  "index",
  "overview",
  "requirements",
  "requirement",
  "spec",
  "specs",
  "specification",
  "notes",
  "changelog",
  "contributing",
  "agents",
  "claude",
  "todo",
  "docs",
  "doc",
  "documentation",
  "src",
  "packages",
  "github",
]);

/**
 * The component a repository document covers, from its file name or, for a
 * generic name such as README.md, its directory (packages/recorder/README.md
 * covers recorder). A root README names no component.
 */
export function markdownComponentHint(
  relativePath: string,
): string | undefined {
  // An empty segment ("a//b") starts with no letter, so it is skipped below.
  const segments = relativePath.split(/[\\/]/);
  const stem = (segments.pop() as string).replace(/\.[^.]*$/, "");
  for (const name of [stem, ...segments.reverse()]) {
    const normalized = name.toLowerCase().replace(/^[._-]+/, "");
    if (!/^[a-z]/.test(normalized)) continue;
    if (GENERIC_DOCUMENT_NAMES.has(normalized)) continue;
    return normalized;
  }
  return undefined;
}

function requirementCandidate(
  item: BootstrapEvidence,
  relativePath: string,
  statement: string,
  line: number,
  heading: string | undefined,
  headingLine: number,
  existingIds: ReadonlySet<string>,
  minConfidence: number,
  subjectKeys: SubjectKeyRegistry | undefined,
  diagnostics: string[],
): Candidate | null {
  const base = /\bshall\b/i.test(statement)
    ? 0.86
    : /\bmust\b/i.test(statement)
      ? 0.84
      : 0.78;
  const confidence = Math.min(
    0.95,
    base +
      (heading &&
      /requirements?|constraints?|polic(?:y|ies)|rules?/i.test(heading)
        ? 0.08
        : 0),
  );
  if (confidence < minConfidence) return null;
  const claim = claimFor(
    statement,
    relativePath,
    confidence,
    `${relativePath}#L${line}`,
  );
  if (!claim) return null;
  const planned = planSubjectKey(
    claim.subjectKey,
    claim.propertyKey,
    markdownComponentHint(relativePath),
    subjectKeys,
    `${relativePath}#L${line}`,
  );
  const subjectKey = planned.resolution;
  // Reported by the caller as an extraction failure with this reason,
  // instead of writing a subject key outside component.aspect[.sub].
  if (!subjectKey.ok)
    throw new Error(
      `${subjectKey.reason}; author it with kb_model and a component.aspect subjectKey`,
    );
  const writeSet = buildStrictWriteSet({
    claim: { ...claim, subjectKey: subjectKey.subjectKey },
    statement,
  });
  if (!writeSet.isStrict) return null;
  diagnostics.push(...planned.diagnostics);
  return {
    candidateId: `norm:${writeSet.req.id.toLowerCase()}`,
    entityType: "req",
    title: statement,
    sourceKind: "generic_markdown",
    sourcePath: item.absolutePath ?? relativePath,
    confidence,
    confidenceBand: confidenceBand(confidence),
    evidence: [
      `normative_statement:${relativePath}#L${line}`,
      ...(heading ? [`generic_heading:${relativePath}#L${headingLine}`] : []),
    ],
    relationships: writeSet.relationships.map(({ type, from, to }) => ({
      type,
      from,
      to,
    })),
    applyPlan: strictPlan(writeSet, statement).map((step) =>
      step.type === "req"
        ? withDocumentBody(
            asImportedRule(step, `${relativePath}#L${line}`),
            provenanceRequirementBody(
              statement,
              bootstrapProvenance(
                "generic markdown",
                `${relativePath} line ${line}${heading ? ` under the heading "${heading}"` : ""}`,
                confidence,
              ),
              `${relativePath}#L${line}`,
            ),
          )
        : step,
    ),
  };
}

/**
 * What the plan says about a line it must not copy: a follow-up for the agent,
 * a diagnostic and a suppression row, each naming the line by location only.
 */
export function withheldLine(location: string): {
  readonly signal: SourceOnlySignal;
  readonly diagnostic: string;
  readonly suppressed: Readonly<Record<string, unknown>>;
} {
  return {
    signal: {
      kind: "req",
      title: `Author requirement from the withheld line at ${location}`,
      sourcePath: location,
      confidence: 0.8,
      evidence: [`withheld_line:${location}`],
      reason: "credential_like",
    },
    diagnostic: `Requirement needs authoring at ${location}: withheld (credential_like). Read the line there and record the rule without writing the credential value.`,
    suppressed: {
      candidateId: "",
      sourcePath: location,
      entityType: "",
      reason: "credential_like",
    },
  };
}

export function markdownCandidates(
  item: BootstrapEvidence,
  existingIds: ReadonlySet<string>,
  minConfidence: number,
  subjectKeys?: SubjectKeyRegistry,
): CandidateBuildResult {
  const candidates: Candidate[] = [];
  const sourceOnlySignals: SourceOnlySignal[] = [];
  const diagnostics: string[] = [];
  const suppressed: Readonly<Record<string, unknown>>[] = [];
  const relativePath = item.relativePath ?? item.label;
  // Names the line without repeating it, so it can be read in the document.
  const withhold = (line: number): void => {
    const withheld = withheldLine(`${relativePath}#L${line}`);
    sourceOnlySignals.push(withheld.signal);
    diagnostics.push(withheld.diagnostic);
    suppressed.push(withheld.suppressed);
  };
  let heading: string | undefined;
  let headingLine = 0;
  let fenced = false;
  let inKibiManaged = false;
  // rationale: placeholder text has no heading, fence or modal verb, so it
  // reads like a document without content.
  // Stryker disable next-line StringLiteral
  const content = item.content ?? "";
  const lines = content.split(/\r?\n/);
  const heldLines = credentialContextLines(lines);
  for (const [index, line] of lines.entries()) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (/<!--\s*BEGIN kibi-managed\b/i.test(line)) {
      inKibiManaged = true;
      continue;
    }
    if (inKibiManaged) {
      if (/<!--\s*END kibi-managed\b/i.test(line)) inKibiManaged = false;
      continue;
    }
    const match = line.match(/^\s*#+\s*(.+)/);
    if (match?.[1]) {
      const text = match[1].trim();
      headingLine = index + 1;
      if (heldLines.has(index) || looksLikeCredentialText(text)) {
        heading = undefined;
        withhold(headingLine);
        continue;
      }
      heading = text;
      const candidate = genericHeadingCandidate(
        item,
        relativePath,
        heading,
        headingLine,
        existingIds,
        minConfidence,
      );
      if (candidate) candidates.push(candidate);
      sourceOnlySignals.push(
        ...headingSignals(
          heading,
          item.absolutePath ?? relativePath,
          `${relativePath}#L${headingLine}`,
          minConfidence,
        ),
      );
      continue;
    }
    const statement = normalizeClaimStatement(line);
    if (!statement || !/\b(must|shall|should)\b/i.test(statement)) continue;
    if (heldLines.has(index) || looksLikeCredentialText(statement)) {
      withhold(index + 1);
      continue;
    }
    try {
      const candidate = requirementCandidate(
        item,
        relativePath,
        statement,
        index + 1,
        heading,
        headingLine,
        existingIds,
        minConfidence,
        subjectKeys,
        diagnostics,
      );
      if (candidate) {
        if (
          !candidate.applyPlan.some(
            (payload) =>
              payload.type === "req" && existingIds.has(String(payload.id)),
          )
        )
          candidates.push(candidate);
      } else {
        diagnostics.push(
          `Requirement needs authoring at ${relativePath}#L${index + 1}: ${statement}`,
        );
        sourceOnlySignals.push({
          kind: "req",
          title: `Author requirement: ${statement}`,
          sourcePath: `${relativePath}#L${index + 1}`,
          confidence: 0.8,
          evidence: [`normative_statement:${relativePath}#L${index + 1}`],
        });
      }
    } catch (error) {
      diagnostics.push(
        `Requirement extraction failed at ${relativePath}#L${index + 1}: ${error instanceof Error ? error.message : String(error)}`,
      );
      sourceOnlySignals.push({
        kind: "req",
        title: `Review requirement: ${statement}`,
        sourcePath: `${relativePath}#L${index + 1}`,
        confidence: 0.8,
        evidence: [`normative_statement:${relativePath}#L${index + 1}`],
      });
    }
  }
  return { candidates, sourceOnlySignals, diagnostics, suppressed };
}
