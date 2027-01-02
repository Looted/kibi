import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
} from "@getkibi/plugin-sdk";
import {
  type ExtractedEntity,
  extractFromMarkdownString,
} from "../../extractors/markdown.js";
import {
  type ProviderNotConsulted,
  providersNotRun,
} from "../../plugins/provider-consultation.js";
import {
  type HeldFact,
  type StrictWriteSet,
  buildStrictWriteSet,
  claimIds,
} from "../../public/check-types.js";
import { readAuthoredEntity } from "../../public/operations/entity-context.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { deriveTitle } from "../../utils/derive-title.js";
import { firstSentence } from "../../utils/first-sentence.js";
import { readKbManifestStatus } from "../../utils/kb-manifest.js";
import {
  factSourcePath,
  isConventionalSubjectKey,
  normalizeSubjectKey,
} from "../../utils/strict-modeling.js";
import { RECORD_DEPS } from "../mutation/record-execute.js";
import { freeRecordId, statementKey } from "../mutation/record.js";
import {
  modeledClaimRole,
  normalizeSemanticClause,
  semanticClaimKey,
} from "../semantic-advisor/clauses.js";
import { detectConditionalRule } from "../semantic-advisor/conditional-rules.js";
import { advisorPropositionRole } from "../semantic-advisor/proposition-role.js";
import { semanticSourceHash } from "../semantic-advisor/shared.js";
import { buildLogicApplyPlan } from "./logic-modeling.js";
import {
  strictWriteSetToApplyPlan,
  writeSetPrimaryEntityId,
} from "./requirement-applyplan.js";
import {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
} from "./requirement-modeler.js";
import type {
  ModelRequirementArgs,
  ModelRequirementResult,
} from "./requirement-types.js";
import {
  normalizeOptionalString,
  normalizeSourceFiles,
} from "./requirement-utils.js";
import {
  type VocabularyAlignmentOutcome,
  alignRequirementVocabulary,
  inferPropertyValueDimension,
} from "./vocabulary-alignment.js";

export type {
  ModelRequirementArgs,
  ModelRequirementResult,
} from "./requirement-types.js";

type ExtractedClaim = ReturnType<typeof extractRequirementClaim>;

type AlignedWriteSet = Readonly<{
  writeSet: StrictWriteSet;
  outcome: Omit<VocabularyAlignmentOutcome, "notConsulted"> | null;
  warnings: ReadonlyArray<{
    kind: string;
    message: string;
    nextAction: string;
  }>;
  reviewPlan: Array<Record<string, unknown>>;
  adjustPlan: (
    plan: Array<Record<string, unknown>>,
  ) => Array<Record<string, unknown>>;
  notConsulted: readonly ProviderNotConsulted[];
}>;

const NEW_SUBJECT_REVIEW_SCORE = 0.3;

function withoutBody<T extends { body?: string }>(spec: T): Omit<T, "body"> {
  const { body: _body, ...rest } = spec;
  return rest;
}

// The write set describes the existing subject fact, so its id and its source
// both name that fact; the minted fact (and its file) is never created.
export function reuseExistingSubject(
  writeSet: StrictWriteSet,
  existingFactId: string,
): { writeSet: StrictWriteSet; replacedSubjectId: string | null } {
  if (!writeSet.isStrict) return { writeSet, replacedSubjectId: null };
  const replacedSubjectId = writeSet.subjectFact.id;
  return {
    replacedSubjectId,
    writeSet: {
      ...writeSet,
      // The existing fact keeps its own body; the minted one is never written.
      subjectFact: {
        ...withoutBody(writeSet.subjectFact),
        id: existingFactId,
        properties: {
          ...writeSet.subjectFact.properties,
          id: existingFactId,
          source: factSourcePath(existingFactId),
        },
      },
      relationships: writeSet.relationships.map((relationship) =>
        relationship.type === "constrains"
          ? { ...relationship, to: existingFactId }
          : relationship,
      ),
    },
  };
}

function possibleDuplicateObservation(
  claimKey: string,
  statement: string,
  source: string,
  candidates: VocabularyAlignmentOutcome["redundancyCandidates"],
): Record<string, unknown> {
  // A semantic claim key always starts with CLAIM-.
  const id = `FACT-OBS-POSSIBLE-DUPLICATE-${claimKey.slice("CLAIM-".length)}`;
  return {
    type: "fact",
    id,
    properties: {
      id,
      title: `Possible duplicate: ${statement}`,
      status: "active",
      source,
      fact_kind: "observation",
      tags: ["review:possible-duplicate", "vocabulary-alignment"],
    },
    relationships: candidates.map((candidate) => ({
      type: "relates_to",
      from: id,
      to: candidate.factId,
    })),
  };
}

/** Configured alignment providers of an operation path that skips alignment. */
async function alignmentNotRun(
  context: OperationContext | undefined,
  cause: string,
): Promise<ProviderNotConsulted[]> {
  const detail = `${cause}, so alignment did not run.`;
  return [
    ...(await providersNotRun(
      context?.ensurePlugins,
      VOCABULARY_ALIGNMENT_CAPABILITY_ID,
      detail,
    )),
    ...(await providersNotRun(
      context?.ensurePlugins,
      PROPERTY_ALIGNMENT_CAPABILITY_ID,
      detail,
    )),
  ];
}

/**
 * The statement the authored requirement at `id` states: undefined without a
 * file, "" for a file that does not parse, which still holds its id.
 */
/** Reads the authored facts of the workspace, to keep the ids they hold. */
function heldFacts(workspaceRoot: string): HeldFact {
  return (id) => {
    const relative = factSourcePath(id);
    const file = path.join(workspaceRoot, relative);
    if (!existsSync(file)) return undefined;
    const entity = readAuthoredEntity(readFileSync(file, "utf8"), relative);
    return entity === null ? undefined : { ...entity.data, body: entity.body };
  };
}

function authoredStatement(
  workspaceRoot: string,
  id: string,
): string | undefined {
  const file = path.join(workspaceRoot, ".kb", "requirements", `${id}.md`);
  if (!existsSync(file)) return undefined;
  try {
    const { entity } = extractFromMarkdownString(
      readFileSync(file, "utf8"),
      // rationale: the path only names the file in a parse error, which is caught below.
      // Stryker disable next-line StringLiteral
      `.kb/requirements/${id}.md`,
    );
    return String(entity.semantic_text ?? entity.title);
  } catch {
    // rationale: any text no statement equals keeps the id taken.
    // Stryker disable next-line StringLiteral
    return "";
  }
}

/**
 * The id of a requirement the caller named none for: a readable one from the
 * statement's title words, as kb_record derives it. A requirement already
 * authored for the same statement, under its readable id or the hashed id
 * earlier releases minted, keeps its id, so modeling it again updates it.
 */
async function derivedRequirementId(
  context: OperationContext | undefined,
  workspaceRoot: string,
  statement: string,
  hashedId: string,
): Promise<string> {
  if (authoredStatement(workspaceRoot, hashedId) !== undefined) return hashedId;
  const key = statementKey(statement);
  const taken = context?.prolog
    ? RECORD_DEPS.exists({ ...context, workspaceRoot })
    : undefined;
  return freeRecordId(deriveTitle(statement), async (id) => {
    const stated = authoredStatement(workspaceRoot, id);
    if (stated !== undefined) return statementKey(stated) !== key;
    return taken !== undefined && (await taken(id));
  });
}

/**
 * Add the providers that gave no answer to a modeling result: always as
 * structured entries and one text line each, and as warnings when a provider
 * the user can repair failed.
 */
function withNotConsulted(
  result: ModelRequirementResult,
  notConsulted: readonly ProviderNotConsulted[],
): ModelRequirementResult {
  const warnings = notConsulted.flatMap((item) => {
    if (item.reason === "missing_secret") {
      // A missing_secret entry always lists its secrets.
      const names = (item.secrets as readonly string[]).join(", ");
      return [
        {
          kind: "provider_not_consulted",
          message: item.message,
          nextAction: `Set ${names} in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.`,
        },
      ];
    }
    if (item.reason === "provider_error") {
      return [
        {
          kind: "provider_not_consulted",
          message: item.message,
          nextAction:
            "Check the provider's key, quota and network (kibi doctor shows its setup), then call again.",
        },
      ];
    }
    return [];
  });
  return {
    ...result,
    content: result.content.map((part) => ({
      ...part,
      text: [part.text, ...notConsulted.map((item) => item.message)].join("\n"),
    })),
    structuredContent: {
      ...result.structuredContent,
      warnings: [...result.structuredContent.warnings, ...warnings],
      notConsulted,
    },
  };
}

/**
 * Resolve the clause subject against the existing KB vocabulary. A heuristic
 * subject converges onto the chosen existing subject; an explicitly provided
 * subject is kept (the caller owns it) but reuses the existing subject fact
 * when the keys match. Otherwise the plan explicitly declares a new subject.
 */
async function applyVocabularyAlignment(
  context: OperationContext | undefined,
  extracted: ExtractedClaim,
  claimKey: string,
  requirementId: string | undefined,
  heldFact: HeldFact,
): Promise<AlignedWriteSet> {
  // rationale: buildStrictWriteSet reads an undefined requirementId as absent.
  // Stryker disable next-line ConditionalExpression
  const target = requirementId === undefined ? {} : { requirementId };
  const initial = buildStrictWriteSet({
    heldFact,
    claim: extracted.claim,
    statement: extracted.statement,
    ...target,
  });
  const unchanged: AlignedWriteSet = {
    writeSet: initial,
    outcome: null,
    warnings: [],
    // rationale: the review plan is only reported beside an outcome, and this has none.
    // Stryker disable next-line ArrayDeclaration
    reviewPlan: [],
    adjustPlan: (plan) => plan,
    notConsulted: [],
  };
  if (!context?.prolog || !initial.isStrict) {
    return {
      ...unchanged,
      notConsulted: await alignmentNotRun(
        context,
        initial.isStrict
          ? "no Prolog engine was available"
          : "the claim stayed below the strict threshold",
      ),
    };
  }

  const proposedSubjectKey = normalizeSubjectKey(extracted.claim.subjectKey);
  const initialPropProps = initial.propertyFact.properties;
  const alignment = await alignRequirementVocabulary(context, {
    claimKey,
    statement: extracted.statement,
    proposedSubjectKey,
    proposedPropertyKey: extracted.claim.propertyKey,
    valueDimension: inferPropertyValueDimension(
      initialPropProps.unit as string | undefined,
      initialPropProps.value_type as string | undefined,
    ),
  });
  if (alignment === null) return unchanged;
  const { notConsulted = [], ...outcome } = alignment;

  const warnings: Array<{ kind: string; message: string; nextAction: string }> =
    [];
  let writeSet: StrictWriteSet = initial;
  // The existing subject fact a reused subject links; its step is dropped.
  let reusedFactId: string | null = null;
  const subject = outcome.subject;
  if (subject.decision === "reuse_existing" && subject.existingFactId) {
    const followsVocabulary =
      extracted.extractionMode !== "provided" ||
      proposedSubjectKey === subject.subjectKey;
    if (followsVocabulary) {
      const alignedPropertyKey =
        outcome.property?.decision === "reuse_existing"
          ? outcome.property.propertyKey
          : extracted.claim.propertyKey;
      const rebuilt = buildStrictWriteSet({
        heldFact,
        claim: {
          ...extracted.claim,
          subjectKey: subject.subjectKey,
          propertyKey: alignedPropertyKey,
        },
        statement: extracted.statement,
        ...target,
      });
      ({ writeSet } = reuseExistingSubject(rebuilt, subject.existingFactId));
      reusedFactId = subject.existingFactId;
    } else {
      warnings.push({
        kind: "subject_reuse_review",
        message: `Provided subjectKey ${proposedSubjectKey} is new, but existing subject ${subject.subjectKey} (${subject.existingFactId}) matches this clause.`,
        nextAction: `Reuse subjectKey ${subject.subjectKey} so this requirement can be compared with the others on that subject, or keep ${proposedSubjectKey} if it is genuinely a different component.`,
      });
    }
  } else {
    if (!isConventionalSubjectKey(subject.subjectKey)) {
      warnings.push({
        kind: "subject_key_shape_review",
        message: `New subject key ${subject.subjectKey} does not follow the component.aspect[.sub] convention checked by subject-key-shape.`,
        nextAction:
          "Pass subjectKey as a dotted key with lowercase snake segments (for example cli.gc) so later requirements about the same component can reuse it.",
      });
    }
    const nearest = subject.candidates[0];
    if (nearest && nearest.score >= NEW_SUBJECT_REVIEW_SCORE) {
      warnings.push({
        kind: "new_subject_declared",
        message: `Declaring new subject ${subject.subjectKey}; nearest existing subject is ${nearest.subjectKey} (score ${nearest.score}).`,
        nextAction:
          "Confirm the new subject is a different component, or pass subjectKey set to the existing subject to reuse it.",
      });
    }
  }

  const reviewPlan =
    outcome.redundancyCandidates.length > 0
      ? [
          possibleDuplicateObservation(
            claimKey,
            extracted.statement,
            extracted.source,
            outcome.redundancyCandidates,
          ),
        ]
      : [];
  if (outcome.redundancyCandidates.length > 0) {
    warnings.push({
      kind: "possible_duplicate",
      message: `This clause may restate existing claim(s) ${outcome.redundancyCandidates
        .map((candidate) => candidate.factId)
        .join(", ")} on ${subject.subjectKey}.`,
      nextAction:
        "Review the candidates: reuse the existing fact, supersede or restate the existing requirement, or record the returned review:possible-duplicate observation. This is advice, not a check verdict.",
    });
  }

  const declaredNew = subject.decision === "declare_new";
  return {
    writeSet,
    outcome,
    warnings,
    notConsulted,
    reviewPlan,
    adjustPlan: (plan) =>
      plan
        .filter((step) => step.id !== reusedFactId)
        .map((step) => {
          // Only a subject fact has fact_kind subject, and it carries tags.
          const properties = stepProperties(step);
          if (!declaredNew || properties.fact_kind !== "subject") return step;
          return {
            ...step,
            properties: {
              ...properties,
              tags: [
                ...(properties.tags as unknown[]),
                "vocabulary:new-subject",
              ],
            },
          };
        }),
  };
}
export {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
  strictWriteSetToApplyPlan,
  writeSetPrimaryEntityId,
};

// covered_by TEST-kibi-logical-requirement-coverage
export function annotateModelRequirementStep(
  step: Record<string, unknown>,
  context: {
    claimKey: string;
    statement: string;
    logicClaims: string[];
  },
): Record<string, unknown> {
  // Spreading null adds nothing, so only a non-object is dropped.
  const properties = (
    typeof step.properties === "object" ? step.properties : {}
  ) as Record<string, unknown>;
  if (step.type === "fact") {
    return {
      ...step,
      properties: {
        ...properties,
        claim_key: context.claimKey,
        claim_text: context.statement,
      },
    };
  }
  if (step.type === "req") {
    const claimText = context.statement.trim();
    const normalizedClaimText = normalizeSemanticClause(claimText);
    return {
      ...step,
      properties: {
        ...properties,
        semantic_text: claimText,
        logic_claims: context.logicClaims,
        semantic_clauses: [claimText],
        semantic_inventory_version: "kibi.semantic-inventory.v1",
        semantic_source_field: "semantic_text",
        semantic_source_hash: semanticSourceHash(claimText),
        semantic_inventory: [
          {
            claim_key: context.claimKey,
            claim_text: normalizedClaimText,
            role:
              advisorPropositionRole(claimText, context.claimKey, [
                claimText,
              ]) ?? modeledClaimRole(claimText),
            status: "modeled",
            span: {
              start: 0,
              end: Buffer.byteLength(normalizedClaimText),
            },
          },
        ],
      },
    };
  }
  return step;
}

type ModeledStatement = ExtractedClaim & {
  statement: string;
  source: string;
  sourceFiles: string[];
};

// Every step a write set or logic plan produces carries a properties object.
function stepProperties(
  step: Record<string, unknown>,
): Record<string, unknown> {
  return step.properties as Record<string, unknown>;
}

function unresolvedObservationStep(
  step: Record<string, unknown>,
): Record<string, unknown> {
  // A below-threshold write set plans only its observation fact, which
  // carries tags.
  const properties = stepProperties(step);
  return {
    ...step,
    properties: {
      ...properties,
      tags: Array.from(
        new Set([...(properties.tags as unknown[]), "review:ontology-gap"]),
      ),
    },
  };
}

// The advisor decides each proposition's role, and proposition-complete
// ingestion compares the persisted inventory with it. A rule modality alone
// would call "X must not happen unless C" normative where the advisor reads an
// exception, so the role comes from the advisor's own clause analysis.
function withAdvisorRoles(
  plan: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return plan.map((step) => {
    if (step.type !== "req") return step;
    const properties = stepProperties(step);
    const semanticText = properties.semantic_text;
    const inventory = properties.semantic_inventory;
    if (typeof semanticText !== "string" || !Array.isArray(inventory))
      return step;
    return {
      ...step,
      properties: {
        ...properties,
        semantic_inventory: inventory.map((entry: unknown) => {
          // A row without a claim_key names no clause, so it gets no role.
          const role = advisorPropositionRole(
            semanticText,
            String((Object(entry) as Record<string, unknown>).claim_key),
          );
          return role === null
            ? entry
            : { ...(entry as Record<string, unknown>), role };
        }),
      },
    };
  });
}

async function logicModelResult(
  args: ModelRequirementArgs,
  extracted: ModeledStatement,
  logic: NonNullable<ModelRequirementArgs["logic"]>,
  workspaceRoot: string,
  confidence: number,
): Promise<ModelRequirementResult> {
  const logicPlan = buildLogicApplyPlan({
    text: args.text,
    logic,
    source: extracted.source,
    ...(typeof args.requirementId === "string"
      ? { requirementId: args.requirementId }
      : {}),
    ...(args.existingLogicClaims !== undefined
      ? { existingLogicClaims: args.existingLogicClaims }
      : {}),
    ...(args.claimKey !== undefined ? { claimKey: args.claimKey } : {}),
    ...(args.claimText !== undefined ? { claimText: args.claimText } : {}),
  });
  const applyPlan = preserveExistingRequirementStep(
    withAdvisorRoles(logicPlan.applyPlan),
    workspaceRoot,
    normalizeOptionalString(args.requirementId),
  );
  const fallbackWriteSet = buildStrictWriteSet({
    heldFact: heldFacts(workspaceRoot),
    claim: extracted.claim,
    statement: extracted.statement,
  });
  const migrationWarning = await getWorkspaceMigrationWarning(workspaceRoot);
  const structuredContent = {
    statement: extracted.statement,
    claimKey: logicPlan.claimKey,
    logicClaims: Array.from(
      new Set([...(args.existingLogicClaims ?? []), logicPlan.claimKey]),
    ),
    source: extracted.source,
    sourceFiles: extracted.sourceFiles,
    claim: extracted.claim,
    writeSet: fallbackWriteSet,
    applyPlan,
    isStrict: false,
    confidence,
    extractionMode: extracted.extractionMode,
    extractionWarnings: extracted.extractionWarnings,
    warnings: [],
    migrationWarning,
    logic: {
      semanticKey: logicPlan.semanticKey,
      claimKey: logicPlan.claimKey,
      claimText: logicPlan.claimText,
      renderedProlog: logicPlan.renderedProlog,
      normalized: logicPlan.normalized,
    },
  };
  return {
    content: [
      {
        type: "text",
        text: `Modeled typed kibi.logic.v1 rule ${logicPlan.semanticKey}; apply the returned schema, rule, and requirement steps sequentially.`,
      },
    ],
    structuredContent,
    applyPlan,
    writeSet: fallbackWriteSet,
    migrationWarning,
  };
}

// A recognised conditional clause that cannot be translated gets no
// observation and no strict property. With a requirementId the requirement
// records the clause as an unresolved ontology gap in its inventory.
async function unresolvedConditionalResult(
  args: ModelRequirementArgs,
  extracted: ModeledStatement,
  reason: string,
  workspaceRoot: string,
): Promise<ModelRequirementResult> {
  const semanticText = args.text.trim();
  const claimText = normalizeSemanticClause(extracted.statement);
  const claimKey = semanticClaimKey(claimText);
  const logicClaims = Array.from(
    new Set([...(args.existingLogicClaims ?? []), claimKey]),
  );
  const start = Math.max(0, semanticText.indexOf(claimText));
  const rawApplyPlan: Array<Record<string, unknown>> =
    typeof args.requirementId === "string"
      ? [
          {
            type: "req",
            id: args.requirementId,
            properties: {
              title: firstSentence(claimText) || "Conditional requirement",
              status: "open",
              source: extracted.source,
              semantic_text: semanticText,
              logic_claims: logicClaims,
              semantic_clauses: [claimText],
              semantic_inventory_version: "kibi.semantic-inventory.v1",
              semantic_source_field: "semantic_text",
              semantic_source_hash: semanticSourceHash(semanticText),
              semantic_inventory: [
                {
                  claim_key: claimKey,
                  claim_text: claimText,
                  role:
                    advisorPropositionRole(semanticText, claimKey) ??
                    modeledClaimRole(claimText),
                  status: "ontology_gap",
                  span: {
                    start: Buffer.byteLength(semanticText.slice(0, start)),
                    end: Buffer.byteLength(
                      semanticText.slice(0, start + claimText.length),
                    ),
                  },
                  reason,
                },
              ],
            },
            relationships: [],
          },
        ]
      : [];
  const applyPlan = preserveExistingRequirementStep(
    rawApplyPlan,
    workspaceRoot,
    normalizeOptionalString(args.requirementId),
  );
  const writeSet = buildStrictWriteSet({
    heldFact: heldFacts(workspaceRoot),
    claim: extracted.claim,
    statement: extracted.statement,
  });
  const migrationWarning = await getWorkspaceMigrationWarning(workspaceRoot);
  return {
    content: [
      {
        type: "text",
        text: "Recognised a conditional requirement but could not translate it; it stays unresolved until a typed kibi.logic.v1 rule is supplied.",
      },
    ],
    structuredContent: {
      statement: extracted.statement,
      claimKey,
      logicClaims,
      source: extracted.source,
      sourceFiles: extracted.sourceFiles,
      claim: extracted.claim,
      writeSet,
      applyPlan,
      isStrict: false,
      confidence: 0,
      extractionMode: extracted.extractionMode,
      extractionWarnings: extracted.extractionWarnings,
      warnings: [
        {
          kind: "unresolved_conditional_clause",
          message: `${reason} The clause stays unresolved: Kibi emitted no strict property and no observation for it.`,
          nextAction:
            "Pass logic with a kibi.logic.v1 rule that forbids the action unless the condition holds, or call kb_model with mode predicates when the condition is a domain relation, then apply the returned steps sequentially.",
        },
      ],
      migrationWarning,
    },
    applyPlan,
    writeSet,
    migrationWarning,
  };
}

export async function getWorkspaceMigrationWarning(
  workspaceRoot: string,
): Promise<string | null> {
  const status = readKbManifestStatus(workspaceRoot);
  if (status.state === "ok") return null;
  return status.warning;
}

/**
 * When `kb_model` targets an existing requirement (for example one just
 * created by `kb_record`), keep its authored title, status, text_ref and tags
 * on the req upsert step so applying the plan never trips the firm-decision
 * title guard or overwrites human provenance with `mcp://kibi/model-requirement`.
 */
function preserveExistingRequirementStep(
  plan: readonly Record<string, unknown>[],
  workspaceRoot: string,
  requirementId: string | undefined,
): Record<string, unknown>[] {
  if (
    !requirementId ||
    requirementId.includes("/") ||
    requirementId.includes("\\") ||
    requirementId.includes("..")
  ) {
    return [...plan];
  }
  const reqDir = path.resolve(workspaceRoot, ".kb", "requirements");
  const filePath = path.resolve(reqDir, `${requirementId}.md`);
  // A drive-prefixed id (`D:foo`) passes the guard above on Windows and
  // resolves outside the requirements directory.
  if (!filePath.startsWith(`${reqDir}${path.sep}`)) return [...plan];
  // A missing or malformed document keeps the plan as it is.
  let existing: ExtractedEntity;
  try {
    existing = extractFromMarkdownString(
      readFileSync(filePath, "utf8"),
      `.kb/requirements/${requirementId}.md`,
    ).entity;
  } catch {
    return [...plan];
  }
  return plan.map((step) => {
    if (step.type !== "req" || step.id !== requirementId) return step;
    // The plan's own text_ref and tags describe where it came from; the
    // document's stay when it has them.
    const {
      text_ref: _dropTextRef,
      tags: _dropTags,
      ...rawProps
    } = { ...(step.properties as Record<string, unknown>) };
    // The document's title and status are always strings; a blank title does
    // not replace the plan's.
    if (existing.title.trim() !== "") rawProps.title = existing.title;
    rawProps.status = existing.status;
    if (existing.text_ref !== undefined && existing.text_ref.trim() !== "") {
      rawProps.text_ref = existing.text_ref;
    }
    if (existing.tags !== undefined) rawProps.tags = existing.tags;
    return { ...step, properties: rawProps };
  });
}

export async function handleKbModelRequirement(
  _prolog: unknown,
  args: ModelRequirementArgs,
  workspaceRoot: string,
  context?: OperationContext,
): Promise<ModelRequirementResult> {
  const extracted = extractRequirementClaim({
    ...args,
    source:
      normalizeOptionalString(args.source) ??
      normalizeSourceFiles(args.sourceFiles)[0] ??
      "mcp://kibi/model-requirement",
  });
  const typedRule = async (result: Promise<ModelRequirementResult>) =>
    withNotConsulted(
      await result,
      await alignmentNotRun(context, "the clause was modeled as a typed rule"),
    );
  if (args.logic !== undefined)
    return typedRule(
      logicModelResult(
        args,
        extracted,
        args.logic,
        workspaceRoot,
        args.confidence ?? 1,
      ),
    );
  // A conditional requirement ("X may happen only when C", "X must not happen
  // unless C") restricts an action. It goes to the rule lane and never falls
  // back to a strict property or an observation; a conditional clause this
  // reader cannot translate stays unresolved.
  const conditional =
    extracted.extractionMode === "provided"
      ? null
      : detectConditionalRule(extracted.statement);
  if (conditional?.kind === "rule")
    return typedRule(
      logicModelResult(
        args,
        extracted,
        conditional.ir,
        workspaceRoot,
        args.confidence ?? 0.8,
      ),
    );
  if (conditional?.kind === "unparsed")
    return withNotConsulted(
      await unresolvedConditionalResult(
        args,
        extracted,
        conditional.reason,
        workspaceRoot,
      ),
      await alignmentNotRun(
        context,
        "the conditional clause stayed unresolved",
      ),
    );
  const claimKey = semanticClaimKey(extracted.statement);
  // A caller-named requirement keeps its id: the strict write set updates it.
  // Without one, the id is readable, from the statement's title words.
  const targetRequirementId =
    normalizeOptionalString(args.requirementId) ??
    (await derivedRequirementId(
      context,
      workspaceRoot,
      extracted.statement,
      claimIds(extracted.claim, extracted.statement, heldFacts(workspaceRoot))
        .reqId,
    ));
  const aligned = await applyVocabularyAlignment(
    context,
    extracted,
    claimKey,
    targetRequirementId,
    heldFacts(workspaceRoot),
  );
  const writeSet = aligned.writeSet;
  const logicClaims = Array.from(
    new Set([...(args.existingLogicClaims ?? []), claimKey]),
  );
  const plan = aligned.adjustPlan(strictWriteSetToApplyPlan(writeSet));
  // A strict write set grounds the claim, so its steps carry the claim. The
  // below-threshold observation is only a review artifact: it gets no claim
  // provenance (that would make it look like grounding) and is tagged as an
  // open ontology gap.
  const annotatedPlan = writeSet.isStrict
    ? plan.map((step) =>
        annotateModelRequirementStep(step, {
          claimKey,
          statement: extracted.statement,
          logicClaims,
        }),
      )
    : plan.map(unresolvedObservationStep);
  const applyPlan = preserveExistingRequirementStep(
    annotatedPlan,
    workspaceRoot,
    targetRequirementId,
  );
  const migrationWarning = await getWorkspaceMigrationWarning(workspaceRoot);
  const warnings = writeSet.isStrict
    ? [...aligned.warnings]
    : [
        {
          kind: "low_confidence_observation_downgrade",
          message: `Claim confidence ${writeSet.confidence.toFixed(2)} is below the strict threshold 0.70, so Kibi emitted a review:ontology-gap observation instead of strict subject/property facts. The clause stays unresolved: the observation does not ground it.`,
          nextAction:
            "If this is normative, provide subjectKey, propertyKey, operator, and value explicitly, then apply the returned strict write-set sequentially.",
        },
      ];
  const strictSummary = writeSet.isStrict
    ? `Modeled strict requirement into ${applyPlan.length} sequential applyPlan step(s).`
    : "Modeled a non-blocking observation review artifact; deterministic claim extraction stayed below the strict threshold.";
  const structuredContent = {
    statement: extracted.statement,
    claimKey,
    logicClaims,
    source: extracted.source,
    sourceFiles: extracted.sourceFiles,
    claim: extracted.claim,
    writeSet,
    applyPlan,
    isStrict: writeSet.isStrict,
    confidence: writeSet.confidence,
    extractionMode: extracted.extractionMode,
    extractionWarnings: extracted.extractionWarnings,
    warnings,
    migrationWarning,
    ...(aligned.outcome !== null
      ? {
          vocabularyAlignment: {
            ...aligned.outcome,
            reviewPlan: aligned.reviewPlan,
          },
        }
      : {}),
  };
  return withNotConsulted(
    {
      content: [
        {
          type: "text",
          text: migrationWarning
            ? `${strictSummary} Migration warning included.`
            : strictSummary,
        },
      ],
      structuredContent,
      applyPlan,
      writeSet,
      migrationWarning,
    },
    aligned.notConsulted,
  );
}

export async function executeModelRequirement(
  args: ModelRequirementArgs,
  context: OperationContext,
): Promise<ModelRequirementResult> {
  // kb_model_requirement is intentionally off the external semantic-classifier
  // allowlist: classification after modeling only produced provenance warnings
  // and is not worth a metered provider call. Use kb_semantic_advisor when
  // classifier routing is needed. It is on the vocabulary-alignment allowlist:
  // choosing an existing subject is exactly the modeling-time decision that
  // provider is for, and it only runs when explicitly activated.
  return handleKbModelRequirement(
    context.prolog,
    args,
    context.workspaceRoot,
    context,
  );
}
