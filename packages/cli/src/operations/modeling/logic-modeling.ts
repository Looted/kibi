import { createHash } from "node:crypto";
import { InputError } from "../../cli-errors.js";
import {
  type LogicRuleIR,
  type LogicValidationResult,
  logicSemanticKey,
  utf8Span,
  validateLogicIr,
} from "../../logic/ir.js";
import { firstSentence } from "../../utils/first-sentence.js";
import {
  modeledClaimRole,
  normalizeSemanticClause,
  semanticClaimKey,
} from "../semantic-advisor/clauses.js";
import { advisorPropositionRole } from "../semantic-advisor/proposition-role.js";
import { semanticSourceHash } from "../semantic-advisor/shared.js";

export interface LogicApplyPlanInput {
  readonly text: string;
  readonly logic: LogicRuleIR;
  readonly source: string;
  readonly requirementId?: string;
  readonly existingLogicClaims?: readonly string[];
  readonly claimKey?: string;
  readonly claimText?: string;
}

export interface LogicApplyPlanResult {
  readonly normalized: LogicRuleIR;
  readonly ruleHash: string;
  readonly semanticKey: string;
  readonly claimKey: string;
  readonly claimText: string;
  readonly renderedProlog: string;
  readonly applyPlan: Array<Record<string, unknown>>;
}

function shortId(value: string): string {
  return createHash("sha256")
    .update(value)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}

export function logicRuleFactId(semanticKey: string): string {
  return `FACT-RULE-${shortId(semanticKey)}`;
}

export function buildLogicApplyPlan(
  input: LogicApplyPlanInput,
): LogicApplyPlanResult {
  const result = validateLogicIr(input.logic);
  if (!result.valid) {
    throw new InputError(
      "VALIDATION_FAILED",
      `Logic IR validation failed: ${result.errors.join("; ")}`,
    );
  }
  // A valid result carries every derived field.
  const validation = result as Required<LogicValidationResult>;
  const semanticText = input.text.trim();
  const sourceText = input.claimText?.trim() || semanticText;
  const claimText = normalizeSemanticClause(sourceText);
  const claimKey = input.claimKey || semanticClaimKey(claimText);
  const semanticKey = logicSemanticKey(validation.normalized);
  const schemaId =
    validation.normalized.ruleSchemaId ?? "FACT-RULE-SCHEMA-LOGIC-V1";
  const ruleId = logicRuleFactId(semanticKey);
  // A claim not found verbatim in the text spans from the text's start.
  const claimStart = Math.max(input.text.indexOf(claimText), 0);
  const span = utf8Span(input.text, claimStart, claimStart + claimText.length);
  const logicClaims = Array.from(
    new Set([...(input.existingLogicClaims ?? []), claimKey]),
  );
  const schemaPlan = input.logic.ruleSchemaId
    ? []
    : [
        {
          type: "fact",
          id: schemaId,
          properties: {
            title: "kibi.logic.v1 rule schema",
            status: "active",
            source: input.source,
            fact_kind: "rule_schema",
            rule_name: "kibi.logic.v1",
            argument_names: ["rule_ir"],
            argument_types: ["logic_ir"],
            aliases: ["conditional rule", "constraint", "policy rule"],
            examples: [validation.renderedProlog],
          },
          relationships: [],
        },
      ];
  return {
    normalized: validation.normalized,
    ruleHash: validation.ruleHash,
    semanticKey,
    claimKey,
    claimText,
    renderedProlog: validation.renderedProlog,
    applyPlan: [
      ...schemaPlan,
      {
        type: "fact",
        id: ruleId,
        properties: {
          title: `Rule: ${claimText}`,
          status: "active",
          source: input.source,
          fact_kind: "rule",
          rule_ir: validation.normalized,
          rule_hash: validation.ruleHash,
          semantic_key: semanticKey,
          rule_schema_id: schemaId,
          rule_name: validation.normalized.ruleSchemaId ?? "kibi.logic.v1",
          canonical_key: semanticKey,
          claim_key: claimKey,
          claim_text: claimText,
          claim_span_start: span.start,
          claim_span_end: span.end,
          tags: ["lane:logic", "logic-ir-v1"],
        },
        relationships: [],
      },
      {
        type: "req",
        id: input.requirementId ?? `REQ-LOGIC-${shortId(claimText)}`,
        properties: {
          title: firstSentence(claimText) || "Typed logical requirement",
          status: "open",
          source: input.source,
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
                modeledClaimRole(claimText, validation.normalized.modality),
              status: "modeled",
              span,
              semantic_key: semanticKey,
            },
          ],
        },
        relationships: [
          {
            type: "requires_rule",
            from: input.requirementId ?? `REQ-LOGIC-${shortId(claimText)}`,
            to: ruleId,
          },
        ],
      },
    ],
  };
}
