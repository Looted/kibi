import {
  type SupersedePayload,
  executeSupersede,
} from "../../../operations/supersede/execute.js";
import { supersedeInputRecovery } from "../../../operations/supersede/input.js";
import type { SupersedeInput } from "../../../operations/supersede/plan.js";
import { ADVERTISED_DESCRIPTION } from "../advertised-schema.js";
import type { OperationSpec } from "../types.js";
import { PLANNED_FACTS_SCHEMA } from "./upsert.js";

const EDGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["type", "from", "to"],
  properties: {
    type: { type: "string", minLength: 1 },
    from: { type: "string", minLength: 1 },
    to: { type: "string", minLength: 1 },
  },
} as const;

export const supersedeSpec = {
  name: "kb_supersede",
  cliName: "supersede",
  description:
    "Replace a requirement with a new one in two calls. The first returns a hash-bound plan and writes nothing: moved links, tests to prove again, and every source line that tags the old id (source files are never edited). Repeat with approvedPlanHash to apply it all-or-nothing; a stale hash writes nothing. A firm rule needs the person's words in origin.ref. Moved links and scenarios are listed as reviewRequired: confirm each against the new statement.",
  businessInputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["from", "to", "statement", "why", "origin"],
    properties: {
      from: {
        type: "string",
        pattern: "^REQ-[A-Za-z0-9._-]+$",
        description: "The current requirement being replaced.",
      },
      to: {
        type: "string",
        pattern: "^REQ-[A-Za-z0-9._-]+$",
        description: "The id of the new requirement. It must not exist yet.",
      },
      statement: {
        type: "string",
        minLength: 1,
        description:
          "The new rule as one statement; it becomes the new requirement's body.",
      },
      title: {
        type: "string",
        minLength: 1,
        pattern: "\\S",
        description:
          "A short title for the new requirement. Left out, Kibi takes one from the statement.",
      },
      why: {
        type: "string",
        minLength: 1,
        description:
          "Why the rule changed, in at least 12 words naming the evidence or the person's instruction.",
      },
      origin: {
        type: "object",
        additionalProperties: false,
        required: ["kind"],
        description:
          "Where the new rule comes from. A firm rule needs kind human and the person's words in ref.",
        properties: {
          kind: { type: "string", enum: ["human", "agent"] },
          ref: { type: "string" },
          approved_by: { type: "string" },
        },
      },
      firmness: {
        type: "string",
        enum: ["firm", "default", "exploratory"],
        description: "Defaults to the old requirement's firmness.",
      },
      rests_on: {
        type: "array",
        items: { type: "string" },
        description:
          "What the rule rests on. Left out, the old assumptions carry over; one this list drops (an empty list too) comes back unless origin.ref quotes the person saying it no longer holds.",
        [ADVERTISED_DESCRIPTION]:
          "What the rule rests on; old ones it drops return unless origin.ref quotes the person.",
      },
      dropsReason: {
        type: "string",
        description:
          "Words the person said that end the old requirement's reason; quoted in origin.ref.",
      },
      keep: {
        type: "array",
        items: EDGE_SCHEMA,
        description:
          "Links to the old requirement that stay on it instead of moving, each {type, from, to} exactly as the plan lists them.",
      },
      plannedFacts: PLANNED_FACTS_SCHEMA,
      approvedPlanHash: {
        type: "string",
        pattern: "^[a-fA-F0-9]{64}$",
        description:
          "The planHash a prior call for the same input returned. The plan is recomputed and applied only while its hash still matches; a mismatch fails with SUPERSEDE_PLAN_HASH_MISMATCH and writes nothing. Not allowed with dryRun.",
        [ADVERTISED_DESCRIPTION]:
          "The planHash a prior call returned; applied only while the hash still matches.",
      },
      dryRun: {
        type: "boolean",
        description:
          "Preview the plan and write nothing (the call without approvedPlanHash does the same).",
      },
    },
  },
  inputRecovery: supersedeInputRecovery,
  requiresProlog: true,
  effects: ["kb-write", "workspace-write"],
  kbEffect: "writes-requirement",
  execute: executeSupersede,
} as const satisfies OperationSpec<SupersedeInput, SupersedePayload>;
