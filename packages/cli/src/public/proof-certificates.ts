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

/**
 * Builders for the kibi.code-certificate.v1 a certificate-kind proof contract
 * leaves for `kibi prove`. A test builds its certificate and writes it with
 * writeCodeCertificate; outside `kibi prove` the write is a no-op, so the same
 * test runs unchanged in an ordinary test run. Kibi re-checks every
 * certificate at ingest and again whenever it reports evidence, so a
 * certificate only records what the test did; it never vouches for itself.
 */

import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { evaluateSourceCode } from "../operations/proof/source-code-readers.js";
import {
  CODE_CERTIFICATE_VERSION,
  type CaseWitnessObservation,
  caseWitnessErrors,
} from "./proof-protocol.js";
import {
  type SourceModel,
  type SourceSpec,
  describeSource,
  readSource,
} from "./proof-sources.js";

export type { SourceModel, SourceSpec } from "./proof-sources.js";

/** Where `kibi prove` asks a run to leave its certificates. */
export const PROOF_CERTIFICATES_ENV = "KIBI_PROOF_CERTIFICATES";

export type CodeCertificate = Readonly<Record<string, unknown>> &
  Readonly<{
    version: typeof CODE_CERTIFICATE_VERSION;
    kind:
      | "exhaustive"
      | "typecheck"
      | "arithmetic"
      | "smt"
      | "rule"
      | "state_machine"
      | "regex"
      | "source"
      | "dependency_boundary"
      | "conformance_matrix"
      | "metamorphic"
      | "fault_recovery";
    test_id: string;
  }>;

export type ArchitecturalCertificateInput =
  | Readonly<{
      kind: "dependency_boundary";
      test_id: string;
      layers: readonly string[];
      allowed_edges: readonly (readonly [string, string])[];
      observed_edges: readonly (readonly [string, string])[];
      violations?: readonly string[];
    }>
  | Readonly<{
      kind: "conformance_matrix";
      test_id: string;
      implementations: readonly string[];
      cases: readonly string[];
      results: readonly Readonly<{
        implementation: string;
        case: string;
        passed: boolean;
      }>[];
    }>
  | Readonly<{
      kind: "metamorphic";
      test_id: string;
      relation: string;
      trials: number;
      seed: number;
      counterexamples: readonly Readonly<Record<string, unknown>>[];
    }>
  | Readonly<{
      kind: "fault_recovery";
      test_id: string;
      fault_kind: string;
      injected_at: string;
      recovered: boolean;
      invariant_preserved: boolean;
    }>;

function compareCodePoints(left: string, right: string): number {
  const a = Array.from(left, (char) => char.codePointAt(0) ?? 0);
  const b = Array.from(right, (char) => char.codePointAt(0) ?? 0);
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return a.length - b.length;
}

const JSON_ESCAPES: Readonly<Record<string, string>> = {
  '"': '\\"',
  "\\": "\\\\",
  "\b": "\\b",
  "\f": "\\f",
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

function canonicalString(value: string): string {
  let out = '"';
  for (let index = 0; index < value.length; index++) {
    const char = value[index] as string;
    const unit = value.charCodeAt(index);
    const escaped = JSON_ESCAPES[char];
    if (escaped !== undefined) out += escaped;
    else if (unit >= 0x20 && unit <= 0x7e) out += char;
    else out += `\\u${unit.toString(16).padStart(4, "0")}`;
  }
  return `${out}"`;
}

/**
 * The canonical JSON of a certificate, byte for byte what
 * code_certificates.pl hashes: keys sorted by code point, no whitespace,
 * non-ASCII and control characters as \u escapes of UTF-16 code units.
 */
export function canonicalCertificateJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value))
    return `[${value.map(canonicalCertificateJson).join(",")}]`;
  if (typeof value === "object")
    return `{${Object.keys(value)
      .sort(compareCodePoints)
      .map(
        (key) =>
          `${canonicalString(key)}:${canonicalCertificateJson((value as Record<string, unknown>)[key])}`,
      )
      .join(",")}}`;
  if (typeof value === "string") return canonicalString(value);
  return JSON.stringify(value);
}

/** The sha256 a receipt records for its certificate. */
export function certificateDigest(certificate: unknown): string {
  return createHash("sha256")
    .update(canonicalCertificateJson(certificate), "utf8")
    .digest("hex");
}

export type ExhaustiveResult = Readonly<{
  member: string;
  outcome: "passed" | "failed";
  message?: string;
}>;

/**
 * Run `check` on every member of a finite domain and record each outcome.
 * `members` must be the domain as the code defines it (import it from its
 * source, never restate it): Kibi rejects the certificate unless the proof
 * file imports the contract's domain_source symbol.
 */
export async function exhaustiveCertificate<T>(input: {
  testId: string;
  domain: Readonly<{ symbolId: string; members: Iterable<T> }>;
  key?: (member: T) => string;
  check: (member: T) => void | Promise<void>;
}): Promise<CodeCertificate> {
  const key = input.key ?? ((member: T) => String(member));
  const members = [...input.domain.members];
  const results: ExhaustiveResult[] = [];
  for (const member of members) {
    try {
      await input.check(member);
      results.push({ member: key(member), outcome: "passed" });
    } catch (error) {
      results.push({
        member: key(member),
        outcome: "failed",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "exhaustive",
    test_id: input.testId,
    domain: {
      symbol_id: input.domain.symbolId,
      members: members.map(key),
    },
    results,
  };
}

/** The members an exhaustive certificate records as failed. */
export function failedMembers(certificate: CodeCertificate): string[] {
  const results = Array.isArray(certificate.results)
    ? (certificate.results as ExhaustiveResult[])
    : [];
  return results
    .filter((result) => result.outcome !== "passed")
    .map((result) =>
      result.message ? `${result.member}: ${result.message}` : result.member,
    );
}

/**
 * A type checker accepted `witnessPath`, a file that fails to compile when a
 * member of the domain goes unhandled (an exhaustive switch ending in a
 * `never` assignment, or a mapped type over the domain).
 */
export function typecheckCertificate(input: {
  testId: string;
  domainSymbolId: string;
  witnessPath: string;
  workspaceRoot?: string;
  compiler: Readonly<{ name: string; version: string }>;
  accepted: boolean;
}): CodeCertificate {
  const absolute = path.resolve(
    input.workspaceRoot ?? process.cwd(),
    input.witnessPath,
  );
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "typecheck",
    test_id: input.testId,
    domain: { symbol_id: input.domainSymbolId },
    witness: {
      path: input.witnessPath,
      sha256: createHash("sha256")
        .update(readFileSync(absolute, "utf8"))
        .digest("hex"),
    },
    compiler: { ...input.compiler },
    outcome: input.accepted ? "passed" : "failed",
  };
}

export type ArithmeticConstraint = Readonly<{
  operator: "eq" | "neq" | "lt" | "lte" | "gt" | "gte";
  value: number;
}>;

/**
 * A claim about one numeric variable that Kibi decides exactly: the
 * assumptions must be satisfiable and must entail the claim for every value
 * of the variable, not only the values a test happened to try.
 */
export function arithmeticCertificate(input: {
  testId: string;
  variable: string;
  valueType: "int" | "real";
  assumptions: readonly ArithmeticConstraint[];
  claim: ArithmeticConstraint;
}): CodeCertificate {
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "arithmetic",
    test_id: input.testId,
    variable: input.variable,
    value_type: input.valueType,
    assumptions: input.assumptions.map((row) => ({ ...row })),
    claim: { ...input.claim },
  };
}

/**
 * An SMT-LIB query whose unsat answer proves the claim (the query asserts
 * the claim's negation). Kibi re-runs the named solver on the query.
 */
export function smtCertificate(input: {
  testId: string;
  solver: Readonly<{ name: "z3" | "cvc5"; version: string }>;
  query: string;
  result: string;
}): CodeCertificate {
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "smt",
    test_id: input.testId,
    solver: { ...input.solver },
    query: input.query,
    result: input.result,
  };
}

const certificateText = (value: unknown) =>
  typeof value === "string" ? value : String(value);

/** A finite domain a rule certificate ranges over. */
export type RuleDomain = Readonly<{
  /** The domain's symbol; omit it for a domain the contract reads from a source. */
  symbolId?: string;
  members: Iterable<unknown>;
}>;

/** A predicate the code decides, and the argument types it takes. */
export type RulePredicate = Readonly<{
  symbolId: string;
  argTypes: readonly string[];
  decide: (...args: never[]) => boolean | Promise<boolean>;
}>;

/**
 * Call every predicate on every combination of its argument domains and
 * record what the code decides. Import the domains and functions from their
 * source (never restate them): Kibi evaluates the same exports at ingest and
 * rejects a certificate whose tables differ, then model checks each claim's
 * rule, predicate or set fact against the tables.
 */
export async function ruleCertificate(input: {
  testId: string;
  domains: Readonly<Record<string, RuleDomain>>;
  predicates: Readonly<Record<string, RulePredicate>>;
}): Promise<CodeCertificate> {
  const values: Record<string, unknown[]> = {};
  const domains: Record<string, { symbol_id?: string; members: string[] }> = {};
  for (const [type, domain] of Object.entries(input.domains)) {
    values[type] = [...domain.members];
    domains[type] = {
      ...(domain.symbolId !== undefined ? { symbol_id: domain.symbolId } : {}),
      members: values[type].map(certificateText),
    };
  }
  const predicates: Record<
    string,
    {
      symbol_id: string;
      arg_types: string[];
      rows: { args: string[]; value?: boolean; error?: string }[];
    }
  > = {};
  for (const [name, predicate] of Object.entries(input.predicates)) {
    const lists = predicate.argTypes.map((type) => {
      const list = values[type];
      if (list === undefined)
        throw new Error(`no domain for argument type ${type} of ${name}`);
      return list;
    });
    const rows: { args: string[]; value?: boolean; error?: string }[] = [];
    const count = lists.reduce((product, list) => product * list.length, 1);
    for (let index = 0; index < count; index++) {
      let rest = index;
      const tuple: unknown[] = [];
      for (let position = lists.length - 1; position >= 0; position--) {
        const list = lists[position] as unknown[];
        tuple[position] = list[rest % list.length];
        rest = Math.floor(rest / list.length);
      }
      const args = tuple.map(certificateText);
      try {
        const value = await (
          predicate.decide as (...args: unknown[]) => unknown
        )(...tuple);
        rows.push(
          typeof value === "boolean"
            ? { args, value }
            : { args, error: `returned ${typeof value}, not a boolean` },
        );
      } catch (error) {
        rows.push({
          args,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    predicates[name] = {
      symbol_id: predicate.symbolId,
      arg_types: [...predicate.argTypes],
      rows,
    };
  }
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "rule",
    test_id: input.testId,
    domains,
    predicates,
  };
}

/** The calls of a rule certificate that threw or returned a non-boolean. */
export function failedCalls(certificate: CodeCertificate): string[] {
  const predicates = (certificate.predicates ?? {}) as Record<
    string,
    { rows?: { args: string[]; error?: string }[] }
  >;
  return Object.entries(predicates).flatMap(([name, table]) =>
    (table.rows ?? [])
      .filter((row) => row.error !== undefined)
      .map((row) => `${name}(${row.args.join(", ")}): ${row.error}`),
  );
}

type Transitions =
  | ReadonlyMap<unknown, unknown>
  | Readonly<Record<string, unknown>>
  | readonly unknown[]
  | ((state: never, event: never) => unknown);

function nextStates(next: unknown): unknown[] {
  if (next === null || next === undefined || next === false) return [];
  if (Array.isArray(next)) return next;
  if (next instanceof Set) return [...next];
  if (next instanceof Map) return [...next.values()];
  if (typeof next === "object") return Object.values(next);
  return [next];
}

/**
 * Record a state machine as the code defines it: a transition table (an
 * object or Map from each state to its next state, states, or event map; or
 * a list of [from, to] pairs) or a next-state function called on every state
 * and event (a throw, null or undefined means no transition). Kibi reads the
 * same exports at ingest and checks each claim's transitions, reachability,
 * initial and terminal states against the machine.
 */
export async function stateMachineCertificate(input: {
  testId: string;
  symbolId: string;
  transitions: Transitions;
  /** For a next-state function: the states and events it is called on. */
  states?: Iterable<unknown>;
  events?: Iterable<unknown>;
  initial?: unknown;
}): Promise<CodeCertificate> {
  const states = new Set<string>();
  const edges = new Map<string, [string, string]>();
  const edge = (from: unknown, to: unknown) => {
    const pair: [string, string] = [certificateText(from), certificateText(to)];
    states.add(pair[0]);
    states.add(pair[1]);
    edges.set(pair.join("\u0000"), pair);
  };
  const table = input.transitions;
  if (typeof table === "function") {
    const events = [...(input.events ?? [])];
    for (const state of input.states ?? []) {
      states.add(certificateText(state));
      for (const event of events) {
        let next: unknown;
        try {
          next = await (table as (state: unknown, event: unknown) => unknown)(
            state,
            event,
          );
        } catch {
          continue;
        }
        for (const target of nextStates(next)) edge(state, target);
      }
    }
  } else if (Array.isArray(table)) {
    for (const entry of table as unknown[]) {
      if (Array.isArray(entry) && entry.length === 2) edge(entry[0], entry[1]);
      else if (entry !== null && typeof entry === "object")
        edge((entry as { from: unknown }).from, (entry as { to: unknown }).to);
    }
  } else {
    const entries =
      table instanceof Map
        ? [...table.entries()]
        : Object.entries(table as Record<string, unknown>);
    for (const [from, next] of entries) {
      states.add(certificateText(from));
      for (const target of nextStates(next)) edge(from, target);
    }
  }
  const initial =
    input.initial === undefined
      ? undefined
      : (typeof input.initial === "object" && input.initial !== null
          ? [...(input.initial as Iterable<unknown>)]
          : [input.initial]
        )
          .map(certificateText)
          .sort();
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "state_machine",
    test_id: input.testId,
    machine: {
      symbol_id: input.symbolId,
      states: [...states].sort(),
      transitions: [...edges.values()].sort((a, b) =>
        a.join("\u0000") < b.join("\u0000") ? -1 : 1,
      ),
      ...(initial !== undefined ? { initial } : {}),
    },
  };
}

/**
 * Record the pattern (a RegExp) or string constant a string claim is about.
 * Kibi reads the same export at ingest and decides the claim exactly: a
 * pattern's language against the fact's, or the string against the fact.
 */
export function regexCertificate(input: {
  testId: string;
  symbolId: string;
  value: RegExp | string;
}): CodeCertificate {
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "regex",
    test_id: input.testId,
    pattern:
      typeof input.value === "string"
        ? { symbol_id: input.symbolId, type: "string", value: input.value }
        : {
            symbol_id: input.symbolId,
            type: "regexp",
            source: input.value.source,
            flags: input.value.flags,
            flavor: "js",
          },
  };
}

/**
 * The certificate of a source proof. Kibi reads the contract's source
 * itself at ingest and stores its own read, so the run only names the test
 * and, optionally, the source (which must be the contract's). A run may also
 * leave nothing: a passed source proof needs no certificate from the test.
 */
export function sourceCertificate(input: {
  testId: string;
  source?: SourceSpec;
}): CodeCertificate {
  return {
    version: CODE_CERTIFICATE_VERSION,
    kind: "source",
    test_id: input.testId,
    ...(input.source !== undefined ? { source: input.source } : {}),
  };
}

/**
 * Read a project source the way Kibi does at ingest: the members (and the
 * tables, objects or routes) of a JSON or YAML file, a glob, an OpenAPI
 * document, the references the code makes, a data schema, a route table or
 * a validator. A rule proof whose contract reads a domain from a source
 * uses this to range its predicates over the same members.
 */
export async function readProjectSource(
  source: SourceSpec,
  workspaceRoot: string = process.cwd(),
): Promise<SourceModel> {
  const read = await readSource(workspaceRoot, source, evaluateSourceCode);
  if (!read.ok)
    throw new Error(
      `Kibi could not read ${describeSource(source)}: ${read.reason}`,
    );
  return read.model;
}

/**
 * Leave the certificate where `kibi prove` reads it. Returns the file written,
 * or null outside a `kibi prove` run.
 */
export function writeCodeCertificate(
  certificate: CodeCertificate,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const directory = env[PROOF_CERTIFICATES_ENV];
  if (directory === undefined || directory.trim() === "") return null;
  mkdirSync(directory, { recursive: true });
  const file = path.join(
    directory,
    `${certificate.test_id.replace(/[^A-Za-z0-9._-]/g, "_")}.json`,
  );
  writeFileSync(file, `${JSON.stringify(certificate, null, 2)}\n`, "utf8");
  return file;
}

/** Where `kibi prove` asks a run to leave its case witnesses (JSON Lines). */
export const PROOF_CASE_WITNESSES_ENV = "KIBI_PROOF_CASE_WITNESSES";

/**
 * Record one observation: an input the test ran and the outcome it saw.
 * Appends one JSON line to `<test_id>.jsonl` in the directory `kibi prove`
 * named, so a test with many cases or parallel workers needs no
 * coordination. Returns the file, or null outside a `kibi prove` run. Throws
 * on an invalid observation so the test author sees it.
 */
export function recordCaseWitness(
  observation: CaseWitnessObservation,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const problems = caseWitnessErrors(observation);
  if (problems.length > 0)
    throw new Error(`invalid case witness: ${problems.join("; ")}`);
  const directory = env[PROOF_CASE_WITNESSES_ENV];
  if (directory === undefined || directory.trim() === "") return null;
  mkdirSync(directory, { recursive: true });
  const file = path.join(
    directory,
    `${observation.test_id.replace(/[^A-Za-z0-9._-]/g, "_")}.jsonl`,
  );
  appendFileSync(file, `${JSON.stringify(observation)}\n`, "utf8");
  return file;
}

/**
 * Build a typed architectural proof certificate (`dependency_boundary`,
 * `conformance_matrix`, `metamorphic`, or `fault_recovery`) matching
 * `code_certificates.pl`.
 */
export function buildArchitecturalCertificate(
  input: ArchitecturalCertificateInput,
): CodeCertificate {
  if (input.kind === "dependency_boundary") {
    const allowedSet = new Set(input.allowed_edges.map(([a, b]) => `${a}->${b}`));
    const computedViolations =
      input.violations ??
      input.observed_edges
        .filter(([a, b]) => a !== b && !allowedSet.has(`${a}->${b}`))
        .map(([a, b]) => `${a}->${b}`);
    return {
      version: CODE_CERTIFICATE_VERSION,
      kind: "dependency_boundary",
      test_id: input.test_id,
      layers: [...input.layers],
      allowed_edges: input.allowed_edges.map(([a, b]) => [a, b]),
      observed_edges: input.observed_edges.map(([a, b]) => [a, b]),
      violations: [...computedViolations],
    };
  }
  return {
    version: CODE_CERTIFICATE_VERSION,
    ...input,
  };
}
