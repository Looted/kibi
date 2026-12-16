import { executeUpsertRequest } from "../../../operations/mutation/implemented-by.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../../operations/mutation/types.js";
import { upsertInputRecovery } from "../../../operations/mutation/upsert-input.js";
import {
  ADVERTISED_DESCRIPTION,
  ADVERTISED_HIDDEN,
} from "../advertised-schema.js";
import type { OperationSpec } from "../types.js";
import {
  ENTITY_PROPERTIES_SCHEMA,
  ENTITY_TYPES,
  RELATIONSHIPS_SCHEMA,
} from "./mutation-schemas.js";

/** kb_upsert's plannedFacts; kb_validate_upsert takes it too. */
export const PLANNED_FACTS_SCHEMA = {
  type: "array",
  description:
    "Fact upsert payloads (type, id, properties, optional relationships) written before this payload as one batch, typically the applyPlan entries kb_model returned. They are validated in order and staged with the payload, so a requires_predicate or requires_property target that does not exist yet resolves, its claim_key is read from the plan, and one contradiction preview runs against the KB as it would be after the whole batch (result: stagedFacts, whatIf). A conflict the batch would introduce, such as an allow and a deny permission_rule on the same key, is refused as the commit would refuse it. Without dryRun the batch is atomic: every fact and the payload are written together, or a refusal writes nothing (no files, no store change, no pending-source receipt).",
  [ADVERTISED_DESCRIPTION]:
    "Fact payloads (e.g. kb_model applyPlan entries) written before this one as one atomic batch; with dryRun, only previewed.",
  items: {
    type: "object",
    required: ["type", "id", "properties"],
    properties: {
      type: { type: "string", const: "fact" },
      id: { type: "string", minLength: 1 },
      properties: { type: "object" },
      relationships: RELATIONSHIPS_SCHEMA,
    },
  },
} as const;

/** kb_upsert's removeRelationships; kb_validate_upsert takes it too. */
export const REMOVE_RELATIONSHIPS_SCHEMA = {
  type: "array",
  minItems: 1,
  description:
    "Relationships to remove in the same call, each {type, from, to} of an existing relationship. They are removed from the compiled store, the relationship shards (.kb/relationships) and the authored documents or symbol manifest that declare them, in one atomic write with this payload and plannedFacts, so a removed edge cannot come back at the next sync. A relationship that does not exist, a duplicate, or one this call also adds is refused and nothing is written. With dryRun, only previewed (the contradiction preview stages the removal).",
  [ADVERTISED_DESCRIPTION]:
    "Relationships {type, from, to} to remove in the same atomic write (store, shards, authored sources).",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["type", "from", "to"],
    properties: {
      type: { type: "string", minLength: 1 },
      from: { type: "string", minLength: 1 },
      to: { type: "string", minLength: 1 },
    },
  },
} as const;

/** kb_upsert's source-first document; kb_validate_upsert takes it too. */
export const UPSERT_DOCUMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  description:
    "Optional source-first document write. Paths are workspace-relative; omit body when updating to preserve the existing body bytes (a requirement whose semantic_text changes gets the new statement in place of the old one, with its context sections kept). For a new requirement pass a sectioned body: statement, '## Context' (why, who asked, constraints), '## Source' (blockquoted excerpt and reference); context never changes the checked meaning, which stays in semantic_text.",
  [ADVERTISED_DESCRIPTION]:
    "Optional source document write; omit body on update to keep it. New requirements take statement, Context, Source.",
  properties: {
    path: { type: "string", minLength: 1 },
    body: { type: "string" },
  },
} as const;

/** kb_upsert's implementedBy: the code a requirement write links to it. */
export const IMPLEMENTED_BY_SCHEMA = {
  type: "array",
  minItems: 1,
  description:
    "req only: the declarations that implement it, each {sourceFile, symbol} (function, Class.method or exported constant), with optional coveredBy test ids. Kibi creates or reuses each symbol, links it with implements and to each coveredBy test with covered_by; an entry that resolves to no single granular declaration is refused with candidates.",
  [ADVERTISED_DESCRIPTION]:
    "req only: declarations that implement it, each {sourceFile, symbol, coveredBy?}; linked by implements (and covered_by).",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["sourceFile", "symbol"],
    properties: {
      sourceFile: { type: "string", minLength: 1 },
      symbol: { type: "string", minLength: 1 },
      coveredBy: {
        type: "array",
        items: { type: "string", minLength: 1 },
      },
    },
  },
} as const;

/** kb_upsert's why: the reason a requirement exists, in the asker's words. */
export const WHY_SCHEMA = {
  type: "string",
  minLength: 1,
  description:
    "req only: why the requirement exists, in the words of the person who asked ('Reason not stated' when they gave none). Kibi records it as rationale and as the body's Context section, with origin.ref as its Source.",
  [ADVERTISED_DESCRIPTION]: "req only: why it exists, in the asker's words.",
} as const;

/**
 * kb_upsert's dropsReason: the person's words that retire the reason of a
 * requirement this one supersedes.
 */
export const DROPS_REASON_SCHEMA = {
  type: "string",
  minLength: 1,
  description:
    "req only: when it supersedes a requirement that records a reason, why must carry that reason; send this instead only when the person said the earlier reason no longer applies: their words, the same ones origin.ref quotes.",
  [ADVERTISED_HIDDEN]: true,
} as const;

export const upsertSpec = {
  name: "kb_upsert",
  cliName: "upsert",
  description:
    "Create or update one entity and its relationships. Use it for modeling, updates and every write kb_record does not take (a newly stated rule is one kb_record call). dryRun:true validates without writing. plannedFacts writes facts and this payload as one atomic batch, and removeRelationships removes relationships in the same atomic write. Model prose with kb_model before hand-writing strict property or predicate facts. An update keeps what it leaves out, title and status too: send the changed fields and only the links to add. Kibi derives the semantic inventory fields. Relationship endpoints must already exist. A requirement that contradicts a current one on the same subject is rejected; to replace it, add a `supersedes` link from the new requirement and upsert the old one with status closed. For a requirement send the statement as `document.body` and the reason as `why` (never invent one: write 'Reason not stated'); give other entities a prose body. A requirement write returns its open kb_check steps as nextActions.",
  inputRecovery: upsertInputRecovery,
  businessInputSchema: {
    type: "object",
    required: ["type", "id", "properties"],
    properties: {
      type: {
        type: "string",
        enum: ENTITY_TYPES,
        description:
          "Entity type to create/update. Allowed: req, scenario, test, adr, flag, event, symbol, fact. Example: 'req'.",
      },
      id: {
        type: "string",
        description:
          "Unique entity ID (string). Example: 'REQ-cli-gc'. Name entities by the behavior they govern (<TYPE>-<area>-<behavior>), never by the next free number. Existing ID updates the entity; new ID creates it.",
        [ADVERTISED_DESCRIPTION]:
          "Unique entity ID named by the behavior it governs (<TYPE>-<area>-<behavior>); an existing ID updates the entity.",
      },
      properties: ENTITY_PROPERTIES_SCHEMA,
      relationships: RELATIONSHIPS_SCHEMA,
      dryRun: {
        type: "boolean",
        default: false,
        description:
          "Validate the payload and return schema/modeling errors, a normalized preview and the semantic advisor receipt without writing the KB or workspace. Use it as the preflight before the real write.",
        [ADVERTISED_DESCRIPTION]:
          "Validate and preview; writes nothing. Use it as the preflight.",
      },
      plannedFacts: PLANNED_FACTS_SCHEMA,
      removeRelationships: REMOVE_RELATIONSHIPS_SCHEMA,
      document: UPSERT_DOCUMENT_SCHEMA,
      implementedBy: IMPLEMENTED_BY_SCHEMA,
      dropsReason: DROPS_REASON_SCHEMA,
      why: WHY_SCHEMA,
    },
  },
  requiresProlog: true,
  effects: ["kb-write", "workspace-write"],
  execute: executeUpsertRequest,
} as const satisfies OperationSpec<UpsertInput, UpsertPayload>;
