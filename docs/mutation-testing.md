# Mutation testing guide

Mutation testing measures whether the test suite actually detects behavior
changes, not just whether code executes. Stryker mutates the scoped source
files (flipped comparisons, removed calls, swapped literals, ...) and runs the
tests against each mutant. A mutant that survives means no test asserts the
behavior it changed. The gate in this repo is absolute: **any surviving mutant
fails `bun run test:mutation`**.

## When mutation testing runs

No mutation lane runs on a schedule, on a push or for a pull request: every
`.github/workflows/mutation*.yml` workflow only has a `workflow_dispatch`
trigger. Run a lane locally with the commands below, or start its workflow by
hand from the Actions tab (pick the branch to test). The contract test in
`scripts/tests/mutation-workflow-contract.test.ts` keeps it that way.

### Commit-time check

The one automatic check is change-scoped: the `kibi-staged-mutation`
pre-commit hook (`scripts/staged-mutation.ts`, also `bun run
test:mutation:staged`) mutates only the lines a commit adds or changes in
modules a Stryker lane gates, runs only the tests that lane maps to those
modules, and blocks the commit if any of those mutants survives or is not
covered by a test. The full lanes stay dispatch-only; this check keeps a new
change from adding to their drift.

Scope rules:

- It reads the staged files (added, copied, modified, renamed). A file is in
  scope when a lane's `mutate` globs select it: the main lane (the
  `CLI_MUTATION_MODULES` and `PLUGIN_MUTATION_MODULES` keys and the
  `src/**/*.ts` of `MUTATION_PACKAGES`, less the lane's excludes), the
  kibi-mcp lane, the editor hosts lane and the tree-sitter lane. Anything
  else, or a commit with nothing in scope, exits at once without starting
  Stryker.
- The changed lines come from `git diff -U0 HEAD -- <file>`: the working tree
  against `HEAD`, because Stryker reads the working tree (so unstaged edits to
  a staged file count too). They go to Stryker as `path:start-end` mutate
  ranges; a hunk that only deletes lines adds none.
- On a merge commit (a merge in progress, so `MERGE_HEAD` exists), it checks
  only what differs from every parent. A merge stages everything the merged
  branch changed, and each side's own changes were checked when that side
  committed them, so a file is in scope only when it differs from `HEAD` and
  from each merged commit, and its changed lines are the lines that differ
  from all of them (`git diff -U0 <parent> -- <file>` for each parent,
  intersected, following a rename so each parent is compared with the file at its own path there): conflict resolutions and edits made while merging. The check
  prints one line naming how many files that leaves. A test file counts as
  changed under the same rule. A squash merge has no `MERGE_HEAD` and is
  checked as an ordinary commit.
- A staged change to a test file that a lane names for specific modules (the
  tests listed under `CLI_MUTATION_MODULES` and `PLUGIN_MUTATION_MODULES`, and
  the tree-sitter `mutation-<language>.test.ts` and `preprocessor-idioms.test.ts`
  tests) mutates those whole modules, so a weakened test is caught.
  A test of a whole package (`MUTATION_PACKAGES`, kibi-mcp, the editor hosts)
  runs against every module of the package; the check does not expand such a
  change to the whole package and prints a note saying so.
- Each lane with scope gets one Stryker run, with only the tests the lane
  maps to the scoped modules (the module's own tests, or the lane's test list
  for a whole package), the lane's own settings, and a thresholds gate of
  100. The configuration is `stryker.staged.conf.mjs`, which wraps the lane's
  config; the script passes it the scope through `KIBI_STAGED_MUTATION_*`
  environment variables. The report goes to `reports/mutation/staged/`, and the
  sandbox copy ignores `.stryker-tmp*` directories, `.kb/branches/**` and
  `reports/**`.

On a survivor the check lists each surviving or uncovered mutant (file, line,
mutator, replacement) and exits 1. Add a test that asserts the behaviour of
the line; if the mutant is equivalent, suppress it as described under
"Equivalent mutants and exclusions".

| Variable | Effect |
| --- | --- |
| `KIBI_STAGED_MUTATION_TIMEOUT` | Time cap in seconds for the whole check (default 900). When it passes, Stryker's process group is killed, the check names the modules in scope and fails the commit (it fails closed). |
| `KIBI_STAGED_MUTATION=0` | Skips the commit-time check, with a one-line notice. Use it for a commit you will test later, or to get past a timeout. The pull request check still runs. |
| `KIBI_STAGED_MUTATION_CONCURRENCY` | Stryker's worker count, in place of the lane's (four). |

A run needs a dry run of the lane's mapped tests, so it takes from several
seconds (one module with its own tests) to many minutes (the mcp lane, whose
tests start real engines).

### Pull request backstop

A commit made on a branch cut before the hook existed, or with the hook
skipped (`--no-verify`, `KIBI_STAGED_MUTATION=0`), never ran the commit-time
check. The `ci-staged-mutation` job in `.github/workflows/ci.yml` runs the
same check over the pull request's own changes, and `ci-required` needs it:

```sh
bun scripts/staged-mutation.ts --base origin/develop
```

- With `--base <ref>` the check reads the files and lines `HEAD` changes
  since `git merge-base <ref> HEAD`, not the index. Everything else is the
  commit-time check: the same lane globs, the mapped tests, the expansion of
  a changed mapped test to its whole module, the `KIBI_STAGED_MUTATION_*`
  variables, and the fail-closed time cap. The branch check ignores
  `KIBI_STAGED_MUTATION=0`, which opts a commit out of the commit-time check
  only.
- CI runs the check in eight shards (`--shard <index>/<total>`), each with
  the time cap to itself. A whole-file module longer than 900 lines is split
  into parts of at most 900 lines where the code allows it, cut only between
  top-level statements and between the members of a top-level class, so each
  mutant lies inside exactly one part. A single function is never cut. The
  parts and the other modules go largest first to the shard with the fewest
  lines, never two parts of one module to the same shard. The commit-time check is not sharded and mutates the module whole.
- The merge base is the left side of the diff, so what the base branch gained
  since the branch left it is not compared. The job checks out the pull
  request's test merge (the base branch merged into the head), whose merge
  base with the base is the base tip it was merged onto: a pull request that
  only merges `develop` into its branch has no changed file ("nothing to
  mutate"), and one that changes no line of a gated module passes without
  starting Stryker. The job succeeds in both cases rather than being skipped,
  because `ci-required` counts a skipped job as a failure.
- A merge-train pull request (`merge-train/<id>`, a merge of several pull
  requests into `develop`) is judged the same way against `develop`, so a
  train of several members re-mutates every member's lines. A train of one
  whose tree its member already passed reuses that result, like every CI job.
  A push to `develop` and a manual run pass the job without running it: the
  pull request that was merged ran the check.
- The job builds the packages and uses the pipeline-built SWI-Prolog like
  the dispatch-only lanes, runs Stryker with four workers
  (`KIBI_STAGED_MUTATION_CONCURRENCY`) and caps the Stryker runs at 65
  minutes (`KIBI_STAGED_MUTATION_TIMEOUT`) inside the job's 80.

To reproduce a failure locally, run the command above with `develop` fetched;
`KIBI_STAGED_MUTATION_CONCURRENCY=2` lowers the worker count.

## Quick start

| Task | Command |
| --- | --- |
| Run the gated Prolog mutation suite | `bun run test:mutation:prolog` |
| List the mutants without running tests | `swipl scripts/run-prolog-mutation.pl list` |
| Re-run chosen mutants | `bun run test:mutation:prolog -- --only <id>,<id>` |
| Inspect the reports | open `reports/mutation/prolog/mutation.html` |
| Raw machine report | `reports/mutation/prolog/mutation.json` |

The lane has one config at the repository root:

| Config | Modules | Gate | Mutants | Run time |
| --- | --- | --- | --- | --- |
| `mutalog.config.pl` | `logic_ir.pl`, `intervals.pl`, `units.pl`, `symbol_classification.pl`, `derived_chr.pl`, `sparql_client.pl`, `kb_consistency.pl`, `certificates.pl`, `cases.pl`, `claim_mutants.pl`, `rule_registry.pl`, `status.pl`, `code_certificates.pl`, `certificate_check.pl`, `model_check.pl`, `claim_obligations.pl`, `semantic_quality.pl`, `discovery.pl`, `checks.pl`, `requirement_proof.pl`, the KB store `kb.pl` and the `schema/` `entities.pl`, `relationships.pl` and `validation.pl`, each tested by its own `.plt` (`requirement_proof.pl` also by `kb.plt`) | `break(100)` | ~30,000 | about 2 hours on 4 cores |

- Like the Stryker gate, `mutalog.config.pl` **gates at 100%**: any
  surviving mutant fails the run. An equivalent mutant is suppressed in the
  source, with a comment on the line above it that names the operator and
  gives the reason:

  ```prolog
  % mutalog-disable-next-line cut_insert: maplist/3 over a det predicate
  expression_depth(all(Items), Depth) :- maplist(expression_depth, Items, Depths), ...
  ```

  The comment moves with the code, unlike an `ignore_mutants` id, which
  carries line and column. Most suppressions are `cut_insert` mutants: a cut
  inserted after a deterministic first goal of a clause that no later clause
  can also match. In `intervals.pl` they also cover cuts whose caller keeps
  only the first answer.
- `scripts/run-prolog-mutation.pl` pins the Mutalog version. On first use
  it downloads the release archive with `curl` and unpacks it with `tar`
  into `.cache/prolog-packs` (gitignored), leaving the user's own packs
  alone. Set `MUTALOG_HOME` to a
  Mutalog checkout to run that instead.
- Every worker first loads `scripts/prolog-mutation-guard.pl` (`load/1` in
  the config). Some mutants leave a list unbound, so a
  `forall(member(X, List), assertz(...))` keeps asserting until the time
  limit. The stack limit does not bound the dynamic database, and four
  such workers at once used up the 16 GB runner. Once a worker's
  resident memory passes its budget (2560 MB, or
  `KIBI_MUTATION_WORKER_MEMORY_MB`), the guard stops the worker
  process. The worker then misses its deadline, and the mutant counts as a
  timeout, as it would have anyway.
- `.github/workflows/mutation-prolog.yml` runs the config on the bundled
  SWI-Prolog when dispatched by hand from the Actions tab. The report is
  uploaded as the `prolog-mutation-report` artifact.

To add a module, add it to `mutate` and its plunit file to `tests` in
`mutalog.config.pl`, then kill or suppress every survivor.
Measure the module's run time first and raise the job's `timeout-minutes` if
needed.

## Tree-sitter source-proof readers

`bun run test:mutation:treesitter` runs a second Stryker gate,
`stryker.treesitter.conf.mjs`, over @getkibi/plugin-treesitter's PHP, C, Bash and
HCL reference readers and the helpers they share (`preprocessor-idioms.ts`,
`reference-nodes.ts`). Like the main gate it fails on any surviving mutant.
`.github/workflows/mutation-treesitter.yml` runs it when dispatched by hand. It takes
about an hour on 4 cores (roughly 10,000 mutants).

Two things differ from the main gate:

- The plugin's tests import `dist/`, so the build command
  (`scripts/mutation-sandbox-treesitter.sh`) compiles the instrumented source
  in each sandbox. Stryker runs it without a shell and before `node_modules`
  is linked, so the script takes the repository root to find `tsc`.
- The readers run in worker threads, which never see the runner's
  main-thread preload that switches mutants on and records coverage.
  `scripts/mutation-treesitter-inprocess.mjs` rewrites the sandbox's `dist/`
  so the worker pool is an in-process shim over one shared port. Without it
  every reader mutant reads as `NoCoverage` or `Survived`.

New tests that pin reader results go in
`packages/plugin-treesitter/tests/mutation-<language>.test.ts` and must be
listed in `TREESITTER_MUTATION_TESTS`; the contract test checks both.
`references.ts` (the older readers) is not in this gate.

## Editor hosts

`bun run test:mutation:editors` runs a third Stryker gate,
`stryker.editors.conf.mjs`, over every `src/**/*.ts` file of @getkibi/opencode and
kibi-vscode, tested by every `*.test.ts` under their `tests/` directories.
`.github/workflows/mutation-editors.yml` runs it when dispatched by hand. Like
the other gates it fails on any surviving mutant.

The vscode sources import the `vscode` module, which only exists inside the
editor. The bun runner's coverage preload imports every mutated module before
the tests register their stub, so the lane runs `bun test` with
`bunfig.mutation-editors.toml`: the root `bunfig.toml` plus a preload of
`packages/vscode/tests/shared/vscode-preload.ts`. Keep the two bunfig files in
step; the contract test checks that they differ only by that preload.
`packages/opencode/src/tui.tsx` is not mutated (Stryker's `*.ts` glob), but its
lines are covered by the unit suite.

## kibi-mcp

`bun run test:mutation:mcp` runs a fourth Stryker gate, `stryker.mcp.conf.mjs`,
over every `src/**/*.ts` file of kibi-mcp (type declarations aside), tested
by every `*.test.ts` under `packages/mcp/tests`. The suite starts real Kibi
engines, so `.github/workflows/mutation-mcp.yml` installs the pipeline-built
SWI-Prolog, and one `bun test` run may take up to five minutes (the whole
suite takes about two and a half). A whole run takes about two and a half
hours on one runner, so CI splits it into four parallel jobs:
`MCP_MUTATION_SHARDS` lists three groups of costly modules, and the fourth job
takes every other file. `MCP_MUTATION_SHARD=<n>` selects a job's files
locally; without it one run mutates the whole package. A new source file
lands in the fourth job. Tests that change `process.env` must set
and delete keys in place and restore them (`tests/helpers/process-env.ts`):
replacing the object detaches `os.tmpdir()` from `TMPDIR` for the rest of the
run.

## TypeScript gate scope

`stryker.conf.mjs` mutates these whole packages (`MUTATION_PACKAGES`), each
tested by every `*.test.ts` under its own `tests/` directory: `runtime`,
`codex`, `cursor`, `plugin-sdk`, `plugin-jev`, `agent-core`, `zcode`,
`claude`, `plugin-ui`, `plugin-search-hints` and `plugin-builtin`. `CLI_MUTATION_MODULES` adds
single @getkibi/cli modules and `PLUGIN_MUTATION_MODULES` single files outside a
`src/` tree (`packages/swipl/index.js`), each with the tests named for it.

The gate holds about 120,000 mutants, far more than one runner can test
within GitHub's job limit, so `.github/workflows/mutation.yml` splits it into
parallel jobs. A unit is a whole package, one source file of a package listed
in `MUTATION_SPLIT_PACKAGES` (`agent-core`, about 15,000 mutants, each run
against the tests of every whole package), or one module of
`CLI_MUTATION_MODULES` or `PLUGIN_MUTATION_MODULES`. `MUTATION_SHARDS` lists
groups of units, balanced by the measured cost of their mutants, one job each;
the last job takes every unit no group lists, so a new module lands there.
Each job mutates only its own units and runs only their tests: a module's
named tests, and for a package every test of the whole packages (the host
packages exercise `agent-core` and `plugin-sdk` through their own entry
points). That scoping matters for speed: most mutants are static (reached
while the test files load), and Stryker runs every test file of the run
against a static mutant. A group's time therefore grows with its static
mutants times the run time of all its tests, so a module with many static
mutants (such as `public/schemas/entity.ts`) goes in a group whose tests are
few or quick. `MUTATION_SHARD=<n> bun run test:mutation` runs one
job locally and writes its report to `reports/mutation/shard-<n>/`; without
it one run mutates every unit against every scoped test. A job that grows
near the job timeout gets split by moving units into a new group, and the
workflow matrix lists every job (the contract test checks it). A job that is
cancelled at the timeout writes no report, so its survivors stay unknown:
keep every job well under it (about two hours on a CI runner). The cost of a
group is its mutants times how long their tests take, plus every survivor,
which runs all the tests covering it: the `commands/check.ts`,
`commands/sync.ts` and `commands/doctor.ts` suites take one to two minutes
each, so each of those modules has a job of its own.

`MUTATION_TEST_EXCLUDES` lists test files of those packages that cannot run
in the sandbox because they read source text, which the sandbox instruments:
`packages/claude/tests/distribution.test.ts` compares the committed hook
bundle with the source, and `packages/agent-core/tests/shared-hook-inputs.test.ts`
parses the host sources for functions that reimplement a shared decision.
Neither asserts runtime behaviour, so no mutant depends on them. New
tests for a package in scope go in its `tests/` directory, where the gate
picks them up; the contract test checks that every one is registered.

## Equivalent mutants and exclusions

Some mutants are semantically equivalent to the original code (for example,
inverting a comparison that only feeds a log message ordering, or a string
change that is itself asserted only as an opaque blob). These cannot be killed
by any test. When you hit one:

1. Mark the line with a bare Stryker disable directive (trailing text after
   the mutator names is not parsed by Stryker) and put the justification in a
   `rationale:` comment directly above:

   ```ts
   // rationale: Bun treats the empty encoding as utf8 (verified), so the
   // digest is identical either way.
   // Stryker disable next-line StringLiteral
   const digest = createHash("sha256").update(body, "utf8").digest("hex");
   ```

   `scripts/tests/mutation-workflow-contract.test.ts` enforces that every
   `Stryker disable` comment has a `rationale:` comment within the three
   preceding lines.
2. Record it in the appendix below.

Exclusions are a last resort; a growing exclusion list is a smell. Prefer
reshaping the code so the equivalence disappears, or writing the test that
kills the mutant.

### Appendix: disabled mutants

Exclusions are marked inline with `// Stryker disable` directives and a
`rationale:` comment; grep for `Stryker disable` in the scoped packages for
the authoritative list. Where the surrounding code was genuinely redundant
(a dead `planDelivered` early return, a `normalizeEventName` empty guard,
a no-op blank-path guard), it was simplified or deleted instead — prefer
deletion over exclusion. Every surviving exclusion was re-verified by
hand-applying the mutant and probing both the Bun test runner and the Node
production runtime; the remaining excluded mutants fall into these groups:

| Where | Equivalence argument |
| --- | --- |
| `packages/runtime/src/skill-operations.ts` | — (killed: an interaction test now pins the `hash.update(body, "utf8")` call via a crypto spy). |
| `packages/runtime/src/skill-system/validation.ts` | `"utf8"` read encoding is identical to Bun's empty encoding (verified). |
| `packages/runtime/src/skill-system/loader.ts` | Module-init skills-directory literal (per-test coverage attribution impossible; behavior pinned by the canonical-usage test); `listRoots` directory filter and the empty declared-resources fallback are observationally equivalent. |
| `packages/codex/src/hook-input.ts`, `packages/cursor/src/hook-input.ts` | `isRecord` type-check removal and stdin chunk buffering are unobservable through `parseHookInput`/`readStdin`; the empty-event guard is inert for empty strings. |
| `packages/codex/src/hook-runner.ts`, `packages/cursor/src/hook-runner.ts` | The codex dirty-path clear term is implied by the kb-check flag; cursor write-bucket literals and the mutation-tool clear term are subsumed by equivalent branches. |
| `packages/codex/src/hook-runner.ts`, `packages/cursor/src/hook-runner.ts` (telemetry and context guards) | The telemetry opt-in guard repeats the one `appendHookUsageRows` applies (it only skips loading the index); the codex no-target early return only skips loading the index; the codex focus lookup always has one target, because only Edit-style input carries `old_string`; the missing-prompt and missing-session-id fallback literals are never observable; the cursor `"read"` snippet surface is equivalent to any non-`"edit"` value. |
| `packages/codex/src/hook-state.ts`, `packages/cursor/src/hook-state*.ts` | Redundant guards whose removal converges on the same state (blank-name, blank-path, missing-dir early returns); journal events subsumed by the snapshot write; Bun empty-encoding equivalents. |
| `packages/codex/src/path-policy.ts`, `packages/cursor/src/path-policy.ts` | Extension-computation fallback literals (`?? ""`, `: ""`, `includes("")`) yield non-matching extensions for every input. |
| `packages/cursor/src/kb-mcp-tools.ts` | `extractKbMcpToolName` fallbacks re-derive the same name from the same inputs. |
| `packages/cursor/src/messages.ts` | Unmatched `"mcp"` switch case (an unmatched case already returns undefined). |
| `packages/cursor/src/hook-state-storage.ts` | `sleepSync`/retry pacing is outcome-neutral; lock-outcome booleans converge; coercion tolerates primitives; Bun empty-encoding equivalents. |
| `packages/cursor/src/hook-runner.ts`, `packages/cursor/src/hook-state-storage.ts` (type-narrowing guards) | `toolName !== undefined` and `lane === undefined` checks narrow types for `Set<string>.has`; at runtime `Set.has(undefined)` is false, so the outcome is identical with or without them. |
| `packages/cli/src/engine-limits.ts` (`boundedInteger`) | The `typeof value === "number"` check narrows the type for the comparisons; `Number.isSafeInteger` already rejects every non-number. |
| `packages/agent-core/src/telemetry-signals.ts`, `packages/agent-core/src/usage-telemetry.ts` (struggle signals) | A placeholder item in place of an empty stored list is not an object, so the entry filters drop it; a placeholder workspace hash matches no skill marker, which only holds workspace keys; without a workspace every call hashes the same fallback, so which string it is cannot change a retry or repeat match. |
| `packages/cli/src/entity-body-context.ts` (`classifyLines`) | A prose row's `heading: ""` is never read, and `match[1]?.length` only satisfies the indexed-access type (the pattern always captures the hashes). |
| `packages/agent-core/src/firm-edit-review.ts`, `packages/cli/src/public/impact/analyzer.ts`, `packages/cli/src/public/operations/firm-edit-review.ts` (firm-edit receipts) | With the empty encoding Bun reads a receipt as a Buffer that `JSON.parse` reads as the same text; an unreadable receipt or source file read as any other text is no receipt and matches no recorded code; with no hunks the symbol extractor keeps every symbol whatever the file status, and a placeholder hunk without line numbers is owned by every symbol. |
| `packages/cli/src/logic/ir.ts` | `renameTerm`'s variable guard and the declared-name guard only narrow types (a missing name is never looked up), and the `?? []` fallback over declared variables yields entries without a name, which rename nothing. |
| `packages/cli` check speedups (`source-analysis-cache.ts`, `symbol-coordinates.ts`, `shards.ts`, `symbol-granularity-check.ts`, `requirement-quality.ts`, `aggregated-checks.ts`) and `packages/mcp/src/tools/check-prolog.ts` | These modules are not in the gated set; their speedup lines were mutated by line range. A pure-function memo skipped or recomputed gives the same answer; the builtin analyzer always resolves where tests run; `force` on removing a directory that exists changes nothing; Windows separator normalization cannot show on a POSIX runner; an incomplete analysis carries no symbols; every requirement asked for is in the fanout index. |
| `packages/agent-core/src/usage-telemetry.ts` | The Node runtime name is unreachable under Bun, whose global cannot be removed; `timer.unref()` only changes process lifetime; `force` on removing claimed or listed queue files only matters in a cross-process race; an empty claimed-batch list and a placeholder path are both dropped as unreadable. |
| `packages/agent-core/src/snippets.ts`, `packages/agent-core/src/requirement-candidates.ts`, `packages/agent-core/src/path-policy.ts`, `packages/agent-core/src/knowledge-index.ts` | Early returns that only save reading a file, an empty list whose placeholder entry reads as a primitive with no fields, the unowned-path shortcut, and the backslash normalization that cannot show on a POSIX runner. |
| `packages/plugin-sdk/src/validate.ts`, `packages/zcode/src/hook-runner.ts`, `packages/claude/src/hook-runner.ts` | Fallback `[]` values for absent ownership and markers, the missing-target guard whose throw the caller turns into the same missing context, a missing command start time that matches no file, and the `"read"` snippet surface, which is equivalent to any non-`"edit"` value. |
| `packages/agent-core/src/decision-guard.ts`, `packages/claude/src/hook-runner.ts` (dead `implements` comments) | Any quote-free text in place of an escape leaves the quote counts as they are; a split always yields a first and a last line, so the optional chaining on them never short-circuits; Claude's edit tools carry no `apply_patch` envelope, so the patch base (the event cwd) is never read there. |
| `packages/cli/src/commands/migrate.ts` (`pairReviewStep`) | The step-id match for pair-reviews-v18: it is the last migration step, so every non-empty step list holds it and matching any step gives the same answer until a later step is added. |
| `packages/cli/src/proof/step-runner.ts` (`child.kill`) | The fallback signal after a failed process-group signal: on POSIX the group is gone only once the child has exited, so the call does nothing; it matters only on Windows. |
| `packages/cli/src/public/impact/analyzer.ts` | The empty hunk list of the whole-file symbol read: a placeholder hunk keeps every declaration as well, and no reader of `sourceSymbolsByFile` looks at a symbol's hunks. |
| `packages/mcp/src/server/tools.ts` | The guard around the SDK's `validateToolInput` hook: the pinned SDK always has it, so wrapping it unconditionally changes nothing a test can reach. |
| `packages/opencode/src` (`plugin.ts`, `hook-telemetry.ts`, `file-operation-reminders.ts`, `guidance-cache.ts`, `kibi-checkpoint-runner.ts`, `scheduler.ts`, `plugin-startup.ts`, `smart-enforcement-events.ts`, `kibi-bootstrap-capability.ts`) | Literals only used as opaque cache keys or log event names, an `?? "advisory"` default the caller always fills, git's stderr setting (stdout is the same), an SDK lookup by name that cannot succeed in this repository, a read fallback replaced on the next refresh, a catch that returns what an emptied block returns, a suggestion precompute and a manifest-link lookup that only non-code files would skip, a checkpoint runner looked up outside hard mode (only hard mode reads its evidence), and a scheduler dispose that only releases a waiter nothing reads after a timed-out run. |
| `packages/cli/src/commands/check.ts` (`projectionCacheDirectory`) | An unresolvable attachment has no store path, so reading it as resolvable ends in the same undefined from `projectionCacheLocation`; the read-only check on the next line stays mutated. |
| `packages/plugin-search-rerank/src` | The fitted distance penalty is 1, so dividing by it gives the same number; `force` on removing a file that is there changes nothing; an emptied catch returns the same undefined; a process always has `argv[1]` and an imported worker sees no command; a descriptor left open and a lost race for the download lock cannot be observed from a test, neither for a downloaded file nor for an unpacked one. |
