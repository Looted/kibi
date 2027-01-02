/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * Public re-export barrel for shared check types and MCP-consumed modeling helpers.
 * Import from "@getkibi/cli/public/check-types" in MCP or external consumers.
 */
export type {
  RuleDefinition,
  RuleEnforcementClass,
  Violation,
} from "../utils/rule-registry.js";
export type {
  SemanticClaim,
  StableRequirementIds,
  StrictModelInput,
  StrictWriteSet,
} from "../utils/strict-modeling.js";

export {
  RULE_NAMES,
  RULES,
  getCanonicalRules,
  getDefaultRules,
  getEffectiveRules,
  getRuleDefinition,
  getRuleEnforcementClass,
  isCanonicalRule,
  ruleRunsByDefault,
  validateRuleName,
} from "../utils/rule-registry.js";

export {
  type HeldFact,
  buildStableRequirementIds,
  buildStrictWriteSet,
  claimIds,
  modelRequirementClaims,
  normalizePropertyKey,
  normalizeSubjectKey,
} from "../utils/strict-modeling.js";
