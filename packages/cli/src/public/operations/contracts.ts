import type {
  OperationEffect,
  OperationEffectDeclaration,
  OperationName,
} from "./types.js";

/** A JSON Schema object emitted in the public operation catalog. */
export type OperationJsonSchema = Readonly<Record<string, unknown>>;

const anyValue: OperationJsonSchema = {};
const recordValue: OperationJsonSchema = {
  type: "object",
  additionalProperties: true,
};
const recordArray: OperationJsonSchema = {
  type: "array",
  items: recordValue,
};
/** The other requirements on a firm requirement's code path; each row is an `OtherRule`. */
const otherRulesValue: OperationJsonSchema = anyValue;
const valueArray: OperationJsonSchema = {
  type: "array",
  items: anyValue,
};
const stringValue: OperationJsonSchema = { type: "string" };
const integerValue: OperationJsonSchema = { type: "integer" };
const numberValue: OperationJsonSchema = { type: "number" };
const booleanValue: OperationJsonSchema = { type: "boolean" };
const stringArray: OperationJsonSchema = {
  type: "array",
  items: stringValue,
};

function objectData(
  properties: Readonly<Record<string, OperationJsonSchema>>,
  required: readonly string[] = [],
): OperationJsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    ...(required.length > 0 ? { required } : {}),
    properties,
  };
}

const sha256Fingerprint: OperationJsonSchema = {
  type: "string",
  pattern: "^sha256:[0-9a-f]{64}$",
};
const gitObjectId: OperationJsonSchema = {
  type: "string",
  pattern: "^(?:[0-9a-f]{40}|[0-9a-f]{64})$",
};
const reviewRange = objectData({ start: integerValue, end: integerValue }, [
  "start",
  "end",
]);
const uncoveredReviewRange = objectData(
  {
    startLine: integerValue,
    startColumn: integerValue,
    endLine: integerValue,
    endColumn: integerValue,
    reason: stringValue,
  },
  ["startLine", "startColumn", "endLine", "endColumn", "reason"],
);
const reviewAnalysis = objectData(
  {
    contractVersion: { const: "kibi.symbol-extractor.v2" },
    status: { enum: ["ok", "partial", "unsupported", "failed"] },
    language: stringValue,
    sourceFile: stringValue,
    providerId: { type: ["string", "null"] },
    providerStamp: anyValue,
    providerFingerprint: { oneOf: [sha256Fingerprint, { type: "null" }] },
    inputFingerprint: sha256Fingerprint,
    resultFingerprint: sha256Fingerprint,
    diagnosticCodes: stringArray,
    uncoveredRanges: {
      type: "array",
      items: uncoveredReviewRange,
    },
  },
  [
    "contractVersion",
    "status",
    "language",
    "sourceFile",
    "providerId",
    "providerStamp",
    "providerFingerprint",
    "inputFingerprint",
    "resultFingerprint",
    "diagnosticCodes",
    "uncoveredRanges",
  ],
);
const reviewSideEvidence = objectData(
  {
    mode: { enum: ["100644", "100755", "120000", "160000"] },
    objectId: { oneOf: [gitObjectId, { type: "null" }] },
    byteFingerprint: sha256Fingerprint,
    kind: { enum: ["regular", "symlink", "gitlink"] },
    contentProjection: { const: "proof_receipts_stripped" },
    analysis: { oneOf: [reviewAnalysis, { type: "null" }] },
  },
  ["mode", "objectId", "byteFingerprint", "kind", "analysis"],
);
const reviewFileEvidence = {
  ...objectData(
    {
      path: stringValue,
      status: { enum: ["A", "M", "R", "C", "T", "D"] },
      oldPath: stringValue,
      copyFromPath: stringValue,
      analysisDepth: { enum: ["symbol", "metadata", "file", "none"] },
      disposition: { enum: ["checked", "advisory", "skipped"] },
      skipReason: {
        enum: ["binary", "unsupported_encoding", "symlink", "submodule"],
      },
      gitMode: stringValue,
      previousMode: stringValue,
      oldHunkRanges: { type: "array", items: reviewRange },
      newHunkRanges: { type: "array", items: reviewRange },
      before: { oneOf: [reviewSideEvidence, { type: "null" }] },
      after: { oneOf: [reviewSideEvidence, { type: "null" }] },
    },
    [
      "path",
      "status",
      "analysisDepth",
      "disposition",
      "oldHunkRanges",
      "newHunkRanges",
      "before",
      "after",
    ],
  ),
  anyOf: [
    { properties: { before: reviewSideEvidence } },
    { properties: { after: reviewSideEvidence } },
  ],
};
const impactRecordHeaders = objectData(
  {
    contractVersion: { const: "kibi.impact-review.v1" },
    policy: objectData(
      {
        id: stringValue,
        version: stringValue,
        fingerprint: sha256Fingerprint,
      },
      ["id", "version", "fingerprint"],
    ),
    evaluator: objectData(
      {
        contractVersion: { const: "kibi.impact-evaluator.v1" },
        fingerprint: sha256Fingerprint,
      },
      ["contractVersion", "fingerprint"],
    ),
    scope: objectData(
      {
        fingerprint: sha256Fingerprint,
        knowledgeFingerprint: sha256Fingerprint,
        providerSetFingerprint: sha256Fingerprint,
      },
      ["fingerprint", "knowledgeFingerprint", "providerSetFingerprint"],
    ),
  },
  ["contractVersion", "policy", "evaluator", "scope"],
);
const reviewSnapshotIdentity = objectData(
  {
    kind: { enum: ["staged", "diff"] },
    baseCommit: { oneOf: [gitObjectId, { type: "null" }] },
    baseTree: gitObjectId,
    headCommit: { oneOf: [gitObjectId, { type: "null" }] },
    headTree: gitObjectId,
    headTreeSource: { enum: ["index", "commit"] },
  },
  [
    "kind",
    "baseCommit",
    "baseTree",
    "headCommit",
    "headTree",
    "headTreeSource",
  ],
);
const semanticEdge = objectData(
  { type: stringValue, from: stringValue, to: stringValue },
  ["type", "from", "to"],
);
const relatedRequirementEntity = objectData(
  {
    id: stringValue,
    type: { oneOf: [stringValue, { type: "null" }] },
    entityFingerprint: { oneOf: [sha256Fingerprint, { type: "null" }] },
    artifactPath: { oneOf: [stringValue, { type: "null" }] },
    sourcePath: { oneOf: [stringValue, { type: "null" }] },
    entity: recordValue,
  },
  ["id", "type", "entityFingerprint", "artifactPath", "sourcePath", "entity"],
);
const requirementContext = {
  oneOf: [
    objectData(
      {
        id: stringValue,
        state: { const: "absent" },
        entityFingerprint: { type: "null" },
        artifactPath: { type: "null" },
        sourcePath: { type: "null" },
        relationships: { type: "array", items: semanticEdge },
        relatedEntities: { type: "array", items: relatedRequirementEntity },
      },
      [
        "id",
        "state",
        "entityFingerprint",
        "artifactPath",
        "sourcePath",
        "relationships",
        "relatedEntities",
      ],
    ),
    objectData(
      {
        id: stringValue,
        state: { const: "present" },
        entityFingerprint: sha256Fingerprint,
        artifactPath: stringValue,
        sourcePath: { oneOf: [stringValue, { type: "null" }] },
        entity: recordValue,
        relationships: { type: "array", items: semanticEdge },
        relatedEntities: { type: "array", items: relatedRequirementEntity },
      },
      [
        "id",
        "state",
        "entityFingerprint",
        "artifactPath",
        "sourcePath",
        "entity",
        "relationships",
        "relatedEntities",
      ],
    ),
  ],
};
const requirementBindingSide = {
  oneOf: [
    objectData(
      {
        state: { const: "present" },
        entityFingerprint: sha256Fingerprint,
        artifactPath: stringValue,
      },
      ["state", "entityFingerprint", "artifactPath"],
    ),
    objectData(
      {
        state: { const: "absent" },
        entityFingerprint: { type: "null" },
        artifactPath: { type: "null" },
      },
      ["state", "entityFingerprint", "artifactPath"],
    ),
  ],
};
const requirementBinding = objectData(
  {
    id: stringValue,
    before: requirementBindingSide,
    after: requirementBindingSide,
  },
  ["id", "before", "after"],
);
const reviewAnalysisStatus = {
  enum: ["ok", "partial", "unsupported", "failed", null],
};
const reviewFileRow = objectData(
  {
    path: stringValue,
    status: { enum: ["A", "M", "R", "C", "T", "D"] },
    disposition: { enum: ["checked", "advisory", "skipped"] },
    analysisDepth: { enum: ["symbol", "metadata", "file", "none"] },
    analysis: objectData(
      { before: reviewAnalysisStatus, after: reviewAnalysisStatus },
      ["before", "after"],
    ),
    requirementIds: stringArray,
    pendingObligations: integerValue,
    omittedFields: stringArray,
  },
  [
    "path",
    "status",
    "disposition",
    "analysisDepth",
    "analysis",
    "requirementIds",
    "pendingObligations",
  ],
);
const namedReviewEvidence = {
  ...reviewFileEvidence,
  properties: {
    ...((reviewFileEvidence as OperationJsonSchema).properties as Record<
      string,
      OperationJsonSchema
    >),
    requirements: objectData(
      {
        before: { type: "array", items: requirementContext },
        after: { type: "array", items: requirementContext },
      },
      ["before", "after"],
    ),
  },
  required: [
    ...((reviewFileEvidence as OperationJsonSchema).required as string[]),
    "requirements",
  ],
};
const impactReviewAuthoring = objectData(
  {
    operation: { const: "kb_author_impact_review" },
    recordPath: { const: ".kibi/impact-review.json" },
    authoredFields: stringArray,
    schema: objectData(
      { id: stringValue, skill: stringValue, resource: stringValue },
      ["id", "skill", "resource"],
    ),
    instructions: stringValue,
  },
  ["operation", "recordPath", "authoredFields", "schema", "instructions"],
);
const residualReviewObligation: OperationJsonSchema = {
  oneOf: [
    objectData(
      {
        path: stringValue,
        side: { enum: ["before", "after"] },
        status: { const: "unsupported" },
        diagnosticCodes: stringArray,
        kind: { const: "unsupported_review" },
        wholeFile: { const: true },
        pending: { const: true },
      },
      [
        "path",
        "side",
        "status",
        "diagnosticCodes",
        "kind",
        "wholeFile",
        "pending",
      ],
    ),
    objectData(
      {
        path: stringValue,
        side: { enum: ["before", "after"] },
        status: { const: "partial" },
        diagnosticCodes: stringArray,
        kind: { const: "partial_review" },
        limitationClass: stringValue,
        ranges: { type: "array", items: uncoveredReviewRange },
        pending: { const: true },
      },
      [
        "path",
        "side",
        "status",
        "diagnosticCodes",
        "kind",
        "limitationClass",
        "ranges",
        "pending",
      ],
    ),
  ],
};
/**
 * kibi.job.v1 receipt returned by async-mode operations (kb_check and
 * kb_apply_plan with `async: true`) instead of the synchronous payload. Agents poll
 * kb_job_status with the jobId. Declared as a union member of the operation
 * data contract so hosts validating tool output against the declared schema
 * accept the receipt without weakening the synchronous payload contract.
 */
const jobReceiptData: OperationJsonSchema = objectData(
  {
    kibiProtocol: { const: 1 },
    jobVersion: { const: "kibi.job.v1" },
    jobId: { type: "string" },
    tool: { type: "string" },
    status: { type: "string" },
    pollWith: { const: "kb_job_status" },
  },
  ["kibiProtocol", "jobVersion", "jobId", "tool", "status", "pollWith"],
);

/** Preserve JSON Schema's nullable scalar/object representation in every
 * generated consumer contract.  Using a `type` union keeps the catalog
 * readable and lets the MCP bridge round-trip the same wire schema. */
export function nullableJsonSchema(
  schema: OperationJsonSchema,
): OperationJsonSchema {
  const type = schema.type;
  if (typeof type === "string") {
    return { ...schema, type: [type, "null"] };
  }
  return { anyOf: [schema, { type: "null" }] };
}

/**
 * The data contract is deliberately maintained separately from the operation
 * implementations.  Every catalog entry therefore has a concrete payload
 * shape, while nested domain records can still evolve independently.
 */
const BASE_DATA_SCHEMAS: Readonly<
  Record<Exclude<OperationName, "kb_skills" | "kb_model">, OperationJsonSchema>
> = {
  kb_skills_list: objectData({ skills: valueArray }, ["skills"]),
  kb_skills_load: objectData({
    metadata: recordValue,
    body: stringValue,
    resources: valueArray,
    contentHash: stringValue,
    sourceType: stringValue,
  }),
  kb_skills_read: objectData({ content: stringValue }, ["content"]),
  kb_query: objectData(
    {
      entities: recordArray,
      count: integerValue,
      factQuery: recordValue,
      branchStore: recordValue,
      meta: recordValue,
      body: recordValue,
      truncated: booleanValue,
      truncation: recordValue,
      otherRules: otherRulesValue,
    },
    ["entities", "count"],
  ),
  kb_search: objectData(
    {
      results: valueArray,
      count: integerValue,
      returned: integerValue,
      truncated: booleanValue,
      queryAnalysis: recordValue,
      answer: recordValue,
      notes: stringArray,
      branch: { type: ["string", "null"] },
      branchStore: recordValue,
      meta: recordValue,
      truncation: recordValue,
      otherRules: otherRulesValue,
    },
    ["results", "count"],
  ),
  kb_status: objectData({
    branch: stringValue,
    snapshotId: stringValue,
    syncedAt: { type: ["string", "null"] },
    dirty: booleanValue,
    syncState: stringValue,
    kbPath: stringValue,
    lastSyncSource: stringValue,
    attachedPath: stringValue,
    attachedGeneration: stringValue,
    attachedDev: integerValue,
    attachedIno: integerValue,
    proofSnapshot: stringValue,
    proofSnapshotAvailable: booleanValue,
    proofSnapshotDirty: booleanValue,
    proofSnapshotFileCount: integerValue,
    proofSnapshotVersion: stringValue,
    proofSnapshotError: stringValue,
    staleReasons: recordArray,
    staleReasonCount: integerValue,
    staleReasonsTruncated: booleanValue,
    notices: recordArray,
    branchAttachment: recordValue,
    proofSnapshotChanges: recordArray,
    proofSnapshotChangeCount: integerValue,
    proofSnapshotChangesTruncated: booleanValue,
    branchStore: recordValue,
    engineStatus: recordValue,
    schemaStatus: recordValue,
    migrationPlan: recordValue,
    bootstrap: recordValue,
    sessionBrief: stringValue,
    versionControl: recordValue,
    notChecked: recordArray,
    pluginOffers: recordArray,
  }),
  kb_find_gaps: objectData({
    rows: recordArray,
    count: integerValue,
    summary: recordValue,
    meta: recordValue,
    truncated: booleanValue,
    truncation: recordValue,
  }),
  kb_coverage: objectData({
    summary: recordValue,
    rows: recordArray,
    repairPlan: recordValue,
    legacyMigrationPlan: recordValue,
    symbolRepairPlan: recordValue,
    migrationPlan: recordValue,
    repairPlanSummary: recordValue,
    symbolRepairPlanSummary: recordValue,
    migrationPlanSummary: recordValue,
    matched: integerValue,
    truncated: booleanValue,
    truncation: recordValue,
    omittedFields: stringArray,
    meta: recordValue,
  }),
  kb_graph: objectData({
    nodes: recordArray,
    edges: recordArray,
    truncated: booleanValue,
    nodeCount: integerValue,
    truncation: recordValue,
    meta: recordValue,
  }),
  kb_sparql_remote: objectData(
    {
      rows: valueArray,
      truncated: booleanValue,
      truncation: recordValue,
    },
    ["rows"],
  ),
  kb_semantic_advisor: objectData({
    receipt: recordValue,
    warnings: stringArray,
    capabilityPlugins: recordValue,
  }),
  kb_model_requirement: objectData({
    statement: stringValue,
    claimKey: stringValue,
    logicClaims: stringArray,
    source: stringValue,
    sourceFiles: stringArray,
    claim: recordValue,
    writeSet: recordValue,
    applyPlan: recordArray,
    isStrict: booleanValue,
    confidence: numberValue,
    extractionMode: stringValue,
    extractionWarnings: stringArray,
    warnings: recordArray,
    migrationWarning: { type: ["string", "null"] },
    // A bare array: tool definitions have a size budget every host pays.
    notConsulted: { type: "array" },
    logic: recordValue,
    vocabularyAlignment: objectData(
      {
        subject: recordValue,
        property: recordValue,
        redundancyCandidates: recordArray,
        reviewPlan: recordArray,
        stamps: recordArray,
        fallbackUsed: booleanValue,
        diagnostics: recordArray,
      },
      [
        "subject",
        "redundancyCandidates",
        "reviewPlan",
        "stamps",
        "fallbackUsed",
        "diagnostics",
      ],
    ),
  }),
  kb_suggest_predicates: objectData({
    text: stringValue,
    claimKey: stringValue,
    logicClaims: stringArray,
    source: { type: ["string", "null"] },
    requirementId: { type: ["string", "null"] },
    subject: stringValue,
    candidates: recordArray,
    recommendedAction: {
      type: "string",
      enum: [
        "apply_requires_predicate",
        "provide_argument_bindings",
        "resolve_schema_reference",
        "record_ontology_gap",
        "review_nonlogical",
        "replace_grounding",
        "extend_requirement",
        "keep_existing_grounding",
      ],
    },
    recommendedPredicateSchema: { type: ["object", "null"] },
    applyPlan: recordArray,
    relationshipPlan: { type: ["object", "null"] },
    plan: {
      type: ["object", "null"],
      description:
        "With requirementId and a complete candidate: the hash-bound kibi.compile-plan.v1 that writes the predicate fact and links requires_predicate in one kb_apply_plan call (approvedPlanHash = plan.planHash). Its contradictionAnalysis is the what-if over the current KB plus the plan; a conflict leaves the plan blocked. Null when no plan applies.",
    },
    relationshipTarget: {
      type: ["string", "null"],
      description:
        "The planned predicate fact id (FACT-PRED-...) that a requires_predicate link must target. Candidate ids (SUGGEST-...) are never relationship targets.",
    },
    existingGrounding: {
      ...recordArray,
      description:
        "The grounding links requirementId already has for this claim: matched by claim_key (the same proposition text) or, for a predicate fact, by the recommended candidate's canonical_key (the same predicate tuple in other words; matchedBy says which).",
    },
    decisionConflicts: {
      ...recordArray,
      description:
        "When no hash-bound plan ran the contradiction analysis: stored decision facts of current requirements that agree with the complete candidate on its key arguments and decide the opposite (requirementId, factId, effect, proposedEffect, canonicalKey). A warning repeats each one.",
    },
    replacementPlan: { type: ["object", "null"] },
    bindingHints: {
      ...recordArray,
      description:
        "On provide_argument_bindings: one entry per unbound argument of the recommended candidate with its type, declared constants (allowedValues) when the vocabulary is closed, schema example values and the reason the current value was not accepted. Empty otherwise.",
    },
    warnings: stringArray,
  }),
  kb_plan_bootstrap: objectData(
    {
      plan: recordValue,
      version: stringValue,
      planHash: stringValue,
      status: stringValue,
      expected: recordValue,
      activation: recordValue,
      contextQuestions: stringArray,
      activationState: stringValue,
      activationMode: stringValue,
      bootstrapMode: stringValue,
      activationReason: stringValue,
      applyBlocked: booleanValue,
      migrationWarning: { type: ["string", "null"] },
      handoffMessage: stringValue,
      confidence: recordValue,
      tldr: stringValue,
      promptBlock: stringValue,
      recommendedActions: recordArray,
      pluginOffers: {
        ...recordArray,
        description:
          "Fitting plugins not yet activated or declined. Ask the person once, with your other questions.",
      },
      declaredContext: recordValue,
      discoverySummary: recordValue,
      candidates: recordArray,
      actions: recordArray,
      sourceWrites: recordArray,
      suppressedCandidates: recordArray,
      payoffSummary: recordValue,
      diagnostics: stringArray,
    },
    ["plan", "diagnostics"],
  ),
  kb_validate_upsert: objectData({
    aliasesApplied: stringArray,
    valid: booleanValue,
    errors: valueArray,
    warnings: valueArray,
    semanticAdvisor: nullableJsonSchema(recordValue),
    normalizedPreview: nullableJsonSchema(recordValue),
    errorCode: stringValue,
    rejection: recordValue,
    stagedFacts: stringArray,
    whatIf: recordValue,
    removedRelationships: recordArray,
    inventoryApplied: recordArray,
    derivedFields: recordArray,
    siblings: recordArray,
    nextActions: recordArray,
  }),
  kb_upsert: {
    description:
      "Committed upsert payload, or the validation preview when dryRun:true wrote nothing.",
    anyOf: [
      objectData({
        created: integerValue,
        updated: integerValue,
        relationships_created: integerValue,
        warnings: valueArray,
        semanticAdvisor: recordValue,
        claimKey: {
          ...stringValue,
          description:
            "A fact's stored claim_key, derived from claim_text when not sent.",
        },
        status: stringValue,
        effectFailures: recordArray,
        nextActions: recordArray,
        sourceWrites: recordArray,
        contradictionCheck: recordValue,
        siblings: recordArray,
        stagedFacts: {
          ...stringArray,
          description: "Planned facts written ahead of the payload.",
        },
        removedRelationships: {
          ...recordArray,
          description: "Relationships removed, each {type, from, to}.",
        },
        inventoryApplied: {
          ...recordArray,
          description:
            "Each claim recorded for a requirement sent without its inventory contract.",
        },
        derivedFields: {
          ...recordArray,
          description:
            "Each value Kibi computed instead of refusing the write: {field, action: filled|replaced|ignored}.",
        },
        aliasesApplied: {
          ...stringArray,
          description: "Input read in another form.",
        },
        implementedBy: {
          ...recordArray,
          description:
            "Each implementedBy entry's symbolId and whether it was created.",
        },
        relatedRequirements: {
          ...recordArray,
          description: "Current requirements on the same terms.",
        },
        approvalsNeeded: {
          ...recordArray,
          description:
            "Decisions only a person can make before a requirement reaches its evidence floor.",
        },
      }),
      objectData(
        {
          valid: booleanValue,
          errors: valueArray,
          warnings: valueArray,
          semanticAdvisor: nullableJsonSchema(recordValue),
          normalizedPreview: nullableJsonSchema(recordValue),
          errorCode: stringValue,
          rejection: recordValue,
          stagedFacts: stringArray,
          whatIf: recordValue,
          removedRelationships: recordArray,
          inventoryApplied: recordArray,
          derivedFields: recordArray,
          aliasesApplied: stringArray,
          implementedBy: recordArray,
          siblings: recordArray,
          nextActions: recordArray,
          dryRun: { const: true },
          skippedEffects: stringArray,
        },
        ["valid", "dryRun", "skippedEffects"],
      ),
    ],
  },
  kb_record: objectData(
    {
      id: stringValue,
      upsert: recordValue,
      normalizedInput: recordValue,
      aliasesApplied: stringArray,
      notRecorded: stringArray,
      written: recordValue,
      verdict: recordValue,
      verdictError: stringValue,
      commitAllowed: booleanValue,
      status: stringValue,
      nextActions: recordArray,
      approvalsNeeded: recordArray,
      dryRun: { const: true },
      preview: recordValue,
      valid: booleanValue,
      errors: valueArray,
      skippedEffects: stringArray,
    },
    ["id"],
  ),
  kb_supersede: objectData(
    {
      aliasesApplied: stringArray,
      outcome: {
        type: "string",
        enum: ["plan_returned", "plan_applied", "dry_run"],
        description:
          "plan_returned: the plan came back and nothing was written; nextActions[0].input is the call that applies it. plan_applied: approvedPlanHash matched and the plan was applied. dry_run: dryRun:true previewed the plan and nothing was written.",
      },
      from: stringValue,
      to: stringValue,
      planHash: stringValue,
      status: { type: "string", enum: ["ready", "blocked"] },
      plan: recordValue,
      diagnostics: stringArray,
      written: booleanValue,
      skippedEffects: stringArray,
      applied: recordValue,
      nextActions: recordArray,
    },
    ["outcome", "from", "to", "planHash", "status", "plan", "written"],
  ),
  kb_delete: objectData({
    aliasesApplied: stringArray,
    deleted: integerValue,
    relationships_deleted: integerValue,
    skipped: integerValue,
    errors: valueArray,
    error_codes: valueArray,
    relationship_results: recordArray,
    sync_required: booleanValue,
    sourceWrites: recordArray,
    deletionPlan: recordValue,
    supersessionPlan: recordValue,
    skippedEffects: stringArray,
    status: stringValue,
    effectFailures: recordArray,
    nextActions: recordArray,
    outcome: {
      type: "string",
      enum: [
        "plan_returned",
        "supersession_required",
        "plan_applied",
        "dry_run",
      ],
      description:
        "Absent on a direct delete. plan_returned: deletionPlan was returned and nothing was written; nextActions[0].input is the exact kb_apply_plan input. supersession_required: an authored requirement must be superseded with kb_upsert instead. plan_applied: approvedPlanHash matched and the plan was applied. dry_run: dryRun:true previewed the delete and nothing was written.",
    },
    dryRun: { const: true },
    wouldDelete: recordValue,
    planHash: stringValue,
    sourcePaths: stringArray,
    recoveryJournalId: stringValue,
  }),
  kb_check: {
    description:
      "Check payload, or a kibi.job.v1 receipt when async:true (poll kb_job_status).",
    anyOf: [
      objectData({
        violations: valueArray,
        count: integerValue,
        evaluated: recordValue,
        diagnostics: recordArray,
        qualityDiagnostics: recordArray,
        impactDiagnostics: recordArray,
        impactAdvice: {
          ...stringArray,
          description:
            "Advice that impact diagnostics share; a diagnostic whose advice is an index into this list has no suggestion of its own.",
        },
        sourceFiles: stringArray,
        extractedSymbols: recordArray,
        linkedEntities: recordArray,
        nextActions: valueArray,
        migrationPlan: recordValue,
        migrationPlanSummary: recordValue,
        omittedViolations: recordValue,
        violationGroups: recordArray,
        notChecked: {
          ...recordArray,
          description:
            "Present when no git executable can be found: the checks that were not run. Never report them as passed.",
        },
        truncated: { const: true },
        truncation: recordValue,
        changed: {
          const: true,
          description:
            "Set by changed:true: the commit gate judged the working tree plus the index.",
        },
        commitAllowed: {
          ...booleanValue,
          description:
            "changed:true only. True when a commit of these changes passes the commit gate.",
        },
        messages: stringArray,
        staged: recordValue,
        ownerFindings: valueArray,
        firmEditReviewPlan: {
          ...recordValue,
          description:
            "changed:true only. One kb_review_firm_edit input per firm_edit_unreviewed finding; fill each note and statementVersion.",
        },
        operationalError: stringValue,
        symbolDebt: {
          ...objectData(
            {
              total: integerValue,
              fileCount: integerValue,
              files: {
                type: "array",
                items: objectData(
                  { path: stringValue, unrecorded: stringArray },
                  ["path", "unrecorded"],
                ),
              },
              filesOmitted: integerValue,
            },
            ["total", "fileCount"],
          ),
          description:
            "Unscoped checks only. Declarations without a symbol record, as counts; files lists them with includeSymbolDebt. Non-blocking.",
        },
      }),
      jobReceiptData,
    ],
  },
  kb_prepare_impact_review: objectData(
    {
      preparationVersion: { const: "kibi.impact-review-preparation.v2" },
      status: { const: "ready_for_authoring" },
      snapshot: reviewSnapshotIdentity,
      recordHeaders: impactRecordHeaders,
      fileCount: integerValue,
      files: { type: "array", items: reviewFileRow },
      requirements: { type: "array", items: requirementBinding },
      residualReviewObligations: {
        type: "array",
        items: residualReviewObligation,
      },
      evidence: { type: "array", items: namedReviewEvidence },
      authoring: impactReviewAuthoring,
      truncated: booleanValue,
      truncation: recordValue,
    },
    [
      "preparationVersion",
      "status",
      "snapshot",
      "recordHeaders",
      "fileCount",
      "files",
      "requirements",
      "residualReviewObligations",
      "authoring",
    ],
  ),
  kb_author_impact_review: objectData(
    {
      recordPath: { const: ".kibi/impact-review.json" },
      written: { const: true },
      scopeFingerprint: sha256Fingerprint,
      fileCount: integerValue,
      decided: stringArray,
      carried: stringArray,
      dropped: stringArray,
      staged: { const: false },
    },
    [
      "recordPath",
      "written",
      "scopeFingerprint",
      "fileCount",
      "decided",
      "carried",
      "dropped",
      "staged",
    ],
  ),
  kb_compile_intent: objectData({
    version: stringValue,
    planHash: stringValue,
    status: stringValue,
    expected: recordValue,
    target: recordValue,
    discovery: recordValue,
    propositions: valueArray,
    contradictionAnalysis: recordValue,
    proposals: valueArray,
    steps: valueArray,
    sourceWrites: recordArray,
    diagnostics: stringArray,
    nextActions: recordArray,
    capabilityPlugins: recordValue,
  }),
  kb_apply_plan: {
    description:
      "Synchronous apply result, or a kibi.job.v1 receipt when async:true detached the apply into a background job (poll kb_job_status with the jobId).",
    anyOf: [
      objectData({
        version: stringValue,
        outcome: stringValue,
        planHash: stringValue,
        changedEntities: integerValue,
        changedRelationships: integerValue,
        changedPaths: stringArray,
        finalSnapshots: recordValue,
        validationSummary: recordValue,
        recoveryJournalId: { type: ["string", "null"] },
        deleted: integerValue,
        sourcePaths: stringArray,
        actionResults: recordArray,
        notes: stringArray,
        remainingPlan: recordValue,
        closeout: recordValue,
        status: stringValue,
        effectFailures: recordArray,
        nextActions: recordArray,
      }),
      jobReceiptData,
    ],
  },
  kb_review_firm_edit: objectData({
    aliasesApplied: stringArray,
    dryRun: booleanValue,
    receipts: recordArray,
    contradictions: recordArray,
    assumptions: { type: "array" },
    check: {
      ...recordValue,
      description:
        "The commit gate's verdict on the reviewed files with the new receipts, as kb_check {changed:true, sourceFiles} gives it. Absent on a dry run.",
    },
    checkError: {
      ...stringValue,
      description: "Why that verdict could not be computed.",
    },
    otherRules: otherRulesValue,
  }),
  kb_ingest_proof: objectData({
    artifactDigest: stringValue,
    environmentHash: stringValue,
    integration: stringValue,
    passed: integerValue,
    failed: integerValue,
    unchanged: integerValue,
    results: recordArray,
    status: stringValue,
    effectFailures: recordArray,
    nextActions: recordArray,
  }),
};

/** A composite operation returns the routed operation's payload plus the
 * selector that chose it. */
function compositeData(
  selector: "action" | "mode",
  routes: Readonly<Record<string, OperationJsonSchema>>,
): OperationJsonSchema {
  return {
    anyOf: Object.entries(routes).map(([choice, schema]) => ({
      ...schema,
      required: [selector, ...((schema.required as string[]) ?? [])],
      properties: {
        [selector]: { const: choice },
        ...(schema.properties as Record<string, OperationJsonSchema>),
      },
    })),
  };
}

export const OPERATION_DATA_SCHEMAS: Readonly<
  Record<OperationName, OperationJsonSchema>
> = {
  ...BASE_DATA_SCHEMAS,
  kb_skills: compositeData("action", {
    list: BASE_DATA_SCHEMAS.kb_skills_list,
    load: BASE_DATA_SCHEMAS.kb_skills_load,
    read: BASE_DATA_SCHEMAS.kb_skills_read,
  }),
  kb_model: compositeData("mode", {
    analyze: BASE_DATA_SCHEMAS.kb_semantic_advisor,
    requirement: BASE_DATA_SCHEMAS.kb_model_requirement,
    predicates: BASE_DATA_SCHEMAS.kb_suggest_predicates,
    "test-plan": objectData(
      {
        version: stringValue,
        entityId: stringValue,
        entityType: stringValue,
        language: stringValue,
        summary: recordValue,
        pagination: recordValue,
        obligations: recordArray,
        forbiddenMockSymbols: recordArray,
        upsertSpecs: recordArray,
        activationSpecs: recordArray,
        skippedObligations: recordArray,
        nextSteps: stringArray,
        template: recordValue,
      },
      ["version", "entityId", "upsertSpecs", "template"],
    ),
  }),
};

type EffectOverrides = Readonly<{
  destructive?: boolean;
  retrySafety?: "safe" | "unsafe";
  openWorld?: boolean;
}>;

const EFFECT_OVERRIDES: Readonly<
  Record<
    OperationName,
    Readonly<Partial<Record<OperationEffect, EffectOverrides>>>
  >
> = {
  kb_skills_list: {},
  kb_skills_load: {},
  kb_skills_read: {},
  kb_skills: {},
  kb_query: {},
  kb_search: {},
  kb_status: {},
  kb_find_gaps: {},
  kb_coverage: {},
  kb_graph: {},
  kb_sparql_remote: { "network-read": { openWorld: true } },
  kb_semantic_advisor: {},
  kb_model_requirement: {},
  kb_suggest_predicates: {},
  kb_model: {},
  kb_plan_bootstrap: {},
  kb_validate_upsert: {},
  kb_upsert: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
    "workspace-write": { destructive: true, retrySafety: "unsafe" },
  },
  kb_record: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
    "workspace-write": { destructive: true, retrySafety: "unsafe" },
  },
  kb_supersede: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
    "workspace-write": { destructive: true, retrySafety: "unsafe" },
  },
  kb_delete: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
    "workspace-write": { destructive: true, retrySafety: "unsafe" },
  },
  kb_check: {},
  kb_prepare_impact_review: {},
  kb_author_impact_review: {
    "workspace-write": { destructive: true, retrySafety: "safe" },
  },
  kb_review_firm_edit: {},
  kb_compile_intent: {},
  kb_apply_plan: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
    "workspace-write": { destructive: true, retrySafety: "unsafe" },
  },
  kb_ingest_proof: {
    "kb-write": { destructive: true, retrySafety: "unsafe" },
  },
};

export function assertUniqueEffectKinds(
  operation: string,
  declarations: readonly { readonly kind: string }[],
  expectedSize: number,
): void {
  if (new Set(declarations.map(({ kind }) => kind)).size !== expectedSize) {
    throw new Error(`Duplicate effect contract for ${operation}`);
  }
}

export function declaredEffects(
  operation: OperationName,
  effects: readonly OperationEffect[],
): readonly OperationEffectDeclaration[] {
  const overrides = EFFECT_OVERRIDES[operation];
  if (!overrides) throw new Error(`Missing effect contract for ${operation}`);
  const declarations = effects.map((kind) => {
    const override = overrides[kind] ?? {};
    return {
      kind,
      mutability:
        kind === "kb-write" || kind === "workspace-write"
          ? ("write" as const)
          : ("read" as const),
      destructive: override.destructive === true,
      // Every destructive override also names its retry safety.
      retrySafety: override.retrySafety ?? "safe",
      openWorld: override.openWorld === true,
    };
  });
  assertUniqueEffectKinds(operation, declarations, effects.length);
  return declarations;
}
