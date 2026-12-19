/** One side of the comparison: a set of installed Kibi executables. */
export type SideName = "baseline" | "candidate";

export type Side = Readonly<{
  name: SideName;
  /** Human label for reports, for example `@getkibi/cli 2.48.0`. */
  label: string;
  /** Strings that identify this side's version and are masked in output. */
  versions: readonly string[];
  /** The `kibi` CLI entry (an executable file or a node script). */
  kibi: string;
  /** The `kibi-mcp` server entry. */
  kibiMcp: string;
  /** The Codex hook runner entry. */
  codexHookRunner: string;
}>;

export type CliResult = Readonly<{
  code: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}>;

export type RunOptions = Readonly<{
  cwd?: string;
  input?: string;
  /** Overrides on top of the scenario environment; `undefined` unsets. */
  env?: Readonly<Record<string, string | undefined>>;
  timeoutMs?: number;
}>;

export type Expectation = Readonly<{
  /** Every entry must occur in the candidate's normalized transcript. */
  includes?: readonly (string | RegExp)[];
  /** No entry may occur in the candidate's normalized transcript. */
  excludes?: readonly (string | RegExp)[];
}>;

/** What a scenario can do. All output it wants compared goes through `observe`. */
export type ScenarioContext = Readonly<{
  side: Side;
  /** Fresh empty directory owned by this scenario run. */
  dir: string;
  /** Scenario environment: isolated HOME/runtime dir, telemetry off. */
  env: Readonly<Record<string, string | undefined>>;
  run(
    command: string,
    args: readonly string[],
    options?: RunOptions,
  ): Promise<CliResult>;
  kibi(args: readonly string[], options?: RunOptions): Promise<CliResult>;
  kibiMcp(options?: RunOptions): Promise<CliResult>;
  codexHook(payload: unknown, options?: RunOptions): Promise<CliResult>;
  /** Record text (or a command result) under a label in the transcript. */
  observe(label: string, value: string | CliResult): void;
}>;

export type Scenario = Readonly<{
  /** Lowercase kebab-case, unique; named by changesets' differential marker. */
  id: string;
  /** Finding numbers of the pre-release bug hunt this scenario reproduces. */
  findings: readonly number[];
  summary: string;
  /** What the candidate must show: the fixed behaviour. */
  expect: Expectation;
  /**
   * The last release shows the bug. The candidate must still show the fixed
   * behaviour, and the release must really fail `expect`.
   */
  knownBugInRelease?: boolean;
  /**
   * The fix is not in this tree yet: `expect` is expected to fail on the
   * candidate, and starts failing the run as soon as it passes.
   */
  pendingFix?: string;
  /** The published packages do not carry the code this scenario drives. */
  candidateOnly?: boolean;
  run(context: ScenarioContext): Promise<void>;
}>;

export type ScenarioResult = Readonly<{
  id: string;
  /** Normalized transcript. */
  transcript: string;
}>;
