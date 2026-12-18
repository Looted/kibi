/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import type { EntityOrigin } from "../public/entity-origin.js";
import type { ProofBinding, ProofContract } from "../public/proof-protocol.js";
import type { ProofReceipt } from "../public/proof-receipt.js";

export interface BaseEntity {
  id: string;
  title: string;
  status: string;
  created_at: string; // ISO 8601
  updated_at: string; // ISO 8601
  source: string; // URI
  tags?: string[];
  owner?: string;
  priority?: string;
  severity?: string;
  links?: string[];
  text_ref?: string;
  /** Provenance: who authored the entity and on what authority. */
  origin?: EntityOrigin;
}

// Typed fact fields per proposal
export interface FactFields {
  fact_kind?:
    | "subject"
    | "property_value"
    | "observation"
    | "meta"
    | "predicate_schema"
    | "predicate";
  subject_key?: string;
  property_key?: string;
  operator?:
    | "eq"
    | "neq"
    | "lt"
    | "lte"
    | "gt"
    | "gte"
    | "matches"
    | "includes"
    | "subset_of"
    | "excludes";
  value_type?: "string" | "int" | "number" | "bool" | "set";
  value_string?: string;
  value_set?: string[];
  value_int?: number;
  value_number?: number;
  value_bool?: boolean;
  unit?: string;
  scope?: string;
  polarity?: "require" | "forbid" | "assert" | "deny";
  closed_world?: boolean;
  valid_from?: string;
  valid_to?: string;
  canonical_key?: string;
  claim_key?: string;
  claim_text?: string;
  /** Why a quantifier word in claim_text ranges over nothing. */
  dimension_waiver?: string;
  /** The person who accepted the dimension waiver. */
  dimension_waiver_approved_by?: string;
  /** Why the fact's derived edge cases are covered some other way. */
  case_waiver?: string;
  /** The person who accepted the case waiver. */
  case_waiver_approved_by?: string;
  /** The symbol whose export is the domain a set fact names the members of. */
  domain_source?: string;
  /** The field of the domain's records that names each member. */
  domain_field?: string;
  predicate_name?: string;
  predicate_namespace?: string;
  predicate_arity?: number;
  argument_names?: string[];
  argument_types?: string[];
  argument_descriptions?: string[];
  /** predicate_schema only: argument names that determine the others. */
  key_arguments?: string[];
  argument_constants?: Record<string, string[]>;
  argument_aliases?: Record<string, Record<string, string>>;
  aliases?: string[];
  examples?: string[];
  predicate_args?: string[];
  /** subject only: broader subjects this one is a part of. */
  part_of?: string[];
  /** subject only: broader subjects this one is a kind of. */
  kind_of?: string[];
  /** subject only: similar subjects this one was checked to differ from. */
  distinct_from?: string[];
}

export interface TestVerificationFields {
  verification_scope?: "unit" | "integration" | "end_to_end";
  verification_perspective?: "internal" | "consumer";
  proof_contract?: ProofContract;
  proof_bindings?: readonly ProofBinding[];
  proof_receipts?: readonly ProofReceipt[];
}

export type Requirement = BaseEntity & {
  type: "req";
  semantic_text?: string;
  logic_claims?: string[];
  /** Exception requirements only: who approved the exception. */
  approved_by?: string;
  /** Optional reference to the approval decision record. */
  approval_ref?: string;
  /** Why the requirement has no failure side to test. */
  failure_side_waiver?: string;
  /** The person who accepted the failure-side waiver. */
  failure_side_waiver_approved_by?: string;
  /** Why the requirement exists; explanation, not checked meaning. */
  rationale?: string;
  /** What the decision rests on, in the stater's words; carried to a requirement that supersedes it. */
  rests_on?: string[];
  /** How firmly it was decided; absent reads as `default` when an agent wrote it, else `firm`. */
  firmness?: "firm" | "default" | "exploratory";
  /** Weakest evidence level it accepts; absent reads as `tested` when firm, else `unverified`. */
  required_evidence?: "proved" | "tested" | "asserted" | "unverified";
  /** Exception requirements only: claim keys of the exempted requirement it waives. */
  exempts_claims?: string[];
};
export type Scenario = BaseEntity & { type: "scenario" };
export type TestEntity = BaseEntity & TestVerificationFields & { type: "test" };
export type ADR = BaseEntity & {
  type: "adr";
  /** How firmly it was decided; absent reads as `default` when an agent wrote it, else `firm`. */
  firmness?: "firm" | "default" | "exploratory";
};
export type Flag = BaseEntity & { type: "flag" };
export type Event = BaseEntity & { type: "event" };
export type Symbol = BaseEntity & { type: "symbol" };
export type Fact = BaseEntity & FactFields & { type: "fact" };

export type Entity =
  | Requirement
  | Scenario
  | TestEntity
  | ADR
  | Flag
  | Event
  | Symbol
  | Fact;
