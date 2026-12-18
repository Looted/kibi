export type ProofRunOutcome =
  | "passed"
  | "failed"
  | "errored"
  | "cancelled"
  | "timed_out"
  | "interrupted"
  | "no_results";

export type ProofResultOutcome =
  | "passed"
  | "failed"
  | "timed_out"
  | "skipped"
  | "interrupted"
  | "errored";

export type ProofBindingKind = "native_case" | "aggregate_run";
export type AttemptsStatus = "complete" | "unavailable";
export type RunFailurePhase =
  | "setup"
  | "collection"
  | "execution"
  | "teardown"
  | "infrastructure";
export type SuccessPolicy =
  | "all_required_first_attempt"
  | "own_results_first_attempt";

export type ProofAttempt = Readonly<{
  outcome: ProofResultOutcome;
  duration_ms?: number;
}>;

export type ProofAttempts = Readonly<
  | { status: "complete"; entries: readonly ProofAttempt[] }
  | { status: "unavailable" }
>;

export type ProofResult = Readonly<{
  symbol_id: string;
  target: string;
  outcome: ProofResultOutcome;
  binding: ProofBindingKind;
  native_id?: string;
  attempts: ProofAttempts;
  diagnostics?: readonly string[];
}>;

export type ProducerProvenance = Readonly<{
  name: string;
  version?: string;
}>;

export type ProofEnvironment = Readonly<Record<string, unknown>>;

export type ProofRun = Readonly<{
  outcome: ProofRunOutcome;
  exit_code: number;
  started_at: string;
  finished_at: string;
  failure_phase?: RunFailurePhase;
}>;

export type ProofRunArtifact = Readonly<{
  version: "kibi.proof-run.v1";
  producer: ProducerProvenance;
  executor?: ProducerProvenance;
  command_argv: readonly string[];
  code_snapshot: string;
  environment: ProofEnvironment;
  run: ProofRun;
  proof_results: readonly ProofResult[];
  integration?: string;
  diagnostics?: readonly string[];
  certificates?: readonly Readonly<Record<string, unknown>>[];
  case_witnesses?: readonly Readonly<Record<string, unknown>>[];
}>;

export type ProofObligation = Readonly<{
  symbol_id: string;
  target: string;
}>;

export type ProofContract = Readonly<{
  version: "kibi.proof-contract.v1";
  integration: string;
  required_proofs: readonly ProofObligation[];
  success_policy: SuccessPolicy;
  kind?:
    | "e2e"
    | "example"
    | "property"
    | "exhaustive"
    | "typecheck"
    | "arithmetic"
    | "smt"
    | "rule"
    | "state_machine"
    | "regex"
    | "source";
  domain_source?: Readonly<{
    symbol_id: string;
    export?: string;
    field?: string;
    /** A SWI-Prolog predicate's argument (1-based) that names each member. */
    arg?: number;
  }>;
  witness?: Readonly<{ path: string }>;
  constraint_source?: Readonly<{ fact_ids: readonly string[] }>;
  value_source?: readonly (
    | Readonly<{
        symbol_id: string;
        export?: string;
        /** A SWI-Prolog predicate's argument (1-based) that holds the value. */
        arg?: number;
        /** value (default): the export is a number; count: the size of a list, set, map or object. */
        measure?: "value" | "count";
      }>
    | Readonly<{
        /** A project source whose members Kibi counts. */
        source: ProofSourceSpec;
        measure: "count";
      }>
  )[];
  proves?: readonly string[];
  predicate_source?: Readonly<
    Record<
      string,
      Readonly<{
        symbol_id: string;
        export?: string;
        /** The predicate is a test harness driving these code symbols. */
        harness_for?: readonly string[];
      }>
    >
  >;
  domains?: Readonly<
    Record<
      string,
      | Readonly<{ symbol_id: string; export?: string; arg?: number }>
      | Readonly<{ source: ProofSourceSpec }>
    >
  >;
  initial_source?: Readonly<{
    symbol_id: string;
    export?: string;
    arg?: number;
  }>;
  pattern_source?: Readonly<{
    symbol_id: string;
    export?: string;
    arg?: number;
  }>;
  /** kind source: the project source Kibi reads. */
  source?: ProofSourceSpec;
}>;

/** A project source a source proof, a rule domain or a count reads; see proof-sources. */
export type ProofSourceSpec = Readonly<Record<string, unknown>> &
  Readonly<{
    reader:
      | "json"
      | "yaml"
      | "glob"
      | "openapi"
      | "references"
      | "schema"
      | "routes"
      | "validator"
      | "prolog";
  }>;

export type ProofBinding = Readonly<{
  symbol_id: string;
  target: string;
  native_id?: string;
  aliases?: readonly string[];
  source_file?: string;
  line?: number;
}>;
