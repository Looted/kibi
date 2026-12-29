import { executeRecord } from "../../../operations/mutation/record-execute.js";
import type { RecordPayload } from "../../../operations/mutation/record-execute.js";
import { recordInputRecovery } from "../../../operations/mutation/record-input.js";
import {
  type RecordInput,
  SAID_BY,
} from "../../../operations/mutation/record.js";
import { ADVERTISED_HIDDEN, SHAPE_GLOSS } from "../advertised-schema.js";
import type { OperationSpec } from "../types.js";

export const recordSpec = {
  name: "kb_record",
  cliName: "record",
  description:
    "Record a rule as it is stated. Kibi writes it as one kb_upsert payload and returns the commit gate's verdict and the steps left as nextActions. A duplicate returns the existing requirement. Facts, links, updates and other modeling: kb_upsert.",
  businessInputSchema: {
    type: "object",
    required: ["statement", "why", "saidBy", "code"],
    properties: {
      statement: {
        type: "string",
        minLength: 1,
        pattern: "\\S",
        description: "The rule as one testable must sentence.",
      },
      why: {
        type: "string",
        minLength: 1,
        description:
          "Why it exists, in their words; 'Reason not stated' if none given.",
      },
      restsOn: {
        type: "array",
        items: { type: "string" },
        description:
          "Assumptions as said. The replaced rule's stay unless quote ends them.",
      },
      supersedes: {
        type: "array",
        items: { type: "string" },
        description: "Ids it replaces and closes.",
      },
      dropsReason: {
        type: "string",
        minLength: 1,
        description:
          "Instead of keeping a replaced reason: the person's words, also in quote, that drop it.",
        [ADVERTISED_HIDDEN]: true,
      },
      saidBy: {
        type: "string",
        enum: [...SAID_BY],
        description: "user or maintainer (firm), or agent (default).",
      },
      quote: {
        type: "string",
        minLength: 1,
        description:
          "Their words, recorded as origin.ref; a firm rule needs one.",
      },
      code: {
        type: "array",
        minItems: 1,
        description:
          "Declarations that implement it, each {file, symbol, planned?}. Set planned: true when recording before writing the declaration.",
        items: {
          type: "object",
          required: ["file"],
          additionalProperties: false,
          properties: {
            file: { type: "string", minLength: 1 },
            symbol: { type: "string", minLength: 1 },
            planned: {
              type: "boolean",
              description:
                "Set true when recording a rule before writing the declaration: writes a durable pending symbol link resolved on kibi sync.",
            },
          },
        },
      },
      test: {
        type: "string",
        minLength: 1,
        description: "An existing TEST entity id (TEST-...), not a file path.",
        [SHAPE_GLOSS]: "TEST-id",
      },
      dryRun: {
        type: "boolean",
        description: "Write nothing; return the payload.",
      },
    },
  },
  inputRecovery: recordInputRecovery,
  requiresProlog: true,
  effects: ["kb-write", "workspace-write"],
  kbEffect: "writes-requirement",
  execute: executeRecord,
} as const satisfies OperationSpec<RecordInput, RecordPayload>;
