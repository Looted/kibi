import type {
  SemanticAdvisorReceipt,
  SemanticAdvisorReceiptSummary,
} from "../semantic-advisor/types.js";
import type { SagaRollbackFailure } from "./saga.js";
import type { SiblingRequirement } from "./sibling-requirements.js";

export type RelationshipInput = Readonly<Record<string, unknown>>;

export type UpsertInput = {
  readonly type: string;
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly relationships?: readonly RelationshipInput[];
  readonly document?: {
    /** Workspace-relative authored source target. */
    readonly path?: string;
    /** Complete document bytes. Omit to preserve the existing body (a changed requirement semantic_text replaces its statement). */
    readonly body?: string;
  };
  /** Validate and preview the write without mutating the KB. */
  readonly dryRun?: boolean;
  /**
   * Fact upserts written with this payload as one batch (the kb_model
   * applyPlan entries). They are validated in order and staged with the
   * payload, so grounding targets resolve and one contradiction preview sees
   * the KB as it would be after the whole batch. A dry run only previews
   * them; a write applies every fact and the payload, or none of them.
   */
  readonly plannedFacts?: readonly PlannedFactInput[];
  /**
   * Relationships this write removes in the same call: from the compiled
   * store, the relationship shards and the authored documents that declare
   * them. With the payload and plannedFacts they form one atomic batch.
   */
  readonly removeRelationships?: readonly RelationshipSelectorInput[];
  /**
   * Requirement upserts only: the code that implements the requirement, as
   * source file and declaration name. Each entry is resolved to one granular
   * declaration and recorded as an `implements` link from its symbol entity
   * (created when the KB has none for that declaration).
   */
  readonly implementedBy?: readonly ImplementedByInput[];
  /**
   * Requirement upserts only: why the requirement exists, in the words of
   * the person who asked. Recorded as `rationale` and as the body's reason
   * section, with origin.ref as its Source.
   */
  readonly why?: string;
  /**
   * Requirement upserts that add a `supersedes` link only: the person's
   * words that say the reason of a superseded requirement no longer applies,
   * the same words origin.ref cites. Without them the reason must be carried
   * in `why`.
   */
  readonly dropsReason?: string;
  readonly _skipContradictionCheck?: boolean;
  readonly _requestId?: string;
};

/** One implementedBy entry: a declaration in a workspace source file. */
export type ImplementedByInput = {
  readonly sourceFile: string;
  readonly symbol: string;
  /** Tests that cover the declaration: each becomes a covered_by link. */
  readonly coveredBy?: readonly string[];
  /**
   * Explicit opt-in for recording a requirement before the declaration exists.
   * When true and the file or declaration does not exist yet, Kibi writes a
   * durable pending symbol link (`status: "pending"`) that `kibi sync` promotes
   * to `active` once the declaration exists and that blocks `kibi check --staged`
   * until resolved.
   */
  readonly planned?: boolean;
};

/** How kb_upsert recorded one implementedBy entry. */
export type ImplementedByLink = {
  readonly sourceFile: string;
  readonly symbol: string;
  readonly symbolId: string;
  readonly created: boolean;
  /** True when the symbol was recorded as a durable pending link (`status: "pending"`). */
  readonly pending?: true;
};

/** One relationship to remove: its type, source and target entity ids. */
export type RelationshipSelectorInput = {
  readonly type: string;
  readonly from: string;
  readonly to: string;
};

/** One planned fact write staged ahead of a dry run. */
export type PlannedFactInput = {
  readonly type: string;
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly relationships?: readonly RelationshipInput[];
  /** The fact's authored document, as kb_model's applyPlan entries carry it. */
  readonly document?: UpsertInput["document"];
};

/**
 * Store state an upsert's validation must see in addition to the live KB:
 * what earlier steps of the same plan will have written by the time this
 * upsert runs. Validators treat these entities and relationships as present,
 * and a staged entity shadows the stored entity with the same id.
 */
export type StagedUpsertState = {
  /** Validated entities (id, type and properties) by id. */
  readonly entities: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  /** Relationships the earlier steps add, in step order. */
  readonly relationships: readonly RelationshipInput[];
};

export type ValidatedUpsert = {
  readonly entity: Record<string, unknown>;
  readonly relationships: readonly RelationshipInput[];
};

export type UpsertPayload = {
  readonly created: number;
  readonly updated: number;
  readonly relationships_created: number;
  readonly warnings: readonly string[];
  /**
   * The requirement semantic advisor's verdict (readiness, lane, coverage,
   * next tools); absent for other entity types.
   */
  readonly semanticAdvisor?: SemanticAdvisorReceiptSummary;
  /**
   * For a fact that carries claim_text: the stored claim_key, derived from
   * claim_text when the payload did not supply it, so the writer learns the
   * grounding key without a kb_query.
   */
  readonly claimKey?: string;
  /**
   * For a requirement sent without its inventory contract: the claims the
   * server recorded, each with its role and status, so the writer sees what
   * was filled in for it.
   */
  readonly inventoryApplied?: readonly {
    readonly claim_key: string;
    readonly role: string;
    readonly status: string;
    readonly claim_text: string;
    readonly advisor_status?: string;
  }[];
  /**
   * What Kibi filled in or replaced because it computes the value from the
   * entity: the stored title and status of an update that left them out, and
   * the inventory version, source field, source hash and logic claims.
   */
  readonly derivedFields?: readonly {
    readonly field: string;
    readonly action: "filled" | "replaced" | "ignored";
  }[];
  /**
   * What the write read in another shape than the canonical input, one line
   * each: a relationship written as {type, target} read as {from, to, type}.
   */
  readonly aliasesApplied?: readonly string[];
  /** For a requirement sent with implementedBy: the symbol each entry linked. */
  readonly implementedBy?: readonly ImplementedByLink[];
  readonly status?: "committed_with_repairs";
  readonly effectFailures?: readonly {
    readonly kind: string;
    readonly errorCode?: string;
    readonly detail?: unknown;
  }[];
  readonly nextActions?: readonly {
    readonly operation: string;
    /** The check rule the step clears, when it clears one. */
    readonly code?: string;
    readonly input?: unknown;
    readonly reason: string;
    readonly required: boolean;
  }[];
  /**
   * For a written requirement below its evidence floor: the decisions only a
   * person can make before it reaches the floor, to ask in one question.
   */
  readonly approvalsNeeded?: readonly {
    readonly kind: string;
    readonly about: string;
    readonly ask: string;
    readonly alternative?: true;
  }[];
  /**
   * For a written requirement: other current requirements on the same terms,
   * so one this write replaces can be superseded.
   */
  readonly relatedRequirements?: readonly {
    readonly id: string;
    readonly statement: string;
  }[];
  /** Batch writes: the planned facts written ahead of the payload, in order. */
  readonly stagedFacts?: readonly string[];
  /** The relationships a write removed, as type, from and to. */
  readonly removedRelationships?: readonly RelationshipSelectorInput[];
  readonly sourceWrites?: readonly {
    readonly path: string;
    readonly mode?: "write" | "delete";
    readonly beforeHash: string | null;
    readonly afterHash: string | null;
    readonly created: boolean;
  }[];
  /**
   * For a value fact write that changes its value or creates it: the other
   * current requirements on the same quantity, each also in warnings and
   * nextActions.
   */
  readonly siblings?: readonly SiblingRequirement[];
  readonly contradictionCheck?: {
    readonly outcome: "no-conflict" | "skipped";
    readonly checked_req_id: string;
    readonly strict_readiness: string;
  };
  readonly deferredCommit?: DeferredUpsertCommit;
};

/**
 * Internal lifecycle for source writes prepared ahead of a batched Prolog
 * commit. Finalization crosses the compiled commit boundary and permanently
 * disables source rollback for that mutation.
 */
export type DeferredUpsertCommit = {
  readonly entity: Readonly<Record<string, unknown>>;
  readonly relationships: readonly RelationshipInput[];
  readonly skipContradictionCheck: boolean;
  readonly state: "prepared" | "rolling_back" | "rolled_back" | "committed";
  readonly finalize: () => void;
  readonly rollback: () => Promise<readonly SagaRollbackFailure[]>;
};

export type ValidateUpsertPayload = {
  /** The relationships a batch dry run would remove. */
  readonly removedRelationships?: readonly RelationshipSelectorInput[];
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly semanticAdvisor: SemanticAdvisorReceipt | null;
  readonly normalizedPreview: Readonly<Record<string, unknown>> | null;
  /**
   * For a value fact dry run that would change its value or create it: the other
   * current requirements on the same quantity, each also in warnings and
   * nextActions.
   */
  readonly siblings?: readonly SiblingRequirement[];
  /** One required kb_upsert per sibling requirement. */
  readonly nextActions?: readonly {
    readonly operation: string;
    readonly input?: unknown;
    readonly reason: string;
    readonly required: boolean;
  }[];
  /**
   * For a requirement sent without its inventory contract: the claims the
   * server recorded, each with its role and status, so the writer sees what
   * was filled in for it.
   */
  readonly inventoryApplied?: readonly {
    readonly claim_key: string;
    readonly role: string;
    readonly status: string;
    readonly claim_text: string;
    readonly advisor_status?: string;
  }[];
  /**
   * What Kibi filled in or replaced because it computes the value from the
   * entity: the stored title and status of an update that left them out, and
   * the inventory version, source field, source hash and logic claims.
   */
  readonly derivedFields?: readonly {
    readonly field: string;
    readonly action: "filled" | "replaced" | "ignored";
  }[];
  /**
   * When the payload is invalid and the write would refuse it with a coded
   * error (for example DOCUMENT_PATH_REQUIRED): that code.
   */
  readonly errorCode?: string;
  /**
   * When Kibi refused the payload: the refusal's code and its issues, as
   * fixed rule ids and schema field paths (never the payload's values).
   */
  readonly rejection?: {
    readonly code: string;
    readonly issues: readonly {
      readonly rule: string;
      readonly field?: string | undefined;
    }[];
  };
  /** Planned fact ids staged ahead of the payload, in order. */
  readonly stagedFacts?: readonly string[];
  /**
   * With plannedFacts: the contradiction and scenario-feasibility witnesses
   * the KB would hold after the planned facts and this payload, split into
   * what the batch introduces, removes and leaves unchanged.
   */
  readonly whatIf?: Readonly<{
    introduced: readonly Readonly<Record<string, unknown>>[];
    removed: readonly Readonly<Record<string, unknown>>[];
    unchanged: readonly Readonly<Record<string, unknown>>[];
  }>;
};

export type DeleteInput = {
  readonly ids?: readonly string[];
  readonly relationships?: readonly {
    readonly type: string;
    readonly from: string;
    readonly to: string;
  }[];
  readonly _requestId?: string;
  /** Applies the authored-entity deletion plan whose planHash this is. */
  readonly approvedPlanHash?: string;
  /** Preview the delete without writing sources or the compiled store. */
  readonly dryRun?: boolean;
};

/**
 * What a kb_delete call did when it was not a direct delete: returned an
 * authored-entity deletion plan, refused a requirement that must be
 * superseded, applied an approved plan, or previewed a dry run.
 */
export type DeleteOutcome =
  | "plan_returned"
  | "supersession_required"
  | "plan_applied"
  | "dry_run";

export type DeletePayload = {
  readonly deleted: number;
  readonly relationships_deleted?: number;
  readonly skipped: number;
  readonly errors: readonly string[];
  readonly error_codes?: readonly Readonly<Record<string, unknown>>[];
  readonly relationship_results?: readonly Record<string, unknown>[];
  readonly sync_required?: boolean;
  /** Declared effects this call did not perform, such as a plan-only result. */
  readonly skippedEffects?: readonly string[];
  /** Absent on a direct delete. */
  readonly outcome?: DeleteOutcome;
  readonly dryRun?: true;
  /** Dry run only: what a commit would delete. */
  readonly wouldDelete?: Readonly<{
    readonly entities: number;
    readonly ids?: readonly string[];
    readonly relationships?: number;
    readonly compiledEdges?: number;
  }>;
  /** Applied plan only: the plan hash and the source files it changed. */
  readonly planHash?: string;
  readonly sourcePaths?: readonly string[];
  readonly recoveryJournalId?: string;
  readonly status?: "committed_with_repairs";
  readonly nextActions?: readonly Readonly<{
    readonly operation: string;
    readonly input: unknown;
    readonly reason: string;
    readonly required: boolean;
    readonly detail?: string;
  }>[];
  readonly sourceWrites?: readonly {
    readonly path: string;
    readonly mode?: "write" | "delete";
    readonly beforeHash: string | null;
    readonly afterHash: string | null;
    readonly created: boolean;
  }[];
  readonly deletionPlan?: {
    readonly version: "kibi.entity-deletion-plan.v1";
    readonly planHash: string;
    readonly entityIds: readonly string[];
    readonly sourceHashes: Readonly<Record<string, string | null>>;
    readonly sourceWrites?: readonly {
      readonly path: string;
      readonly mode: "write" | "delete";
      readonly beforeHash: string | null;
      readonly afterHash: string | null;
      readonly body?: string;
    }[];
    readonly supersessionRequired: boolean;
  };
};
