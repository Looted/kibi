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

import { existsSync } from "node:fs";
import path from "node:path";
import {
  evaluateDomain,
  loadSymbol,
} from "../../operations/proof/code-certificates.js";
import {
  type CodeTrace,
  type RawCodeTrace,
  relativeTrace,
  traceTouches,
} from "../../operations/proof/code-trace.js";
import { readKbManifest } from "../../utils/kb-manifest.js";
import type { Violation } from "../../utils/rule-registry.js";
import { PROOF_RECEIPT_MAX_AGE_SECONDS } from "../proof-receipt.js";
import { runOperationJsonQuery, toPrologAtom } from "./prolog-json.js";
import type { OperationContext } from "./runtime-types.js";
import { readWorkspaceSnapshot } from "./workspace-snapshot.js";

/**
 * The schema version from which a set fact that names a code-read domain
 * must cover every member of it; no earlier KB can carry domain_source, so
 * the upgrade rewrites nothing.
 */
export const DOMAIN_COVERAGE_SCHEMA_VERSION = 23;

/** A requirement that names a domain's members must cover every member. */
export const DOMAIN_MEMBER_UNCOVERED_RULE = "domain-member-uncovered";

/** The members of a domain as the code defines it, or why they cannot be read. */
export type DomainRead =
  | Readonly<{
      ok: true;
      members: readonly string[];
      /** What the read loaded, observed while the code ran; absent when it could not be observed. */
      trace?: CodeTrace;
    }>
  | Readonly<{
      ok: false;
      reason: string;
      /** The symbol's source file is not in the code being read. */
      missingFile?: true;
      trace?: undefined;
    }>;

/** One set fact of a requirement that names a code-read domain. */
export type DomainFactRow = Readonly<{
  factId: string;
  subject: string;
  property: string;
  /** The symbol whose export is the domain. */
  source: string;
  /** The field of each record that names its member; empty for none. */
  field: string;
  /** The members the fact's value_set names. */
  named: readonly string[];
  /** The requirement's tests with the state of their receipts. */
  tests: readonly Readonly<{ testId: string; state: string }>[];
  /** Each member a test recorded a case witness for. */
  witnessed: readonly Readonly<{
    member: string;
    outcome: string;
    testId: string;
    state: string;
  }>[];
}>;

export type DomainRequirementRow = Readonly<{
  requirementId: string;
  facts: readonly DomainFactRow[];
}>;

export type DomainCoverageOptions = Readonly<{
  /** Receipts older than the code no longer defer the witness check. */
  freshEvidence?: boolean;
  checkedAt?: string;
  snapshotEvidence?: Awaited<ReturnType<typeof readWorkspaceSnapshot>>;
  /**
   * Judge only these requirements, plus every requirement whose domain
   * source lies in `files` (the staged gate judges what a commit touches).
   */
  scope?: Readonly<{
    requirementIds: ReadonlySet<string>;
    files: ReadonlySet<string>;
    /** Domain-bound facts the commit stages: their requirements are judged. */
    factIds: ReadonlySet<string>;
  }>;
  /**
   * Where the code is read from, when it is not the workspace: the staged
   * gate reads the domains from the staged tree, never the working tree.
   * Called with the file a domain is read from, and only when one is read.
   * A read that fails from a bounded copy is tried again from the
   * `completeRoot` before it is reported unreadable.
   */
  codeRoot?: (sourceFile: string) => string;
  /**
   * The root holding every tracked file, for a domain read from a bounded
   * copy that proved incomplete; null when the root read from already was.
   */
  completeRoot?: (sourceFile: string) => string | null;
  /**
   * Whether the root a read ran from differs from the tracked code where the
   * read looked (a path it probed that the root lacks, a directory it listed
   * that holds fewer entries): a bounded copy that was incomplete.
   */
  differs?: (trace: CodeTrace, root: string) => boolean;
  /**
   * The files a domain's file imports, as the code being read has them: a
   * member added in one of them changes the domain, so a commit that stages
   * one brings the requirement into scope.
   */
  dependencies?: (sourceFile: string) => readonly string[];
  /**
   * The symbols as the commit stages them, by id: the file and export a
   * domain is read from come from the staged manifest, not the store, which
   * keeps the old path of a moved file until the next sync.
   */
  symbols?: ReadonlyMap<
    string,
    Readonly<{ title: string; sourceFile: string }>
  >;
}>;

/** The domain-bound set facts of every current requirement, with their witnesses. */
export async function readDomainCoverageRows(
  context: OperationContext,
  snapshotEvidence?: Awaited<ReturnType<typeof readWorkspaceSnapshot>>,
  checkedAt: string = context.clock().toISOString(),
): Promise<readonly DomainRequirementRow[]> {
  const prolog = context.prolog ?? (await context.ensureProlog?.());
  if (prolog === undefined) return [];
  const evidence = snapshotEvidence ?? (await readWorkspaceSnapshot(context));
  const snapshot = evidence.available ? evidence.snapshot.hash : "unknown";
  const { perContractTestBindings } = await import("./specs/reporting.js");
  const bindings = await perContractTestBindings({ ...context, prolog });
  const goal = `discovery:domain_coverage_json(all, ${bindings === null ? "strict_snapshot, _{}" : `per_contract, ${bindings}`}, ${toPrologAtom(snapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`;
  const payload = await runOperationJsonQuery<{
    requirements?: readonly DomainRequirementRow[];
  }>(prolog, "discovery.pl", goal, "Domain coverage evaluation");
  return payload.requirements ?? [];
}

/** The reserved key of the proof bindings that carries the code-read domains. */
export const DOMAIN_MEMBERS_BINDING_KEY = "$domain_members";

/**
 * The members of every code-read domain the current requirements name, as
 * the entries of the proof bindings dict (key `source|field`, a list of
 * members or `unreadable`), or null when none names one. Read once per
 * operation, the way a certificate reads its domain, so the proof ladder
 * can hold a requirement to the members the code has.
 */
export async function domainMembersBinding(
  context: OperationContext,
): Promise<string | null> {
  const prolog = context.prolog ?? (await context.ensureProlog?.());
  if (prolog === undefined) return null;
  const sources = await runOperationJsonQuery<
    readonly { source: string; field: string }[]
  >(
    prolog,
    "discovery.pl",
    "discovery:domain_sources_json(JsonString)",
    "Domain source listing",
  );
  if (!Array.isArray(sources) || sources.length === 0) return null;
  const entries: string[] = [];
  for (const { source, field } of sources) {
    const read = await readDomainMembers({ ...context, prolog }, source, field);
    const value = read.ok
      ? `[${read.members.map((member) => JSON.stringify(member)).join(", ")}]`
      : "unreadable";
    entries.push(`${toPrologAtom(`${source}|${field}`)}: ${value}`);
  }
  return entries.join(", ");
}

/**
 * The members of the domain a symbol's export defines, read from the code
 * the way a certificate's domain_source is: Kibi imports the file itself.
 */
export async function readDomainMembers(
  context: OperationContext,
  source: string,
  field: string,
  options: Pick<
    DomainCoverageOptions,
    "codeRoot" | "completeRoot" | "symbols" | "differs"
  > = {},
): Promise<DomainRead> {
  const symbol =
    options.symbols?.get(source) ?? (await loadSymbol(context, source));
  if (symbol === null || symbol.sourceFile === "")
    return {
      ok: false,
      reason: `${source} names no symbol with a source file`,
    };
  let root =
    options.codeRoot === undefined
      ? context.workspaceRoot
      : options.codeRoot(symbol.sourceFile);
  if (!existsSync(path.resolve(root, symbol.sourceFile)))
    return {
      ok: false,
      missingFile: true,
      reason: `${symbol.sourceFile}, the file ${source} records for ${symbol.title}, is not in the code`,
    };
  let observed: RawCodeTrace | undefined;
  const evaluate = (from: string) => {
    observed = undefined;
    return evaluateDomain(from, symbol.sourceFile, symbol.title, {
      ...(field === "" ? {} : { field }),
      onTrace: (trace) => {
        observed = trace;
      },
    });
  };
  let read = evaluate(root);
  // The copy a bounded read runs from is a guess at what the code loads:
  // when the read fails, or opened a tracked file the copy lacks, the whole
  // tree decides.
  const copy = root;
  // A read that failed, was not observed, could not be accounted for, or
  // looked where the copy differs from the tracked code decides nothing.
  const incomplete =
    !read.ok ||
    observed === undefined ||
    observed.opaque ||
    options.differs?.(relativeTrace(observed, [copy]), copy) === true;
  const complete = incomplete
    ? (options.completeRoot?.(symbol.sourceFile) ?? null)
    : null;
  // A read the copy could not run and the whole tree could may have used
  // data the observation cannot see (native I/O): it is judged unobserved.
  const rescued = complete !== null && !read.ok;
  if (complete !== null) {
    root = complete;
    read = evaluate(root);
  }
  if (!read.ok)
    return {
      ok: false,
      reason: `Kibi could not read ${symbol.title} in ${symbol.sourceFile}: ${read.reason}`,
    };
  if (read.members === null)
    return {
      ok: false,
      reason: `${symbol.title} in ${symbol.sourceFile} holds members that are not plain values; name the field that holds each member's name with domain_field`,
    };
  return {
    ok: true,
    members: [...new Set(read.members)].sort(),
    ...(observed === undefined || rescued
      ? {}
      : { trace: relativeTrace(observed, [root, context.workspaceRoot]) }),
  };
}

function list(members: readonly string[]): string {
  const shown = members.slice(0, 8).join(", ");
  return members.length > 8 ? `${shown} (+${members.length - 8} more)` : shown;
}

/** What one domain-bound fact fails to cover; empty lists when it covers the domain. */
export function domainGaps(
  fact: DomainFactRow,
  domain: readonly string[],
  freshEvidence: boolean,
): Readonly<{
  notNamed: readonly string[];
  notInDomain: readonly string[];
  unwitnessed: readonly string[];
  witnessDeferred: boolean;
}> {
  const named = new Set(fact.named);
  const inDomain = new Set(domain);
  const passed = fact.tests.some((test) => test.state === "passed");
  const stale = fact.tests.some((test) => test.state === "stale");
  // Receipts older than the code carry no observations: until kibi prove
  // runs again, only the names can be judged (the evidence floor's
  // pending re-proof). --fresh-evidence judges the receipts as they are.
  const witnessDeferred = !freshEvidence && !passed && stale;
  const witnessed = new Set(
    fact.witnessed
      .filter((entry) => entry.state === "passed" && entry.outcome !== "error")
      .map((entry) => entry.member),
  );
  return {
    notNamed: domain.filter((member) => !named.has(member)),
    notInDomain: fact.named.filter((member) => !inDomain.has(member)),
    unwitnessed: witnessDeferred
      ? []
      : domain.filter((member) => !witnessed.has(member)),
    witnessDeferred,
  };
}

/** One finding per domain-bound fact that does not cover its domain. */
export function domainCoverageViolations(
  requirementId: string,
  fact: DomainFactRow,
  read: DomainRead,
  freshEvidence: boolean,
): Violation[] {
  const where = `${requirementId} names the members of ${fact.source}${fact.field === "" ? "" : ` (${fact.field})`} in ${fact.factId}`;
  if (!read.ok)
    return [
      {
        rule: DOMAIN_MEMBER_UNCOVERED_RULE,
        entityId: requirementId,
        description: `${where}, but the domain cannot be read: ${read.reason}`,
        suggestion: read.missingFile
          ? `Record where ${fact.source} is now: update its sourceFile in .kb/symbols.yaml (kb_upsert) to the file that exports it, or restore the file.`
          : `Point domain_source of ${fact.factId} at a symbol whose export Kibi can read statically (an exported array, set, enum or object, or a catalog with domain_field), or remove domain_source and say in the requirement why its list is not the code's.`,
        evidence: {
          factId: fact.factId,
          source: fact.source,
          reason: read.reason,
        },
      },
    ];
  const gaps = domainGaps(fact, read.members, freshEvidence);
  if (
    gaps.notNamed.length === 0 &&
    gaps.notInDomain.length === 0 &&
    gaps.unwitnessed.length === 0
  )
    return [];
  const parts = [
    gaps.notNamed.length > 0
      ? `the code also has ${list(gaps.notNamed)}, which the fact does not name`
      : "",
    gaps.notInDomain.length > 0
      ? `the fact names ${list(gaps.notInDomain)}, which the code no longer has`
      : "",
    gaps.unwitnessed.length > 0
      ? `no passing test records a case witness for ${list(gaps.unwitnessed)}`
      : "",
  ].filter((part) => part !== "");
  return [
    {
      rule: DOMAIN_MEMBER_UNCOVERED_RULE,
      entityId: requirementId,
      description: `${where}; ${parts.join("; ")}`,
      suggestion: `Cover every member of ${fact.source}: keep value_set of ${fact.factId} equal to the code's members, and have a test of ${requirementId} call recordCaseWitness({ version: "kibi.case-witness.v1", test_id, subject: "${fact.subject}", property: "${fact.property}", value: <member>, outcome: "success" }) for each member, then run kibi prove --test for it. Do not drop a member from the fact to clear the finding unless the code no longer has it.`,
      evidence: {
        factId: fact.factId,
        source: fact.source,
        members: read.members,
        notNamed: gaps.notNamed,
        notInDomain: gaps.notInDomain,
        unwitnessed: gaps.unwitnessed,
        tests: fact.tests,
      },
    },
  ];
}

/** What judging needs from the code: a domain's members and its source file. */
export type DomainReaders = Readonly<{
  members(source: string, field: string): Promise<DomainRead>;
  /** The file a domain is read from, then the files it imports. */
  sourceFiles(source: string): Promise<readonly string[]>;
}>;

/**
 * One finding per domain-bound fact that does not cover its domain. Each
 * export is read once however many facts name it, and with a scope only the
 * facts it touches are read at all.
 */
export async function judgeDomainCoverage(
  rows: readonly DomainRequirementRow[],
  readers: DomainReaders,
  options: Pick<DomainCoverageOptions, "freshEvidence" | "scope"> = {},
): Promise<Violation[]> {
  const findings: Violation[] = [];
  const reads = new Map<string, Promise<DomainRead>>();
  const readOnce = (fact: DomainFactRow): Promise<DomainRead> => {
    const key = `${fact.source}\u0000${fact.field}`;
    let read = reads.get(key);
    if (read === undefined) {
      read = readers.members(fact.source, fact.field);
      reads.set(key, read);
    }
    return read;
  };
  // A file the domain's source is not in names nothing that was loaded.
  const touchedByRead = async (
    pending: Promise<DomainRead>,
    staged: ReadonlySet<string>,
  ): Promise<boolean> => {
    const read = await pending;
    return (
      !(!read.ok && read.missingFile === true) &&
      traceTouches(read.trace, staged)
    );
  };
  for (const row of rows) {
    for (const fact of row.facts) {
      const scope = options.scope;
      // A fact the commit does not name or import is still judged when the
      // read itself loaded something the commit stages: what the code
      // opened, observed as it ran, decides where the imports are not seen.
      if (
        scope !== undefined &&
        !scope.requirementIds.has(row.requirementId) &&
        !scope.factIds.has(fact.factId) &&
        !(await readers.sourceFiles(fact.source)).some((file) =>
          scope.files.has(file),
        ) &&
        // Nothing staged: nothing can have changed what the code loads.
        (scope.files.size === 0 ||
          !(await touchedByRead(readOnce(fact), scope.files)))
      )
        continue;
      const read = readOnce(fact);
      findings.push(
        ...domainCoverageViolations(
          row.requirementId,
          fact,
          await read,
          options.freshEvidence === true,
        ),
      );
    }
  }
  return findings;
}

/** Evaluate the domain-member-uncovered rule from schema 23. */
export async function collectDomainCoverageViolations(
  context: OperationContext,
  rules: ReadonlySet<string>,
  options: DomainCoverageOptions = {},
): Promise<Violation[]> {
  if (!rules.has(DOMAIN_MEMBER_UNCOVERED_RULE) || context.prolog === undefined)
    return [];
  const schemaVersion = readKbManifest(context.workspaceRoot)?.schemaVersion;
  if (
    schemaVersion === undefined ||
    schemaVersion < DOMAIN_COVERAGE_SCHEMA_VERSION
  )
    return [];
  return judgeDomainCoverage(
    await readDomainCoverageRows(
      context,
      options.snapshotEvidence,
      options.checkedAt,
    ),
    {
      members: (source, field) =>
        readDomainMembers(context, source, field, options),
      sourceFiles: async (source) => {
        const file =
          (options.symbols?.get(source) ?? (await loadSymbol(context, source)))
            ?.sourceFile ?? "";
        return [file, ...(options.dependencies?.(file) ?? [])];
      },
    },
    options,
  );
}
