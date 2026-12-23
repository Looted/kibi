// Stryker configuration of the commit-time mutation check
// (scripts/staged-mutation.ts, `bun run test:mutation:staged`). See
// docs/mutation-testing.md.
//
// It wraps the config of the lane that gates the staged files and replaces
// only what the commit narrows: the mutated lines, the tests, the report and
// the sandbox directory. Everything else (the bun runner settings, the
// sandbox build command, perTest coverage analysis) stays the lane's own.
// The script passes the scope through these environment variables:
//
//   KIBI_STAGED_MUTATION_LANE      main | mcp | editors | treesitter
//   KIBI_STAGED_MUTATION_MUTATE    JSON array of Stryker mutate specs
//   KIBI_STAGED_MUTATION_TESTS     JSON array of test files, repo-relative
//   KIBI_STAGED_MUTATION_TEMP_DIR  sandbox directory name, unique per run
//   KIBI_STAGED_MUTATION_CONCURRENCY  optional; Stryker's worker count in place of the lane's

export const STAGED_LANE_CONFIGS = {
  main: "./stryker.conf.mjs",
  mcp: "./stryker.mcp.conf.mjs",
  editors: "./stryker.editors.conf.mjs",
  treesitter: "./stryker.treesitter.conf.mjs",
};

export const STAGED_REPORT_DIR = "reports/mutation/staged";

// A sandbox copy must never contain another run's sandbox, the reports, or
// the branch stores of the knowledge base (a leftover lock file there can
// fail the copy).
export const STAGED_IGNORE_PATTERNS = [
  ".stryker-tmp*",
  ".stryker-tmp*/**",
  ".kb/branches/**",
  "reports/**",
];

function readList(env, name) {
  const value = env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set; run scripts/staged-mutation.ts`);
  }
  const list = JSON.parse(value);
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`${name} must be a non-empty JSON array`);
  }
  return list;
}

/** Stryker's worker count from KIBI_STAGED_MUTATION_CONCURRENCY, if valid. */
export function stagedConcurrency(env) {
  const value = Number(env.KIBI_STAGED_MUTATION_CONCURRENCY);
  return Number.isInteger(value) && value > 0 ? { concurrency: value } : {};
}

/** The lane's config narrowed to the scope in `env`. */
export function stagedConfig(base, env) {
  const tempDirName = env.KIBI_STAGED_MUTATION_TEMP_DIR;
  if (tempDirName === undefined || tempDirName === "") {
    throw new Error(
      "KIBI_STAGED_MUTATION_TEMP_DIR is not set; run scripts/staged-mutation.ts",
    );
  }
  return {
    ...base,
    mutate: readList(env, "KIBI_STAGED_MUTATION_MUTATE"),
    bun: {
      ...base.bun,
      testFiles: readList(env, "KIBI_STAGED_MUTATION_TESTS").map(
        (test) => `./${test}`,
      ),
    },
    ignorePatterns: [...(base.ignorePatterns ?? []), ...STAGED_IGNORE_PATTERNS],
    tempDirName,
    ...stagedConcurrency(env),
    thresholds: { high: 100, low: 100, break: 100 },
    reporters: ["clear-text", "json"],
    jsonReporter: { fileName: `${STAGED_REPORT_DIR}/mutation.json` },
  };
}

const lane = process.env.KIBI_STAGED_MUTATION_LANE;
const laneConfig = STAGED_LANE_CONFIGS[lane ?? ""];
// Loaded as a library (the unit tests, the contract test): no lane, no config.
const base = laneConfig ? (await import(laneConfig)).default : undefined;

export default base ? stagedConfig(base, process.env) : {};
