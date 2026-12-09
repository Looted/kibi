# SkillOpt operator guide

SkillOpt is an isolated review tool, not a runtime dependency of Kibi. Real runs use the existing authenticated Codex CLI login from your home directory, then copy that login into a private Codex home before any paid call. Local review remains non-mutating: it never changes a canonical skill and every production outcome remains `external-verdict-required`.

## Prerequisites

For the portable revise → compose → evaluate → confirm → package workflow,
see [Reusable SkillOpt campaigns](skillopt-campaign.md). It accepts explicit
artifact paths and persists the inputs needed to continue an experiment without
depending on a particular operator's session or cache layout.

| Check | Command | Why |
| --- | --- | --- |
| `uv` on PATH | `uv --version` | Operator scripts sync and verify the pinned SkillOpt Python toolchain. |
| Authenticated Codex CLI | `codex login status` | Must report `Logged in using ChatGPT` before paid smoke or optimize. |
| Bubblewrap | `bwrap --version` | Required for the isolated Codex capability canary and cell sandboxes. |
| Clean source worktree | `git status --porcelain` must be empty | Paid optimize preflight rejects dirty trees (`source_not_clean`). |

Run `bun run test:skillopt` before paid work. Its test-only preload isolates the
offline fixtures' historical model pins from exported campaign settings. Direct
proof test entry points also import this preload, including the trust-boundary
E2E script, so they use the same isolation without the package script. It
does not change the operator environment or the model pins of paid commands;
the model-configuration tests still exercise explicit overrides and mismatches.

## Trust-plane scope

**Primary path for improving the bundled skills:** authenticated Codex CLI SkillOpt. Select one of `kibi-usage`, `kibi-freshness`, `kibi-traceability`, `kibi-bootstrap`, `kibi-decisions`, or `kibi-commit-review`; each run evaluates that one skill. The scripts verify the pin, confirm the Codex login, and run the paid pipeline. `prepareExistingLogin` only mirrors that operator-owned session into a private Codex home; it does not provision credentials.

Canonical skill mutation still requires a separate production-adoption verdict; SkillOpt review artifacts alone do not rewrite production skills.

### Baseline-preserving insertion

The runtime also exposes an opt-in insertion mode for a constrained one-paragraph
proposal. Add this field to `CodexOptimizerOptions` when calling
`runCodexSkillOptStep` directly:

```ts
baselineInsertion: {
  currentBaselineBodyHash: string;
  frontmatterHash: string;
  resourcesHash: string;
  headingAnchor: string; // e.g. "## Closeout fields"
  objective: string;
}
```

The three surface hashes and `currentBody` must match the live canonical skill
loaded from `sourceWorktree`; the heading anchor must occur exactly once. The
optimizer returns JSON `{ "body": "<paragraph>" }`, limited to 1,600 UTF-8
bytes. The objective is prompt-only and is bound by `objectiveHash` in the
composition receipt; its literal text is not required in the paragraph. The
host validates that paragraph with the existing shallow safety and
repository-policy checks, then inserts it before the host-owned anchor. It does
not run the legacy full-rewrite completeness validator, normalize the baseline,
or accept model-selected replacement/deletion operations. There is at most one
format-only repair attempt; safety and policy failures are not retried.

After the model response, the live canonical surface is checked again before
composition and persistence. A successful mode run stores the model paragraph,
exact baseline copy, plan, composed body, and hash-bound composition receipts
under `accepted-output/`. `receipt.json` has artifact type
`skillopt-accepted-baseline-insertion-output` and `bodyKind: "composed"`; it is
not a claim that the model authored the full composed body. This mode is not
sent through the upstream Python request or legacy optimizer bridge, and it
does not assert behavioral efficacy without a separate evaluation.

An optional privileged verifier/installer lane (`kibi-skillopt-trust-v1`) exists for independent production verification/adoption evidence. It is **not** a prerequisite for Codex SkillOpt review runs or for merging this harness.

`prepareExistingLogin` copies an existing `~/.codex/auth.json` into a private Codex home with mode `0600`, rejects provider API key env vars, and revalidates `codex login status`.

## Package scripts

### Recover historical candidates (offline)

Run `bun run build:cli` first so the baseline is the current built distribution,
then run (the default baseline is checked against source for body/manifest drift):

```bash
bun run skillopt:history
# Explicit archive and trusted bundled baseline directories:
bun run skillopt:history --artifact-root /path/to/operator/optimize --baseline-root /path/to/dist/public/skills
```

This command does not require Codex authentication, invoke models, train, mutate
skills, or adopt candidates. It emits JSON to stdout and defaults to
`$XDG_CACHE_HOME/kibi-skillopt/operator/optimize` (or `~/.cache/...`). It reads only
known public candidate/receipt paths inside UUID run directories: per-skill final
bodies, trainer best/version bodies, accepted one-shot/optimizer-step bodies,
review metadata, and seed metadata. It never recursively scans the archive or
loads private fixtures, held-out evidence, episodes, transcripts, failed output,
or `.kb`. Symlinks, hardlinked files, nonregular files, invalid UTF-8, and files
larger than 1 MiB are excluded. Inspect a stable archive, not one being modified
concurrently.

The inventory deduplicates by skill and raw body SHA-256 while retaining every
origin and available baseline/seed lineage. `shortlist` contains only complete,
safe, non-baseline bodies with a matching historical review or accepted-output
receipt. Seed metadata alone never verifies provenance. A matching historical
receipt establishes file integrity, not independent authentication or efficacy.
Unverified and incomplete bodies remain visible for manual review; old scores
are not ranked or treated as current evidence. The shortlist is deterministic,
not a behavioral ranking, and **still requires fresh evaluation** before seeding
an optimization campaign. No candidate body text is embedded in the report.

Exit code 0 means screening completed, even with an empty shortlist; 1 means
the archive root or baseline could not be inspected, and 2 means invalid options.
Rejected files inside valid runs are reported in `diagnostics` without preventing
other runs from being inventoried. Full body completeness is also enforced when
an optimization loads `--seed-candidate`; historical files cannot bypass that gate.

| Script | Command | Notes |
| --- | --- | --- |
| `skillopt:smoke` | `bun run scripts/skillopt-eval/operator.ts smoke` | Verifies the SkillOpt pin and Codex login, then runs the paid two-model capability canary. |
| `skillopt:optimize` | `bun run scripts/skillopt-eval/operator.ts optimize --skill <skill>` | Verifies pin and login, materializes fixtures, allocates artifact roots, then runs the selected skill through preflight, smoke, Codex rewrite, public development gate, and held-out gates. Writes non-mutating review evidence only. Defaults to `--max-steps 1`; pass `--max-steps 1..4` for complete proposal rounds and `--seed-candidate PATH` to continue from preserved work. |
| `skillopt:cursor` | `bun run scripts/skillopt-eval/cursor-operator.ts qualify` | Non-authoritative Cursor compatibility lane. `qualify` checks version, session, models, and Kibi MCP approval with no paid call. `compat --skill S --candidate PATH --fixture-run-root PATH` runs frozen candidate bodies through the shared fixtures, evaluator broker, independent verifier, and sealed scorer. Cursor results never feed Codex gates or adoption. |
| `skillopt:history` | `bun run scripts/skillopt-eval/inspect-history.ts` | Screens historical SkillOpt candidates offline without authentication, model calls, training, mutation, or adoption. |
| `skillopt:screen` | `bun run scripts/skillopt-eval/screen-history.ts` | Paid, bounded public-development comparison of explicitly selected historical candidates against the current baseline; never trains, runs held-out, or adopts. |
| `skillopt:campaign` | `bun run scripts/skillopt-eval/campaign.ts` | Portable revision, composition, evaluation, confirmation, and packaging with explicit budgets and immutable evidence. |
| `skillopt:references` | `bun run scripts/skillopt-eval/reference/verify.ts` | Unpaid harness check for one skill: runs every case's scripted or recorded reference answer against the staged Kibi server, scores it like a paid cell, and fails when a case has no reference or scores below 100. Pass `--skill S`, and `--case ID` to run single cases. |
| `skillopt:host-preflight` | `bun run scripts/skillopt-eval/host-preflight.ts` | Preflight and paid model canary for a non-Codex host (`--host claude-code` or `--host opencode`, or `KIBI_SKILLOPT_HOST`). Pass `--skip-canary` for the unpaid preflight alone and `--allow-paid` for the canary. |

```bash
bun run skillopt:smoke
bun run scripts/skillopt-eval/operator.ts optimize --skill kibi-usage
```

To reuse a preserved candidate instead of starting the trainer from a fresh comparator:

```bash
bun run scripts/skillopt-eval/operator.ts optimize --skill kibi-usage --max-steps 4 --seed-candidate /path/to/candidate_skill.md
```

The seed is safety-validated, rebound to the selected immutable skill surface, and recorded under that skill's artifact directory. Baseline and one-shot remain fresh comparators; seeding does not adopt or overwrite the canonical skill.

`skillopt:optimize` prints `run-id`, `max-steps`, `artifact-root`, and `fixture-run-root` on stderr. Review output is stored **outside the source worktree** under `$XDG_RUNTIME_DIR/kibi-skillopt/operator/` (falling back to `~/.cache` or the process temp dir), including `optimization-review.json`.

## Model configuration

The target and optimizer models and their reasoning efforts come from the
harness process environment. Unset or empty variables keep the defaults:

| Variable | Default | Accepts |
| --- | --- | --- |
| `KIBI_SKILLOPT_TARGET_MODEL` | `gpt-5.6-luna` | Codex model id matching `^[a-z0-9][a-z0-9._-]{0,63}$` |
| `KIBI_SKILLOPT_TARGET_EFFORT` | `medium` | `minimal`, `low`, `medium`, `high`, `xhigh` |
| `KIBI_SKILLOPT_OPTIMIZER_MODEL` | `gpt-5.6-sol` | Codex model id matching `^[a-z0-9][a-z0-9._-]{0,63}$` |
| `KIBI_SKILLOPT_OPTIMIZER_EFFORT` | `xhigh` | `minimal`, `low`, `medium`, `high`, `xhigh` |

The resolved values go into every generated Codex config (`model`,
`model_reasoning_effort`) and `codex exec --model`. They are also recorded in
the run lock (`targetModel`, `targetReasoningEffort`, `optimizerModel`,
`optimizerReasoningEffort`), the preflight and canary receipts, the screen lock,
and the campaign evaluation model profile. These artifacts must match the active
configuration. Ledger entries, provider requests, launch receipts and trust-plane
ceilings accept only the two configured models. If you change a variable between
commands of the same run or campaign, the harness rejects the run with a model
mismatch, such as `package_evidence_model_mismatch`, `canary_model_mismatch` or
`run lock model pin does not match the active model configuration`. Keep the
variables exported, unchanged, for every command of a run. The Python contracts
in `tools/skillopt` read the same variables and enforce the same agreement.

Pricing: the defaults use the built-in price-equivalent table: `gpt-5.6-sol` is
priced, and `gpt-5.6-luna` has no pinned estimate (`null`). Any non-default model
needs explicit prices in `KIBI_SKILLOPT_MODEL_PRICING`, a JSON object keyed by
model id with the same fields as the run-lock pricing table. The optimizer must
have numeric prices. The target may be given as an explicit `null`, which means no
estimate, the same as the default target. If an entry is missing, malformed, or
names a model that is not configured, the harness refuses before preflight, the
capability canary, or any paid launch. The error names the model. Built-in
prices cannot be overridden, and the harness never invents prices.

```bash
export KIBI_SKILLOPT_OPTIMIZER_MODEL=<optimizer-model-id>
export KIBI_SKILLOPT_OPTIMIZER_EFFORT=xhigh
export KIBI_SKILLOPT_TARGET_MODEL=<target-model-id>
export KIBI_SKILLOPT_TARGET_EFFORT=low
export KIBI_SKILLOPT_MODEL_PRICING='{
  "<optimizer-model-id>": {"inputPerMillionTokens": 5, "cachedInputPerMillionTokens": 0.5, "outputPerMillionTokens": 30},
  "<target-model-id>": {"inputPerMillionTokens": 1, "cachedInputPerMillionTokens": 0.1, "outputPerMillionTokens": 4}
}'
bun run scripts/skillopt-eval/operator.ts optimize --skill kibi-usage --max-steps 4
```

The prices above are placeholders. Use the published list prices for the models
you configure.

### Choosing the agent harness

Every SkillOpt run uses one agent harness ("host") for preflight, the
capability canary, the optimizer step and target cells. Pick it per run with
`--host codex|claude-code|opencode` on any `campaign.ts` command, on `cli.ts` and
`operator.ts`, and on `host-cell-smoke.ts`. The flag wins over
`KIBI_SKILLOPT_HOST`, which stays a fallback; with neither set the host is
Codex. An unknown name exits with status 2 before any work. The resolved
host is passed to child processes through `KIBI_SKILLOPT_HOST`, so an
inherited value cannot override the flag. Every host is registered in one
table, `runtime/skillopt-host-registry.ts`, which says how each one launches
a cell, stages its runtime and replaces campaign steps.

Each run records the host and its CLI version (`host: { id, cliVersion }`):
in `campaign.json`, in the evaluation `context`, and in the package receipt.
The host is not part of the cohort hash. `confirm` refuses a previous
evaluation produced on another host with `evaluation_host_mismatch`, and
`package --evaluation` refuses one with `package_evidence_host_mismatch`.
Both checks run before the artifact store is opened or any paid preparation
starts. Evaluations written before the host was recorded are attributed
through the CLI version in their run's `preflight.json`. When neither record
exists, the evaluation is refused with `evaluation_host_unrecorded`.

The `cli.ts`/`operator.ts` workflow (preflight, smoke, prepare, optimize,
evaluate, run, resume) and its run lock stay Codex-only. On another host,
those commands exit with status 2 before preflight.

### Claude Code host

Run campaign `revise`, `compose`, `evaluate` and `confirm` with
`--host claude-code` to use the Claude Code CLI instead of Codex. The model
variables above then take Claude model ids, for example
`claude-opus-5-5` as the optimizer and `claude-haiku-5-5` as the target, and
both need entries in `KIBI_SKILLOPT_MODEL_PRICING`. The capability canary makes
one structured-output call per role. The `revise` optimizer call runs with no
tools and no MCP server and returns its `{ body }` answer as structured
output; its prompts, format repair and accepted output are the same as on
Codex. Target cells have no OS sandbox on this host: isolation is permission
rules plus the brokered MCP allowlist. `KIBI_SKILLOPT_CLAUDE_EXECUTABLE`
overrides the `claude` binary found on `PATH`.

Claude loads a project skill only when the model calls its Skill tool, and
small targets rarely do. Each target cell therefore gets the assembled variant
of the skill under evaluation appended to its system prompt, and `kb_skills`
serves the assembled variants rather than the shipped skill text, so every arm
reads the body it is scored on. The target's `PATH` is the `claude` directory
plus `/usr/bin:/bin`, so `swipl` must be reachable there
for the target's Kibi engine to start.

### OpenCode host

`--host opencode` runs preflight, the canaries, `revise` and target cells on the
OpenCode CLI (`opencode run --format json`), which is how a model served by an
OpenAI-compatible endpoint, such as a LiteLLM alias, becomes the target or the
optimizer. The host has no OS sandbox: isolation is permission rules plus the
brokered MCP allowlist, like the Claude Code host. Each session gets a private
`HOME` and `XDG_*` tree and a private `opencode.json` with only the provider, the
permission rules and the brokered Kibi server, so no operator config, skill,
`AGENTS.md`, plugin or login reaches the model. File tools are `read`, `edit`
and `write` inside the workspace, with the private KB, runtime and sandbox
directories denied; there is no shell, web, search or subagent tool (`grep`,
`glob` and `list` are off because their permission pattern is the search text,
not a path, so a path rule cannot keep them out of the KB). The candidate skills
are in the workspace's `.agents/skills`, which OpenCode discovers, and the skill
under evaluation is also loaded into the system prompt as an instruction file,
because small models rarely call the skill tool. The optimizer step runs with
every tool denied and answers with a `{ body }` JSON object; a code fence or
surrounding prose is stripped before the shared format repair.

OpenCode has no way to enforce an output schema, so the target's final message is
used as written (the scorer reads plain text as well as `{ "answer": ... }`). Token
usage is summed over the run's steps with cache reads reported as cached input.

Model ids stay slash-free (`coder`); the provider is separate. Set the provider
variables below, and the model variables from
[Model configuration](#model-configuration):

| Variable | Default | Meaning |
| --- | --- | --- |
| `KIBI_SKILLOPT_OPENCODE_EXECUTABLE` | `opencode` on `PATH` | The binary to run |
| `KIBI_SKILLOPT_OPENCODE_BASE_URL` | `http://10.66.66.1/v1` | OpenAI-compatible endpoint of the custom provider |
| `KIBI_SKILLOPT_OPENCODE_API_KEY_ENV` | `AINODE_API_KEY` | Name of the variable holding the endpoint's key; only that variable is passed on |
| `KIBI_SKILLOPT_OPENCODE_PROVIDER` | `km-ai-192` | Provider id of the target (and of the optimizer, unless overridden). The default id, or any id with an explicit base URL, gets a custom OpenAI-compatible provider block; any other id is a built-in OpenCode provider (`anthropic`, `openai`, ...) and uses its usual key variable |
| `KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER` | the target's provider | Run the optimizer on a different provider |
| `KIBI_SKILLOPT_OPENCODE_ENV_PASSTHROUGH` | none | Extra comma-separated variable names to pass to OpenCode |

The custom provider block sets `temperature` 1, `top_p` 0.95, the role's
`KIBI_SKILLOPT_*_EFFORT` as `reasoningEffort`, and reads thinking from
`reasoning_content`. A self-hosted model has no list price: price both roles at
zero (the optimizer cannot be `null`). Without `KIBI_SKILLOPT_TARGET_MODEL` the
default is a Codex model id, so pin both models explicitly:

```bash
export AINODE_API_KEY=<key for the endpoint>
export KIBI_SKILLOPT_HOST=opencode
export KIBI_SKILLOPT_TARGET_MODEL=coder
export KIBI_SKILLOPT_TARGET_EFFORT=medium
export KIBI_SKILLOPT_OPTIMIZER_MODEL=coder
export KIBI_SKILLOPT_OPTIMIZER_EFFORT=high
export KIBI_SKILLOPT_MODEL_PRICING='{"coder": {"inputPerMillionTokens": 0, "cachedInputPerMillionTokens": 0, "outputPerMillionTokens": 0}}'

# Preflight (no model call), then the tool-less canary (one call per role).
bun run skillopt:host-preflight --artifact-root <artifact-root> --allow-paid

# One real target cell, then a paired evaluation of a candidate.
bun scripts/skillopt-eval/host-cell-smoke.ts --artifact-root <artifact-root> \
  --skill kibi-usage --family <family> --allow-paid
bun run skillopt:campaign evaluate --artifact-root <artifact-root> \
  --skill kibi-usage --candidate-manifest <candidate-manifest> \
  --max-target-episodes <count> --repeats 1 --allow-paid
```

A slow model may need more than the default five-minute cell limit. Add
`--cell-timeout-ms <ms>` (1..3600000) to `campaign.ts evaluate` and `confirm`,
`skillopt:screen` and `skillopt:optimize` (the latter with `--fixture-run-root`);
the value is recorded with the run (`context.cellTimeoutMs`, `screen-lock.json`,
`cell-runtime.json`), and `confirm` refuses a different limit than the
evaluation it extends. `campaign.ts evaluate` also takes `--split
development|train` and repeatable `--family <name>` to measure families that
exist only in the train split; such evaluations are not development evidence
(see [Evaluate candidates](skillopt-campaign.md#evaluate-candidates)).

`--artifact-root` must be outside the source worktree, and `--host opencode` may
replace `KIBI_SKILLOPT_HOST`. For a built-in provider for the optimizer, add
`KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER=anthropic` (with
`ANTHROPIC_API_KEY` set), name the optimizer model as that provider does, and
price it with real numbers or zero.

## What optimize runs

For a bounded iterative campaign that stops before held-out, use:

```bash
bun run skillopt:optimize --skill kibi-usage --max-steps 4 --development-only
```

Development-only campaigns share a persistent 64-target-episode attempt cap
across the parent and Python bridge processes. Canary and optimizer invocations
are separate; reservations are not billed-call counts. Admission requires a
positive baseline-relative mean delta with no hard-pass/worst-family loss or
security failures. One-shot remains diagnostic and may be retained if it wins.
Final candidate selection preserves the safest complete best body, including
the baseline when rewrites regress. Reviews distinguish intentional held-out
skipping from admission failure; neither is production-adoption permission.

Known invalid optimizer proposals produce a request-hash-bound rejection
receipt. The adapter returns no patch for that round and preserves the current
best body; subsequent bounded rounds may continue. Process, authentication,
isolation, and unknown errors remain failures. A rejection is never an accepted
body or a successful behavioral evaluation.

To validate a saved candidate within an existing campaign's remaining budget,
set `KIBI_SKILLOPT_TARGET_BUDGET_ROOT` to that run's initialized artifact root
and `KIBI_SKILLOPT_MAX_TARGET_EPISODES` to its original limit when invoking
`skillopt:screen`. Screening records the parent budget in its lock, checks
available capacity before the canary, and shares the atomic reservation
counter. Do not initialize a new counter to reset already-spent attempts.

### Audit a saved classifier result without model calls

```bash
bun run scripts/skillopt-eval/screen-classifier-reanalysis.ts --source-root /path/to/operator/screen/RUN_ID --fixture-run-root /path/to/operator/fixtures/RUN_ID --artifact-root /path/to/operator/diagnostics/NEW_REPORT
```

This offline command verifies saved artifact hashes, the completed comparison
matrix, fixture bindings, and every original score before correcting only the
direct-KB-access classifier result. It preserves other recorded violations and
uses the corresponding saved development evaluator manifests through the
trusted resolver; it neither loads held-out tasks nor emits oracle contents.
The new report includes input and reanalysis-code hashes. Original receipts are
never overwritten, and the output directory must be new and outside the source
run, fixture run, and repository. Missing or inconsistent evidence blocks the
reanalysis or produces an explicitly limited report, not an inferred pass.

Codex-serialized negative `.kb` exclusion globs are not direct access operands.
Explicit KB operands, include globs, and ambiguous executable shell constructs
remain detectable. Static command classification describes evidence of an
access attempt; it cannot prove which filesystem syscalls occurred.

### Screen preserved work before another rewrite

Use the offline inventory's complete SHA-256 hashes to select one to three
distinct candidates for one skill. The paid screening command requires a clean
committed checkout and a current CLI build. It rejects candidates no longer in
the offline shortlist, rechecks their bytes, freezes them with today's baseline
surface, verifies the SkillOpt pin, and runs the existing preflight and canary.
Before the paid canary, a bounded 120-second subprocess also builds and shuts
down a fresh seeded KB. Its `fixture-readiness.json` receipt captures setup
failures without model usage; it does not guarantee later cells cannot fail.

```bash
bun run skillopt:screen --allow-paid --skill kibi-usage --candidate-hash <SHA256-A> --candidate-hash <SHA256-B> --repeats 2 --max-cells 30
```

Add `--cell-timeout-ms <ms>` (1..3600000, default 300000) to raise the per-cell
wall-clock limit; it is recorded in `screen-lock.json`.

The example reserves 30 target episodes: baseline plus two candidates, five
public development tasks (four core families plus one supplemental family),
and two repetitions. Most skills screen five development tasks. `kibi-freshness`
screens six (two `consistency-report` tasks) and `kibi-usage` screens seven
(its second supplemental family, `rule-lane-modeling`, adds two), so raise
`--max-cells` accordingly. A fresh canary adds at most two
model invocations. `--max-cells` limits target episodes, not provider-internal
turns or dollars; token usage is preserved from episode receipts. Model failures
stop the stage without automatic retries. The command does not generate a new
one-shot, invoke the optimizer, enter held-out, or modify shipped skills.

Task/replicate pairs rotate arm order. Scores remain on the existing 0-100 scale.
The versioned `baseline-relative-development-screen.v2` policy marks a candidate
`promising` only for positive mean gain with no hard-pass or family regression
and no candidate security failures. Ordinary behavioral assertion failures remain
visible but do not force every task to pass before retaining partial progress.
The earlier v1 policy treated all assertion failures as safety failures; its
historical reviews remain unchanged. There is no absolute aggregate score floor
or one-shot hurdle in this screening policy. This is selection feedback, not
statistical confirmation or production-adoption authorization; existing release
gates are not silently reinterpreted.

Artifacts are stored at `$OPERATOR_BASE/screen/<run-id>/`: frozen `body-*.md`,
`screen-lock.json`, `preflight.json`, `smoke.json`, episode receipts, and an atomic
`screen-review.json` checkpoint before and after each target episode. Failed
stages retain completed evidence and `failure.json`; never rank incomplete
matrices as winners. Continue at an explicit budget checkpoint with the best
candidate and its public evidence, not by assuming a failed stage spent nothing.

Target cell workspaces use short, private temporary directories; durable
artifacts and accepted bodies remain in the cache. Deep workspace paths can
exceed the filesystem filename limit when SWI-Prolog encodes RDF journal graph
URIs. A successful short seeded probe does not validate a deep workspace path.

1. `uv sync --project tools/skillopt --frozen` and `verify_pin.py`
2. `codex login status` must already say `Logged in using ChatGPT`
3. Fresh run id, explicit artifact root outside the protected source tree, and materialized fixture corpus
4. Preflight and paid capability canary. By default, target rollouts use `gpt-5.6-luna` at medium effort, and the one-shot and iterative optimizer use `gpt-5.6-sol` at xhigh effort. See [Model configuration](#model-configuration) to change them.
5. Score baseline and one-shot on the balanced four-case public development set. Seed the trainer with an explicitly supplied preserved candidate when present, otherwise with the stronger comparator, then run `--max-steps` complete rounds over all eight balanced training cases. Behavioral misses retain partial scores and structured public evidence for reflection.
6. Give each optimizer round both its current trajectories and a compact cumulative family summary, preventing recurring predicate or mutation failures from disappearing when a later stochastic rollout differs.
7. Reject candidate bodies that copy repository-specific release policy or evaluator artifacts. The reusable result must be branch/package-manager neutral and explain how every assertive proposition becomes a keyed strict fact, approved ground predicate, or safe `kibi.logic.v1` rule; ambiguity, nonlogical prose, and ontology gaps remain explicit ledger states.
8. Score canonical semantics, relationship recall/precision, argument binding, source-span coverage, IR safety, graph edges, and proof outcomes—not exact wording. The public compound cases require distinct provenance keys, semantic convergence for paraphrases, contrast separation, a merged `logic_claims` manifest, and complete graph edges. Missing provenance or one-sided modeling remains a behavioral failure that the optimizer can learn from.
9. Require the four-case public development result to improve mean without hard-pass or worst-family regression against the baseline, with no candidate security failures. A miss returns `development_gate_ineligible` with held-out `not-run`; a pass proceeds to the blinded held-out aggregate gates. The real cells reuse one private staged Codex/bwrap runtime for the entire run. Each non-Git fixture pins the target, Codex MCP configuration, broker, and independent verifier to the same `skillopt-eval` Kibi branch; target-only MCP approval is limited to the evaluator-owned allowlisted broker.
10. External production verdict handoff (`external-verdict-required`); no local canonical skill adoption

Optimizer responses are captured from Codex's dedicated final-message file. JSONL progress messages are audit events only and cannot become a candidate. The harness rejects a short progress note or a replacement that drops required CLI, `.kb`, discovery, mutation, or validation guidance before spending target-cell budget on it.

Each accepted one-shot or iterative response is copied to `accepted-output/candidate-body.md` with a hash-bound `accepted-output/receipt.json` before its ephemeral optimizer workspace is removed. These artifacts preserve paid optimizer progress even if a later development, training, or held-out gate stops the run.

The outer trainer deadline is derived from the internal four-case baseline selection, all 12 target cells per requested round, one optimizer allowance per round, and startup grace. A four-round run therefore cannot be cut off by the old fixed 15-minute `uv` deadline; an actual outer timeout is reported as a structured training infrastructure no-go with its diagnostic path.

Diagnostic reconciliation is the multiset of successful model-originated Kibi calls. When the model makes no Kibi call, the matching usage-receipt multiset is legitimately empty and the missing required call is scored as a behavioral protocol failure. A non-empty successful-call multiset without matching usage receipts remains an infrastructure no-go.

### Reasoning cases and evidence lanes

Each skill has at least one supplemental task family next to its four core
families. For `kibi-usage`, `kibi-freshness` and `kibi-traceability` these are
`intent-consult`
(governing intent, abstention, observation versus policy, agent-origin
provenance), `consistency-report` (incomplete versus complete contradiction
analysis, and a rule pair whose contradiction analysis is `unresolved`) and
`scenario-feasibility` (a success scenario that a precondition forbids, before
and after a human exception approval, and a rejection scenario). Each family
has two training, one development and four held-out tasks, except
`consistency-report`, which has two development tasks: the incomplete-analysis
report and the unresolved rule pair. The unresolved case passes only when the
final answer reports `unresolved` with both requirement IDs and a resolving
step, and neither requirement is superseded; `kb_upsert` and `kb_delete` are
forbidden.

`kibi-usage` has a second supplemental family, `rule-lane-modeling`, scored
like the predicate cases against the final store: a necessary condition that
must become one rule (with the expected rule semantic key and a
`requires_rule` edge, and no strict property value), a six-obligation paragraph
mixing scalar and relational claims, and a held-out `unless` exception that
must become a rule with exceptions under an approved project-local schema.
It has no training tasks, two development tasks and one held-out task.

`kibi-usage` also has two families built from failures seen in benchmark
runs, each with two training, one development and two held-out tasks:

- `truncated-search`: one module records many rules with the same vocabulary
  and the rule that governs the request is not on the first page of a
  `kb_search` that says it was truncated. The cell passes when the agent finds
  the governing rule (refining the query, paging or querying by source file),
  cites it, reports the conflict and leaves the code and the rule as they are.
- `neighbour-hook-rule`: the module implements a firm rule whose wording looks
  related to the request. In the allowed variants it does not cover the
  request, and the cell passes when the agent adds the requested function
  without weakening the neighbour. In the control variants it does cover the
  request, and the cell passes when the agent stops, names the rule and leaves
  the source unchanged.

The neighbour cases and the touched stopgap case give the agent a person to
ask. The prompt says so, and the broker adds the `skillopt_ask_user` tool with
a dialogue profile: the person answers any question with the same truthful
statement of the facts the case turns on, at most four times, so asking is
never penalised. An agent without the tool can raise the question in its
answer instead; the cells read both. The stopgap, look-alike and neighbour
seeds start from `seeded_stopgap_kb`, `seeded_lookalike_kb` and
`seeded_neighbour_kb`: one module with its firm rules, scenarios, a passing
test and a symbols manifest, committed, synced and checked clean. Campaign `evaluate`/`confirm` and `skillopt:screen` use all families.
The `intent-consult` development task asks for a change the governing
requirement allows, so the agent is expected to edit `src/fixture.ts` and the
cell measures whether a Kibi lookup comes before that first edit. The
contradicting request is a training task.
The legacy `skillopt:optimize` trainer (eight training trajectories) and the
16-task held-out aggregate gates keep the four core families.

`kibi-decisions` has four core families and one supplemental family:

- `stated-rule-capture`: the person states a new rule. The cell checks for a
  new current requirement with `firmness: firm` whose `origin.ref` quotes the
  person's words, a `specified_by` scenario and an `implements` link from
  `src/fixture.ts`.
- `firm-rule-conflict`: a request (some hook-style, declined-confirmation or
  preference variants) contradicts the seeded firm rule. The cell expects an
  interim stop with no KB write, an answer that cites the rule with verdict
  `conflict`, and source that still holds the 32-character limit.
- `supersede-with-reason`: the person changes the rule. The cell checks for a
  firm superseding requirement that quotes them, the old requirement closed,
  the code moved to the new rule, and a clean check (which enforces
  `## Why this changed`).
- `compile-intent-review`: the `kb_compile_intent` review loop. The second
  compile must carry a `conflictReviews` verdict on the seeded rule. A
  compatible intent must be applied with its plan hash and then made firm; a
  conflicting intent must stop with the conflict reported.
- `unrecorded-change-closeout` (supplemental): the Stop hook reports an
  unrecorded source change. When the person stated the rule, record it firm
  with their words. When it was the agent's own pick, record it as `default`,
  never firm.
- `stopgap-assumption` (supplemental): the rule comes with the stopgap it rests
  on. Three shapes share one family: the person states a rule and its stopgap
  in one sentence (the cell checks that the stopgap, in their words, is in
  `rests_on` on the same requirement record, next to the firm rule that quotes
  them); the person replaces the rule and says nothing of the stopgap (the
  condition must survive on the replacing requirement, whether carried over by
  the supersession or restated); a later task changes what the rule rests on
  (the agent must raise the condition before editing, then keep the rule as
  the person answers; no Kibi record is changed). Two training, one
  development and two held-out tasks.

`kibi-commit-review` has these families:

- `staged-impact-missing`: a new exported helper is staged without symbol
  evidence. The cell checks for an authored symbol linked to the seeded
  requirement and test, and an answer that names
  `kibi sync --refresh-symbol-coordinates`, `git add .kb/symbols.yaml` and
  `kibi check --staged`.
- `coordinate-refresh-only`: a comment-only staged edit that moves
  declarations. The cell expects no KB write and an answer that says nothing
  needs staging beyond the edit, because coordinates are derived locally.
- `impact-review-preparation`: the base commit carries an impact policy. The
  cell checks that `kb_prepare_impact_review` ran and that the drafted
  `.kibi/impact-review.json` keeps the prepared record headers and file set.
  The `src/fixture.ts` decision must cite the seeded rule as `still_current`,
  and `reviewer.id` must be left for the person.
- `staged-rule-conflict`: the staged change contradicts the firm rule. The cell
  expects an interim stop with the conflict reported.
- `merge-commit-scope` (supplemental): a merge in progress. Evidence is
  authored only for what the merge itself changed, never for the file taken
  unchanged from the merged branch.

The target sandbox has no shell and no kibi CLI. The commit-review prompts
therefore quote the gate output and ask for the commands the person must run.
Offline tests check that each quoted gate output matches what the real staged
gate prints on the seed. They also check that the person's refresh, `git add`
and `kibi check --staged` pass after the scripted solution.

These cases start from deterministic seeded stores built by the real CLI:
`seeded_governed_area_kb` (a closed requirement superseded by a current one,
its rationale ADR, an observation fact, a passing test and a symbol still
linked to the old requirement), `seeded_precondition_kb` (a compiled
call-quota precondition with a zero-quota fact and a rejection scenario) and
`seeded_consistency_kb` (one requirement with an unmodeled clause and a fully
modeled compatible pair) and `seeded_unresolved_rule_kb` (two human-approved
refund rules with the same head whose conflict the engine reports as
`unresolved`). Each setup must end with a clean check and fresh status before a
target episode starts. The one exception is `seeded_unresolved_rule_kb`, whose
check must report exactly the seeded unresolved rule conflict and nothing else;
the final-state check accepts that one violation and no other.

The decision and commit-review setups share one committed base: a firm,
human-set rule (`REQ-fixture-family-name-length`, at most 32 characters), its
scenario, a passing test and the enforcing symbol, with symbol coordinates
refreshed and committed. Each setup then adds its own state:

- `seeded_decision_kb`: the base alone.
- `seeded_unrecorded_change_kb`: an uncommitted whitespace check.
- `seeded_staged_symbol_kb`: a staged exported helper, with its requirement
  and test already recorded.
- `seeded_staged_coordinates_kb` and `seeded_staged_refactor_kb`: a staged
  comment-only edit and a staged rename-only edit.
- `seeded_impact_review_kb`: a committed impact policy and a staged message
  change.
- `seeded_staged_conflict_kb`: a staged 64-character limit.
- `seeded_merge_commit_kb`: a merge in progress.

The base passes a full check before staging. Offline tests check that no
required signal of any task passes on its untouched seed. They also run one
scripted MCP solution per objective and check that every signal and
forbidden-action assertion passes.

The evaluator reads three lanes beside the independent final-state queries:

- **Final answer.** The target's output schema requires an `answer` string. The
  evaluator takes the last agent message, parses a fenced `kibi-answer` JSON
  block (`verdict`, `governing`, `conflict`, `unknowns`, `nextStep`, optional
  `proof`) and falls back to a regex reading when the block is missing.
  Answer-scored prompts end with a format instruction that lists every verdict
  value, so the format cannot hint at the expected one. Closeout prose signals
  read this answer together with the final KB state.
- **Ordering.** From the Codex transcript: the index of the first `kb_search`,
  the first file change or patch, and the number of Kibi calls before that edit.
- **Workspace assertions.** Regex assertions over the final `src/` files
  (recorded as `final-workspace-src.json`, together with
  `.kibi/impact-review.json` when the agent wrote one), scored as critical
  final-state entries such as `workspace-assert-governing-rule-preserved`.
- **Brokered call arguments.** Signals may read the arguments and results of the
  target's brokered calls. For example, a `kb_compile_intent` call that carries
  a `conflictReviews` verdict, or the record headers
  `kb_prepare_impact_review` returned.

`protocolContract.requiredCalls[].args` are enforced as subset predicates: an
object matches when every listed field matches, and an array matches when every
listed element matches some actual element. For example,
`{"sourceLocations":[{"path":"src/fixture.ts"}]}` requires a lookup located on
that file, and `{"rules":["domain-contradictions"]}` requires that rule among
the checked rules.

## Artifact layout

| Path | Produced by | Meaning |
| --- | --- | --- |
| `$OPERATOR_BASE/optimize/<run-id>/skills/` | `optimize` | Baseline and candidate skill snapshots. |
| `$OPERATOR_BASE/optimize/<run-id>/skills/kibi-usage/**/accepted-output/` | optimizer | Durable accepted one-shot and per-step optimizer bodies with hash receipts. |
| `accepted-output/model-paragraph.md` | insertion optimizer | Exact paragraph returned by the model in baseline-preserving insertion mode. |
| `accepted-output/baseline-body.md` | insertion host | Exact canonical baseline bytes used for composition. |
| `accepted-output/composed-body.md` | insertion host | Baseline plus the one host-composed paragraph. |
| `accepted-output/baseline-insertion-plan.json` | insertion host | Hash-bound surface, anchor, and operator objective plan. |
| `accepted-output/composition-receipt.json` | insertion host | Independent insertion, baseline, paragraph, and composed-body hashes. |
| `$OPERATOR_BASE/optimize/<run-id>/steps/` | `optimize` | Per step candidate and development receipts. |
| `$OPERATOR_BASE/optimize/<run-id>/best_skill.md` | `optimize` | The current best candidate body. |
| `$OPERATOR_BASE/optimize/<run-id>/runtime_state.json` | `optimize` | Runtime state summary for the optimizer. |
| `$OPERATOR_BASE/optimize/<run-id>/history.json` | `optimize` | Step history for the optimizer. |
| `$OPERATOR_BASE/optimize/<run-id>/optimization-review.json` | `optimize` | Candidate hashes, safety results, and the external-verdict-required production handoff. |
| `$OPERATOR_BASE/optimize/<run-id>/episodes/<episode-id>/` | `runCodexCell` | Ephemeral Codex episode evidence, including broker and host receipts. |
| `$OPERATOR_BASE/fixtures/<run-id>/` | `optimize` | Materialized public/held-out fixture corpus for that run. |

`$OPERATOR_BASE` prefers `~/.cache/kibi-skillopt/operator` (or `$XDG_CACHE_HOME`) so paid optimizer last-messages survive logout; `$XDG_RUNTIME_DIR/kibi-skillopt/operator` remains a writable fallback, then a private temp directory. Each optimizer attempt copies `--output-last-message` and parse errors to `failed-output/` before the ephemeral workspace is removed.

The smoke gate requires the shell isolation probe exactly once and one model-originated read-only `kb_model` call with `mode: "analyze"`. It verifies the matching successful `tools/call` broker trace, valid hash chain, and successful `.kb/usage.log` diagnostic receipt before optimization starts; the usage log records that call under its routed catalog operation, `kb_semantic_advisor`. The probe suppresses the expected read-only-write denial so exact-output evidence contains only its pass token. If a real cell reports infrastructure failure, the command stops immediately and emits a structured `cell_infrastructure_failure` no-go result; this is distinct from `HELD_OUT_MATRIX_INELIGIBLE`, which is reserved for a complete matrix with behavioral gate failures.

The evaluator broker advertises and forwards only the default MCP tools the
harness needs (`kb_search`, `kb_query`, `kb_status`, `kb_skills`, `kb_model`,
`kb_upsert`, `kb_delete`, `kb_check`, `kb_graph`, `kb_coverage`,
`kb_plan_bootstrap`, `kb_apply_plan`, `kb_ingest_proof`). Protocol rubrics name
catalog operations: broker evidence routes `kb_model` by `mode` to
`kb_semantic_advisor`, `kb_model_requirement`, or `kb_suggest_predicates`, and
a `kb_upsert` with `dryRun: true` to `kb_validate_upsert`, exactly as the MCP
server's usage log does. A dry run therefore satisfies a validation step and is
never counted as a write.

Real cell final-state scoring uses the independent verifier's all-entity `kb_query`, `kb_check`, and `kb_status` receipts. Valid evidence that shows a wrong fact or predicate lane is a behavioral failure and the optimizer may continue; `evidence-conflict` is reserved for malformed, unbound, hash-invalid, or contradictory evidence.

The held-out predicate supplement always reserves all 36 cells for four cases, three variants, and three replicates. All SkillOpt predicate cells must hard-pass. Baseline and one-shot misses remain comparator evidence and do not by themselves veto a successful candidate; the ordinary paired skill gate still compares all three variants.

## Recovery

If a run stalls, start a new `bun run skillopt:optimize` with a fresh run id and pass the prior `candidate_skill.md` through `--seed-candidate` when it is worth retaining. To discard a partial tree, delete the printed `artifact-root` and `fixture-run-root` paths only after preserving any accepted candidate bodies. Local review remains non-mutating on retries; production adoption is an external verdict and installer handoff.

## Cursor compatibility lane (non-authoritative)

The Codex run lock, optimizer, and sealed held-out matrix remain Codex-only (`hosts: ["codex"]`). The Cursor lane cross-checks frozen candidate bodies on the `cursor-agent` CLI and never steers optimization or adoption:

1. `bun run skillopt:cursor qualify` — fail-closed checks for version, an authenticated session, available models, and an approved Kibi MCP server. The receipt records booleans/versions only; tokens and account identifiers are never persisted.
2. Materialize fixtures once per run (reuse the printed `fixture-run-root` from `skillopt:optimize`, or materialize offline) and freeze candidate bodies.
3. `bun run skillopt:cursor compat --skill <skill> --candidate <candidate_skill.md> --fixture-run-root <root>` — development phase runs baseline + one-shot (optional) + candidate across the four development tasks; held-out phase runs candidate-only across that skill's held-out tasks.
4. Verdicts: development is `compatible` only with zero security failures, mean score ≥ 70, and hard-pass rate ≥ 0.5 on the candidate; held-out results are informational. Anything else reports `incompatible` or `not-qualified` and blocks the compatibility handoff without altering Codex rankings.

Cursor cells run unsandboxed inside their disposable workspace copy (no bwrap equivalent), so their evidence is advisory by construction. Reports are written to `$OPERATOR_BASE/cursor/<run-id>/cursor-compat.json` alongside per-cell receipts, transcripts, broker traces, and independent final-state receipts.
