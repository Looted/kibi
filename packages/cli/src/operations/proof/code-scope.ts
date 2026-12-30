/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { join } from "node:path";
import { resolveBoundSymbolScope } from "../../extractors/manifest.js";
import { normalizeEntityId, parseTriples } from "../../prolog/codec.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import { receiptBindingHash } from "../../public/proof-fingerprint.js";
import { type SourceSpec, sourceDependencies } from "../../public/proof-sources.js";
import {
  type ProofContract,
  optionalProofContractFields,
} from "../../public/proof-protocol.js";
import { normalizeRepoRelativePath } from "../../utils/repo-relative-path.js";
import { resolveContainedSourcePath } from "../mutation/source-authoring.js";
import { removeFrontmatterBlock } from "./receipt-document.js";

/**
 * Which symbols a proof receipt's per-contract binding covers. Receipt ingest
 * (which writes `binding_hash`) and coverage (which checks it) must derive
 * the same set, so both go through this module:
 *
 * - the contract's required proof symbols (the test's own executable code),
 * - any symbols the test declares in `proof_bindings`,
 * - every production symbol linked `covered_by` this test.
 *
 * Editing any of those symbols' source files changes the binding hash, so the
 * receipt goes stale until the test is proven again on the new code.
 */
export function receiptCodeScopeSymbolIds(
  contract: unknown,
  bindings: unknown,
  coveredBySymbols: readonly string[],
): string[] {
  const ids = new Set<string>();
  // Object(contract) reads no required_proofs from null or a primitive, and
  // only the lists among them are walked.
  const requiredProofs = (Object(contract) as { required_proofs?: unknown })
    .required_proofs;
  for (const entry of [requiredProofs, bindings].filter(Array.isArray).flat()) {
    // A non-object entry has no symbol_id (Object(null) is an empty object).
    const symbolId = (Object(entry) as { symbol_id?: unknown }).symbol_id;
    if (typeof symbolId === "string" && symbolId !== "") ids.add(symbolId);
  }
  for (const symbolId of coveredBySymbols) ids.add(symbolId);
  return [...ids].sort();
}

/** Map each test id to the symbols linked `covered_by` it, in one query. */
export async function loadCoveredBySymbolsByTest(
  prolog: Pick<PrologPort, "query">,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const result = await prolog.query(
    "findall([From,To,'covered_by'], kb_relationship(covered_by, From, To), Rels)",
  );
  if (!result.success) {
    throw new Error(
      `covered_by relationship query failed: ${result.error ?? "Unknown error"}`,
    );
  }
  const byTest = new Map<string, string[]>();
  // rationale: findall always binds Rels, and text that is no list parses to no rows.
  // Stryker disable next-line StringLiteral
  for (const [rawFrom, rawTo] of parseTriples(result.bindings.Rels ?? "[]")) {
    const testId = normalizeEntityId(rawTo);
    const symbols = byTest.get(testId) ?? [];
    symbols.push(normalizeEntityId(rawFrom));
    byTest.set(testId, symbols);
  }
  return byTest;
}

function record(value: unknown): Record<string, unknown> | null {
  // null is an object too, and stays null.
  return typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown> | null)
    : null;
}

/**
 * The proof-contract projection a receipt binding hashes. Ingest validates a
 * contract and then hashes exactly this projection; coverage must hash the
 * same projection, never the raw stored value, or a cosmetic extra key would
 * make every receipt of that test silently fall back to snapshot matching.
 */
export function receiptBindingContract(raw: unknown): ProofContract | null {
  const contract = record(raw);
  if (!contract) return null;
  const requiredProofs = Array.isArray(contract.required_proofs)
    ? contract.required_proofs
    : [];
  return {
    version: contract.version as ProofContract["version"],
    integration: String(contract.integration ?? ""),
    required_proofs: requiredProofs.map((entry) => {
      const row = record(entry);
      return {
        symbol_id: String(row?.symbol_id ?? ""),
        target: String(row?.target ?? ""),
      };
    }) as unknown as ProofContract["required_proofs"],
    success_policy: contract.success_policy as ProofContract["success_policy"],
    ...optionalProofContractFields(contract),
  };
}

/**
 * The code symbols a certificate contract loads at ingest: its domain, value
 * constants, rule predicates and domains, initial states and pattern. They
 * enter the binding with the test's own scope, so editing the file a domain
 * is read from stales the receipt even when that symbol is not linked
 * covered_by the test. A symbol already in scope binds as before.
 */
export function contractCodeSymbolIds(contract: ProofContract): string[] {
  const ids = new Set<string>();
  const add = (entry: unknown) => {
    const row = record(entry);
    if (row !== null && typeof row.symbol_id === "string" && row.symbol_id !== "")
      ids.add(row.symbol_id);
  };
  add(contract.domain_source);
  add(contract.initial_source);
  add(contract.pattern_source);
  // rationale: a primitive entry has no symbol id, so the fallback's contents are never observed.
  // Stryker disable next-line ArrayDeclaration
  for (const entry of contract.value_source ?? []) add(entry);
  for (const entry of Object.values(contract.domains ?? {})) add(entry);
  for (const entry of Object.values(contract.predicate_source ?? {})) add(entry);
  return [...ids].sort();
}

/** Every project source a contract reads: its source, source counts and source domains. */
export function contractSources(contract: ProofContract): SourceSpec[] {
  const specs: SourceSpec[] = [];
  if (contract.source !== undefined) specs.push(contract.source as SourceSpec);
  for (const entry of contract.value_source ?? [])
    if ("source" in entry) specs.push(entry.source as SourceSpec);
  for (const entry of Object.values(contract.domains ?? {}))
    if ("source" in entry) specs.push(entry.source as SourceSpec);
  return specs;
}

/**
 * Whether a proof under this contract reads the project's own files. The
 * workspace snapshot leaves ignored files out, so only the binding of such a
 * test can tell whether what its receipt read has changed.
 */
export function readsProjectSource(raw: unknown): boolean {
  const contract = receiptBindingContract(raw);
  return (
    contract !== null &&
    (contractSources(contract).length > 0 ||
      contractCodeSymbolIds(contract).length > 0)
  );
}

export type ReceiptBindingInput = Readonly<{
  workspaceRoot: string;
  readFile: (absolutePath: string) => Promise<string>;
  /** The test entity: source, proof_contract and proof_bindings are read. */
  test: Readonly<Record<string, unknown>>;
  coveredBySymbols: readonly string[];
}>;

/**
 * The current per-contract binding hash of one proof-bearing test, or
 * undefined when the test has no markdown source the binding can hash.
 *
 * Ingest writes this value into `binding_hash` and coverage compares against
 * it, so both call this one function. Every input is repository-relative and
 * content-addressed: the test document is located by its normalized
 * repo-relative `source`, the code scope by normalized manifest paths, and
 * only file contents (never absolute locations) enter the hash. Receipts
 * written on a CI runner and on a developer checkout of the same commit
 * therefore carry the same binding.
 */
export async function currentReceiptBindingHash(
  input: ReceiptBindingInput,
): Promise<string | undefined> {
  return (await currentReceiptBindingHashes(input))?.[0];
}

/**
 * The binding hashes a receipt of this test may carry and still be current:
 * the current hash first, then the hash Kibi wrote before relationship links
 * left the binding (when it differs). The test document is hashed without
 * `proof_receipts` and without `links`: links to scenarios or requirements
 * change what the test is evidence for, not what the code does, so editing
 * them never stales a receipt. Receipts written under the earlier binding
 * stay current until the test's own inputs change.
 */
export async function currentReceiptBindingHashes(
  input: ReceiptBindingInput,
): Promise<readonly string[] | undefined> {
  const contract = receiptBindingContract(input.test.proof_contract);
  // rationale: without a contract the scope lookup below throws, which binds nothing too.
  // Stryker disable next-line ConditionalExpression
  if (!contract) return undefined;
  const source = input.test.source;
  // A path with trailing blanks names no file, so it binds nothing either way.
  if (typeof source !== "string" || !/\.(md|mdx)$/i.test(source))
    return undefined;
  const relative = normalizeRepoRelativePath(input.workspaceRoot, source);
  // rationale: an outside path throws when it is resolved below, which binds nothing too.
  // Stryker disable next-line ConditionalExpression
  if (relative === null) return undefined;
  try {
    const absolute = resolveContainedSourcePath(input.workspaceRoot, relative);
    const authored = await input.readFile(absolute);
    const withoutReceipts =
      removeFrontmatterBlock(authored, "proof_receipts") ?? authored;
    const withoutLinks =
      removeFrontmatterBlock(withoutReceipts, "links") ?? withoutReceipts;
    const codeScope = resolveBoundSymbolScope(
      join(input.workspaceRoot, ".kb", "symbols.yaml"),
      [
        ...receiptCodeScopeSymbolIds(
          contract,
          input.test.proof_bindings,
          input.coveredBySymbols,
        ),
        ...contractCodeSymbolIds(contract),
      ],
    );
    // A contract that reads project sources stales when what it reads
    // changes: each file's contents and the set of files a glob matches.
    const scope = [
      ...codeScope,
      ...contractSources(contract).flatMap((spec) =>
        sourceDependencies(input.workspaceRoot, spec).map((dependency) => ({
          symbolId: dependency.id,
          sourceHash: dependency.hash,
        })),
      ),
    ];
    const current = receiptBindingHash(contract, withoutLinks, scope);
    const legacy = receiptBindingHash(contract, withoutReceipts, scope);
    return legacy === current ? [current] : [current, legacy];
  }
  // rationale: an empty handler also returns undefined.
  // Stryker disable next-line BlockStatement
  catch {
    return undefined;
  }
}
