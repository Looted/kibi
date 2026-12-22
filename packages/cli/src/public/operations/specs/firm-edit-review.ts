import {
  REVIEW_PLACEHOLDERS,
  executeReviewFirmEdit,
} from "../firm-edit-review.js";
import { reviewInputRecovery } from "../review-input.js";
import type { OperationSpec } from "../types.js";

export const REVIEW_FIRM_EDIT_DESCRIPTION =
  "Firm-requirement edit verdict. keeps: code after does all it says; changes; contradicted: code before said otherwise, blocks until the person decides; holds: requestQuote: their words, or after a code-history conflict their reply to conflictQuestion (question naming the commit). keeps, contradicted need statementVersion. staged:true: Git index. dryRun:true writes nothing.";

export const reviewFirmEditSpec = {
  name: "kb_review_firm_edit",
  cliName: "review-firm-edit",
  description: REVIEW_FIRM_EDIT_DESCRIPTION,
  inputRecovery: { ...reviewInputRecovery, placeholders: REVIEW_PLACEHOLDERS },
  businessInputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["reviews"],
    properties: {
      reviews: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "requirementId",
            "sourceFile",
            "symbol",
            "verdict",
            "note",
          ],
          properties: {
            requirementId: { type: "string", pattern: "^REQ-[A-Za-z0-9._-]+$" },
            sourceFile: {
              type: "string",
              minLength: 1,
            },
            symbol: {
              type: "string",
              minLength: 1,
            },
            verdict: { enum: ["keeps", "changes", "contradicted", "holds"] },
            note: {
              type: "string",
              minLength: 1,
            },
            requestQuote: {
              type: "string",
            },
            conflictQuestion: {
              type: "string",
            },
            statementVersion: {
              type: "string",
            },
          },
        },
      },
      dryRun: {
        type: "boolean",
      },
      staged: {
        type: "boolean",
      },
    },
  },
  requiresProlog: false,
  effects: ["workspace-read", "workspace-write"],
  kbEffect: "writes-kb",
  execute: executeReviewFirmEdit,
} as const satisfies OperationSpec;
