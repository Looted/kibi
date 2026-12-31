/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import type { EvidenceLevel } from "../public/evidence-levels.js";
import type { PrologErrorCode } from "./error-terms.js";

/**
 * Exhaustive structured error codes returned by the SWI-Prolog JSON-RPC
 * server and transport layer, eliminating English prose regex scraping.
 */
export const KIBI_ERROR_CODES = [
  "stale_snapshot",
  "audit_locked",
  "permission_denied",
  "entity_not_found",
  "invalid_relationship",
  "contradiction",
  "validation_error",
  "unknown_method",
  "invalid_params",
  "internal_error",
  "overflow",
  "interrupted",
] as const;

export type KibiErrorCode = (typeof KIBI_ERROR_CODES)[number];

const KIBI_ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(
  KIBI_ERROR_CODES,
);

export function isKibiErrorCode(value: unknown): value is KibiErrorCode {
  return typeof value === "string" && KIBI_ERROR_CODE_SET.has(value);
}

type Holds<T extends true> = T;

/**
 * Fails to compile when a `PrologErrorCode` is not a `KibiErrorCode`, so the
 * two vocabularies cannot drift apart.
 */
export type AssertPrologErrorCodeSubset = Holds<
  PrologErrorCode extends KibiErrorCode ? true : false
>;

export type KibiRpcError = Readonly<{
  code: KibiErrorCode;
  message: string;
  details: Readonly<Record<string, unknown>>;
}>;

/**
 * One entity as the RPC server writes it. In `props`, a relationship key
 * (`implements`, `specified_by`, ...) is always the sorted list of target ids;
 * any other key is a single value unless the entity repeats it, then a list.
 */
export type RpcEntityRecord = Readonly<{
  id: string;
  type: string;
  props: Readonly<Record<string, unknown>>;
}>;

export type RpcRelationshipRecord = Readonly<{
  type: string;
  from: string;
  to: string;
}>;

export type RpcListEntitiesParams = Readonly<{
  type?: string;
  status?: string;
  tag?: string;
  source?: string;
  /** Only these entities: one batch lookup instead of one call per id. */
  ids?: readonly string[];
  limit?: number;
  offset?: number;
  /** Include `proof_receipts` and `semantic_inventory`. Default `false`. */
  includeHeavy?: boolean;
}>;

export type RpcListEntitiesResult = Readonly<{
  entities: readonly RpcEntityRecord[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}>;

export type RpcListRelationshipsParams = Readonly<{
  type?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}>;

export type RpcListRelationshipsResult = Readonly<{
  relationships: readonly RpcRelationshipRecord[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}>;

export type ObligationDimension =
  | "numeric_boundary"
  | "logic_mcdc"
  | "pairwise"
  | "string_regex"
  | "state_order";

export type RpcTestObligation = Readonly<{
  obligationId: string;
  caseId?: string;
  dimension: ObligationDimension;
  claimKey: string;
  factIds: readonly string[];
  subjectKey?: string;
  propertyKey?: string;
  generator: string;
  description: string;
  predicted: "success" | "rejection" | "unspecified";
  /** Why no outcome can be predicted, when other facts decide that. */
  unresolved?: string;
  /** The search for assumptions stopped at its bound: none were found. */
  searchLimitReached?: boolean;
  coverage: "covered" | "uncovered" | "waived" | "unspecified";
  scenarios: readonly string[];
  assumption?: Readonly<Record<string, unknown>>;
  assumptions?: readonly Readonly<Record<string, unknown>>[];
}>;

export type RpcDeriveObligationsParams = Readonly<{
  entityId: string;
  limit?: number;
  offset?: number;
  dimensions?: readonly ObligationDimension[];
  /** Page only the uncovered obligations; the counts still describe all. */
  uncoveredOnly?: boolean;
}>;

export type RpcDeriveObligationsResult = Readonly<{
  entityId: string;
  obligations: readonly RpcTestObligation[];
  totalObligations: number;
  /** How many obligations the page is cut from. */
  matchingObligations: number;
  coveredCount: number;
  uncoveredCount: number;
  waivedCount: number;
  unspecifiedCount: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  previewLimitReached: boolean;
  byDimension: Readonly<Record<ObligationDimension, number>>;
}>;

/** Receipt parameters of `adr_proof_status`; without a snapshot none counts. */
export type RpcAdrProofStatusParams = Readonly<{
  adrId: string;
  verificationSnapshot?: string;
  checkedAt?: string;
  maxAgeSeconds?: number;
  bindingMode?: "strict_snapshot" | "per_contract";
  testBindings?: Readonly<Record<string, unknown>>;
}>;

export type RpcAdrProofStatusResult = Readonly<{
  adrId: string;
  status: string;
  firmness: string;
  requiredEvidence: EvidenceLevel;
  requiredEvidenceSource: "explicit" | "firmness" | "approval";
  evidenceLevel: EvidenceLevel;
  proofStatus: "satisfied" | "exempt" | "retired" | "incomplete";
  exemptReason: string;
  propertyFactCount: number;
  predicateFactCount: number;
  ruleFactCount: number;
  scenarios: readonly string[];
  tests: readonly string[];
  directTests: readonly string[];
  passingE2eTests: readonly string[];
  evidence: readonly Readonly<Record<string, unknown>>[];
  claimEvidence: readonly Readonly<Record<string, unknown>>[];
  claimSummary: Readonly<Record<string, number>>;
  unprovedClaims: readonly string[];
  certificateRejections: readonly Readonly<Record<string, unknown>>[];
  claimBindingRejections: readonly Readonly<Record<string, unknown>>[];
  constrainedSymbols: readonly string[];
  obligations: Readonly<Record<string, unknown>>;
  gaps: readonly string[];
}>;

/**
 * Compile-time mapped specification of every registered SWI-Prolog JSON-RPC
 * command (`packages/core/src/rpc_server.pl`).
 */
export interface EngineRpcMethodMap {
  ping: {
    params: Readonly<Record<string, never>>;
    result: Readonly<{
      pong: true;
      protocol: string;
      methods: readonly string[];
    }>;
  };
  list_methods: {
    params: Readonly<Record<string, never>>;
    result: Readonly<{
      methods: readonly string[];
    }>;
  };
  get_entity: {
    params: Readonly<{
      id: string;
      /** Include `proof_receipts` and `semantic_inventory`. Default `true`. */
      includeHeavy?: boolean;
    }>;
    result: Readonly<
      { found: true; entity: RpcEntityRecord } | { found: false; entity: null }
    >;
  };
  list_entities: {
    params: RpcListEntitiesParams;
    result: RpcListEntitiesResult;
  };
  list_relationships: {
    params: RpcListRelationshipsParams;
    result: RpcListRelationshipsResult;
  };
  entity_ids: {
    params: Readonly<{ type?: string }>;
    result: Readonly<{ ids: readonly string[] }>;
  };
  storage_status: {
    params: Readonly<Record<string, never>>;
    result: Readonly<Record<string, unknown>>;
  };
  save: {
    params: Readonly<Record<string, never>>;
    result: Readonly<{ saved: true }>;
  };
  retract_source: {
    params: Readonly<{ source: string }>;
    result: Readonly<{ retracted: number; source: string }>;
  };
  derive_obligations: {
    params: RpcDeriveObligationsParams;
    result: RpcDeriveObligationsResult;
  };
  adr_proof_status: {
    params: RpcAdrProofStatusParams;
    result: RpcAdrProofStatusResult;
  };
}

export type EngineRpcMethod = keyof EngineRpcMethodMap;
export type EngineRpcParams<M extends EngineRpcMethod> =
  EngineRpcMethodMap[M]["params"];
export type EngineRpcResult<M extends EngineRpcMethod> =
  EngineRpcMethodMap[M]["result"];

export type EngineRpcResponse<M extends EngineRpcMethod> =
  | Readonly<{ ok: true; result: EngineRpcResult<M> }>
  | Readonly<{ ok: false; error: KibiRpcError }>;

/**
 * The methods a client of the engine daemon may forward. A method that is not
 * listed here never reaches Prolog through the daemon, so a new method is
 * private until someone adds it.
 */
export const FORWARDED_RPC_METHODS: ReadonlySet<EngineRpcMethod> =
  new Set<EngineRpcMethod>([
    "ping",
    "list_methods",
    "get_entity",
    "list_entities",
    "list_relationships",
    "entity_ids",
    "storage_status",
    "derive_obligations",
    "adr_proof_status",
  ]);

const MUTATING_RPC_METHODS: ReadonlySet<EngineRpcMethod> = new Set([
  "save",
  "retract_source",
]);

export function isMutatingRpcMethod(method: EngineRpcMethod): boolean {
  return MUTATING_RPC_METHODS.has(method);
}
