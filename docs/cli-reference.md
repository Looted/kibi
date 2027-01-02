# CLI Reference

This document provides complete command-by-command documentation for the kibi CLI. The CLI is both a human-facing command surface and an agent-accessible peer of MCP.

## Dedicated JSON operation routes

The CLI exposes the canonical public operation catalog as a peer to MCP. Every route accepts one JSON object through `--input <file|->`, where a path is resolved from the current working directory and `-` reads standard input exactly once. JSON mode writes one structured JSON value followed by a newline to stdout. Every route also takes `--schema`, which prints the JSON Schema its input is validated against, with each field and its allowed values. When a route rejects its input with `VALIDATION_FAILED`, the message names each failing field and points at `--schema`. Commands that accept `--format json` also accept `--json` as an alias; combining `--json` with another `--format` value is an error.

```bash
# Read an input object from a file
kibi query --input request.json

# Read the same object from stdin
printf '%s\n' '{"query":"login","limit":10}' | kibi search --input -
```

The input root must be a JSON object that matches the corresponding operation schema. In JSON mode, do not also pass business flags or positional arguments; mixed input is rejected. Optional `_diagnostic_telemetry` is transport metadata and is removed before business-schema validation. Add the global `--diagnostic-mode` flag to append the operation outcome to `.kb/usage.log`; supplied opaque `session_id` and `actor_id` fields are preserved for workflow correlation.

| Operation | Dedicated CLI route |
| --- | --- |
| `kb_skills_list` | `kibi skills-list --input <file|->` |
| `kb_skills_load` | `kibi skills-load --input <file|->` |
| `kb_skills_read` | `kibi skills-read --input <file|->` |
| `kb_skills` | `kibi skill --input <file|->` |
| `kb_query` | `kibi query --input <file|->` |
| `kb_search` | `kibi search --input <file|->` |
| `kb_status` | `kibi status --input <file|->` |
| `kb_find_gaps` | `kibi find-gaps --input <file|->` |
| `kb_coverage` | `kibi coverage --input <file|->` |
| `kb_graph` | `kibi graph --input <file|->` |
| `kb_semantic_advisor` | `kibi semantic-advisor --input <file|->` |
| `kb_model_requirement` | `kibi model-requirement --input <file|->` |
| `kb_suggest_predicates` | `kibi suggest-predicates --input <file|->` |
| `kb_model` | `kibi model --input <file|->` |
| `kb_plan_bootstrap` | `kibi plan-bootstrap --input <file|->` |
| `kb_compile_intent` | `kibi compile-intent --input <file|->` |
| `kb_apply_plan` | `kibi apply-plan --input <file|->` |
| `kb_ingest_proof` | `kibi ingest-proof --input <file|->` |
| `kb_validate_upsert` | `kibi validate-upsert --input <file|->` |
| `kb_upsert` | `kibi upsert --input <file|->` |
| `kb_record` | `kibi record --input <file|->` |
| `kb_delete` | `kibi delete --input <file|->` |
| `kb_supersede` | `kibi supersede --input <file|->` |
| `kb_check` | `kibi check --input <file|->` |
| `kb_review_firm_edit` | `kibi review-firm-edit --input <file|->` |
| `kb_prepare_impact_review` | `kibi prepare-impact-review --input <file|->` |
| `kb_author_impact_review` | `kibi author-impact-review --input <file|->` |
| `kb_sparql_remote` | `kibi sparql-remote --input <file|->` |

The MCP catalog has 20 tools rather than one per operation, and a session
lists all of them at level `test` unless the `core` profile is chosen (at level
`remember`, `full` lists only the knowledge tools; see the
[MCP reference](mcp-reference.md#tool-list)); under `core` or `remember`, the
rest run through the routes above with the same input. The consolidated routes `kibi skill` and `kibi model` match the MCP tools
`kb_skills` and `kb_model`, and the narrower routes stay available:

- `kibi skill` takes `action: "list" | "load" | "read"` plus `id` and
  `resource`, and returns the routed operation's payload with `action`.
- `kibi model` takes `mode: "analyze" | "requirement" | "predicates"` plus the
  inputs of `semantic-advisor`, `model-requirement`, or `suggest-predicates`
  (`text` is always required), and returns that operation's payload with
  `mode`.
- `kibi upsert` refuses a fact write that makes two current requirements
  grounded on the fact contradict where they did not before, and lists the
  other current requirements on the quantity a value fact write changes under
  `siblings`, each also a warning and a required `nextActions` entry; the dry
  run does both without writing. `kibi apply-plan` runs the contradiction
  check once after every step. See
  [Writes the contradiction check refuses](inference-rules.md#writes-the-contradiction-check-refuses).
- `kibi upsert` accepts `"dryRun": true`: it runs the `validate-upsert`
  checks, writes nothing, and returns the validation payload plus
  `dryRun: true` and `skippedEffects`. With `"plannedFacts": [...]` (the
  `applyPlan` entries of `kibi model`) the dry run stages those fact writes
  first, so a grounding link to a fact that does not exist yet validates and
  the contradiction preview sees the KB as it would be after the batch
  (`stagedFacts`, `whatIf`). Without `dryRun` the same input is an atomic
  batch: the facts and the payload are checked once together and written
  together, and a refusal writes no file, no store entity and no pending-source
  receipt. `"removeRelationships": [{"type", "from", "to"}]` removes those
  relationships in the same atomic write, from the compiled store, the
  relationship shards and the authored documents that declare them, so a
  removed edge does not return at the next sync; a relationship that does not
  exist, or that the same call adds, refuses the whole call. A symbol payload
  is not batched.
- `kibi record` records a stated rule (`statement`, `why`, `saidBy`,
  `quote`, `code`, `test`) as one `kibi upsert` payload, then runs
  `kibi check --changed` over the files `code` names and returns the payload,
  the write result, the verdict (`commitAllowed`, findings with `blocks`) and
  the remaining `nextActions`. `"dryRun": true` returns the payload and writes
  nothing. Other fields are refused with a pointer to `kibi upsert`. See the
  [MCP reference](mcp-reference.md#kb_record).
- `kibi delete` accepts `"dryRun": true`: a relationship or direct entity
  delete runs its preflight, writes nothing, and returns `outcome: "dry_run"`
  with `wouldDelete`, the `sourceWrites` a commit would make, and
  `skippedEffects`. An id authored in a Markdown or YAML source is never
  deleted directly: the route writes nothing and returns
  `outcome: "plan_returned"` with `deletionPlan` and a `nextActions` entry
  whose `input` is the exact `kibi apply-plan` input
  (`{"plan": …, "approvedPlanHash": …}`). Pass that unmodified, or rerun
  `kibi delete` with the same `ids` and `"approvedPlanHash"` set to
  `deletionPlan.planHash` to apply it in one call (a stale or different hash
  fails with `DELETE_PLAN_HASH_MISMATCH` and writes nothing). An authored
  requirement returns `outcome: "supersession_required"` and a `kb_upsert`
  supersession next action instead. See the
  [MCP reference](mcp-reference.md#kb_delete) for every field.
- `kibi supersede` replaces a requirement in two calls. The first call takes
  `from` (the current requirement), `to` (a fresh id), `statement`, `why` and
  `origin`, writes nothing and returns `outcome: "plan_returned"` with a
  `planHash` and the plan: the new requirement (a `supersedes` link, the
  firmness, reason and `rests_on` carried over, and `## Why this changed`),
  the old requirement closed, every `implements`, `validates`, `specified_by`
  and `verified_by` link moved with the old edge removed from the store, the
  relationship shards and the symbol manifest, facts cloned for clauses whose
  text is unchanged, the tests to prove again, and every source line that
  names the old id (`supersede.sourceTags`; source files are never edited).
  The second call repeats the input with `"approvedPlanHash"` set to the
  `planHash`: the plan is recomputed and applied all or nothing through the
  `kibi apply-plan` journal, and a stale or different hash fails with
  `SUPERSEDE_PLAN_HASH_MISMATCH` and writes nothing. A link to the old
  requirement that the plan neither moves nor finds in `keep` (`{type, from,
  to}` triples) blocks the plan (`status: "blocked"`). A firm rule needs
  `origin.kind: "human"` and the person's words in `origin.ref`. It refuses an
  old requirement that is already closed or superseded and a `to` that exists.
  See the [MCP reference](mcp-reference.md#kb_supersede) for every field.
- `kibi apply-plan` with `"recoveryJournalId": "bootstrap-…"` resumes a
  bootstrap plan whose process died mid-action without journal edits: the
  interrupted action is re-applied and a source lock left by the dead process
  is reclaimed and recorded in the journal. The MCP-only `async` field is
  ignored; the CLI always applies synchronously.

```bash
printf '%s\n' '{"action":"load","id":"kibi-usage"}' | kibi skill --input -
printf '%s\n' '{"mode":"predicates","text":"Admins may export audit logs."}' | kibi model --input -
printf '%s\n' '{"type":"req","id":"REQ-auth-session-timeout","properties":{"title":"Session timeout","status":"open"},"dryRun":true}' | kibi upsert --input -
printf '%s\n' '{"statement":"Sessions must expire after 30 idle minutes.","why":"Reason not stated","saidBy":"agent","code":[{"file":"src/session.ts","symbol":"expire"}],"dryRun":true}' | kibi record --input -
```

See the [MCP reference](mcp-reference.md#catalog-operations-mcp-calls-and-cli-routes)
for the full catalog operation to MCP call to CLI route table.

### JSON-route exit codes

| Exit code | Meaning |
| --- | --- |
| `0` | Input validated and the operation completed successfully. |
| `1` | The operation started but failed, including Prolog, filesystem, network, or other runtime failures. |
| `2` | Invocation or input error, including missing/unreadable input, malformed JSON, a non-object root, conflicting flags/positionals, unknown operations, or schema validation failure. |

A failed route writes its JSON result with `status: "error"` and `error.code`, `error.message` on stdout, and one line on stderr naming the code and pointing to that message (`Error [CODE]: see error.message in the JSON result on stdout`), so the message is printed once. An input error found before the route runs (a missing or conflicting `--input`, unreadable or malformed JSON) has no JSON result and is written to stderr as `Error [CODE]: detail`. Failed routes do not write a success JSON object.

## Failure output

Every failing command ends with exit status `1`. When the failure carries a
Kibi error code, the command writes exactly one line to stderr in the form

```text
Error [<CODE>]: <message>
```

so a caller can tell two failures of the same exit status apart without
reading their prose, and can branch on the code. `kibi engine stop` against an
engine that never answers, for example, ends with
`Error [ENGINE_STOP_TIMEOUT]: …` naming the pid to end. A failure that carries
no Kibi code, such as a Node error from the filesystem, keeps printing its bare
message, and a command that reports its own failure keeps the wording it
prints.

## `kibi init`

Initializes Kibi repository infrastructure in the current directory. It does
not infer or write product knowledge.

Outside a Git repository `kibi init` sets up a workspace without version
control: it writes `.kb/` and the agent instructions (which say to finish
each change with `kibi check`, since there is no commit gate), installs no
Git hooks and prints the `no_git_repository` advisory. After `git init`, run
`kibi init` again to install the hooks; the knowledge recorded so far carries
over. See [Working without Git](error-reference.md#working-without-git-no_git_repository-git_required).

**Behavior:**
- Creates `.kb/` directory structure with canonical knowledge lanes (`requirements/`, `scenarios/`, `tests/`, `facts/`, `adr/`, `flags/`, `events/`)
- Installs git hooks (pre-commit, post-checkout, post-merge, post-rewrite) by default, into the directory Git reads hooks from (`git rev-parse --git-path hooks`), so linked worktrees and `core.hooksPath` are honored. Re-running `kibi init` refreshes only the kibi-managed section of each hook. A hook without a kibi-managed section (hand-written, husky, lefthook, ...) is never edited: init reports it as skipped and points at `--print-hook` so you can delegate from it yourself. When the repository uses a hook manager (lefthook, husky or the pre-commit framework), init installs no hooks at all and prints the manager configuration for every hook it does not visibly run Kibi's commands for yet; see [existing Git hooks and hook managers](install.md#existing-git-hooks-and-hook-managers). Hooks resolve the `kibi` binary at run time (PATH first, then `node_modules/.bin` walking up from the repository root), so they work with both global and project-local installs even though git does not put `node_modules/.bin` on the hook's `PATH`.
- Ignores derived `.kb/` runtime state in `.gitignore` (`.kb/branches/`, `.kb/recovery/`, `.kb/proof/runs/`, `.kb/briefs/`, `.kb/migrations/`, `.kb/symbol-coordinates.yaml`, `.kb/usage.log`). Authored knowledge under `.kb/` stays tracked. `kibi migrate` also removes the pre-canonical blanket `.kb/` ignore stanza so migrated knowledge files are not left Git-ignored.
- Creates Kibi-owned `.kb/manifest.json` (lifecycle metadata only; not a user configuration file)
- Creates `.kb/symbols.yaml` (authored, committed) and the local `.kb/symbol-coordinates.yaml` cache when they do not already exist
- Leaves `.kb/manifest.json` and `.kb/symbols.yaml` alone when a legacy `.kb/config.json` is present and points to `kibi migrate --yes`, which moves the existing knowledge and runs every schema step from the legacy version
- Sets up what a fresh clone of the repository needs, following the [setup choices](#setup-choices) recorded in the project: a Kibi section in `AGENTS.md`, an `@AGENTS.md` import in `CLAUDE.md` and an `@./AGENTS.md` import in `GEMINI.md`, and a step in the root `package.json` `prepare` script (`postinstall` under Yarn 2 or newer) that installs Kibi's git hooks on every dependency install

**Flags:**
- `--no-hooks` - Skip git hook installation (hooks are installed by default)
- `--github` - Scaffold the documented GitHub Pages badge + full report integration (workflow, README badge, `kibi-report/` gitignore entry)
- `--badge-only` - With `--github` only: publish the badge without the HTML report. Rejected if used alone.
- `--print-hook <hook>` - Print a copy-paste snippet that wires Kibi into an existing hook, then exit without writing anything. `<hook>` is one of `pre-commit`, `post-checkout`, `post-merge`, `post-rewrite`, or `all`. The shell snippet resolves the `kibi` binary the same way the managed hooks do (PATH, then `node_modules/.bin`), so it works with project-local installs, and runs the same commands as the managed template with failures propagated. For `pre-commit` that is `kibi check-generated --staged --changed-only` followed by `kibi check --staged`.

- `--format <format>` - With `--print-hook` only: `shell` (default), `lefthook` (entries to merge into `lefthook.yml`), `husky` (one shell snippet per `.husky/<hook>` file) or `pre-commit` (local hooks for `.pre-commit-config.yaml`). Every format runs the same commands under the same conditions as the managed hooks.
- `--auto-sync` / `--no-auto-sync`, `--prepare-hooks` / `--no-prepare-hooks`, `--agent-instructions` / `--no-agent-instructions`, `--ci-gate` / `--no-ci-gate` - Set and record a [setup choice](#setup-choices). A flag left out keeps the recorded choice.
- `--level <level>` - Set and record the [Kibi level](#kibi-level): `test` or `remember`. An unknown level is refused before anything is written. Without it, a project that already records a level keeps it; otherwise init asks at a terminal (test recommended) and records `test` without one (CI, an agent's shell, a pipe). Changing an already-recorded level to a different value non-interactively requires `--change-level`.
- `--change-level` - Explicitly confirm changing an already-recorded Kibi level when passing `--level <level>` non-interactively.

```bash
kibi init --print-hook pre-commit >> .husky/pre-commit
kibi init --print-hook all --format lefthook
```

### Setup choices

Git never clones `.git/hooks` or the compiled branch store, and agent plugins are installed per user, so a fresh clone gets Kibi's knowledge but nothing that tells an agent to use it. Four choices decide how much of that Kibi sets up on its own. The first `kibi init` records them in `package.json` under `kibi.setup` (or in `.kb/setup.json` when the repository has no root `package.json`; Kibi never creates one), and every clone, agent host and CI job reads the same answer. The bootstrap skill asks about them once.

| Choice | Default | What it does |
| --- | --- | --- |
| `autoSync` | on | A query, check or write that finds this branch's store never compiled or out of date with tracked `.kb/` sources or the compiler contract compiles it first (a compile that writes nothing Git tracks), instead of answering from an empty or stale store. `KIBI_AUTO_SYNC=0` turns it off for one environment. |
| `prepareHooks` | on | Adds a step to the root `package.json` `prepare` script that runs `kibi hooks install --quiet`, so installing the project's dependencies installs the hooks. The step does nothing when `@getkibi/cli` is not installed (a production `npm ci --omit=dev`), in CI, or outside a Git work tree, and never fails the install. It is not added when a hook manager owns the hooks or there is no root `package.json`. Yarn 2 and newer never run `prepare` on install, so there the step goes in the `postinstall` script. |
| `agentInstructions` | on | Keeps a marked Kibi section in `AGENTS.md` (read by Codex, Cursor, OpenCode, ZCode and most other agents) an `@AGENTS.md` import in `CLAUDE.md` for Claude Code, and an `@./AGENTS.md` import in `GEMINI.md` for Gemini CLI. Text outside the markers is never touched, and neither is a file that is a symlink leaving the repository. |
| `ciGate` | off | Adds `.github/workflows/kibi-check.yml` ([example](examples/github/kibi-check.yml)), which runs `kibi check` on every pull request. It can fail pull requests of a repository whose KB already has violations, so it is offered rather than defaulted. |

`kibi doctor` reports a recorded choice that is not in place under "Fresh-clone setup"; `kibi init` applies it.

### Kibi level

The Kibi level says how hard Kibi holds the coding agent to the requirements it records. It is a person's choice, recorded in `package.json` as `kibi.level` (or as `level` in `.kb/setup.json` when the repository has no root `package.json`). Only `kibi init` writes it; no MCP tool or JSON route does.

| Level | What Kibi asks for |
| --- | --- |
| `test` (default) | Everything `remember` does, plus the scenarios and linked tests that show each requirement holds: `kibi check` and the commit gate run the verification rules (`evidence-floor`, `symbol-coverage`, `must-priority-coverage`, `must-positive-scenario`, `proof-contract-claims`, `domain-member-uncovered`, `proof-contract-symbols`). |
| `remember` | Requirements, code links, capture, hooks, the firm-edit guard, the commit gate and the contradiction checks. No scenario, test or proof is asked for. |

A project that sets no level is at `test`, which is what Kibi ran before levels existed. A value that is neither is read as `test`, and `kibi check` reports it as a `CONFIG_WARNING` diagnostic. At `remember`:

- A current requirement whose `required_evidence` is `tested` or `proved` is reported by the advisory `required-evidence-above-level` rule (non-blocking) instead of enforced, and `kb_upsert`/`kb_record` refuse a write that raises `required_evidence` to `tested` or `proved`: a person chooses `test` first.
- A requirement write's `nextActions` ask for the pair reviews and the `kb_model` step of its unmodeled claims (as at every level) and for no scenario, test or proof.
- The MCP server does not list `kb_ingest_proof`, and `kb_skills` (and `kibi skills list`) does not offer `kibi-provable-code`, which still loads by id. The server lists only the knowledge tools, and names `kb_find_gaps`, `kb_coverage` and the planning tools as CLI commands instead (see the [MCP reference](mcp-reference.md)).

The bootstrap skill has the agent ask the person for the level before it runs `kibi init --level <level>`.

**GitHub integration:**
- `--github` by itself always means **badge + full report**. It copies the canonical workflow from the `@getkibi/cli` package (the same file as [docs/examples/github/kibi-report.yml](examples/github/kibi-report.yml)). That workflow generates the report on pull requests (artifact only) and deploys GitHub Pages only from the repository default branch or `workflow_dispatch`.
- Re-running is safe: matching files are left as already configured; customized workflows are not overwritten; an existing Kibi badge is not duplicated.
- If no README exists, the workflow is still written and the badge Markdown is printed.
- If a github.com owner/repository cannot be determined from git remotes, the workflow is still written and placeholder badge Markdown is printed instead of inventing a URL.
- After scaffolding, enable **Settings → Pages → Source → GitHub Actions**. See [GitHub badge + report](github-integration.md).

**Notes:**
- Hooks are installed by default. Only use `--no-hooks` if you specifically don't want automated syncing.
- The pre-commit hook blocks commits that stage `.kb/symbol-coordinates.yaml` (it is derived locally and never committed) or a `.kb/symbols.yaml` that is not in the layout sync writes.
- The pre-commit hook also blocks behavior-changing source edits that lack staged Kibi impact evidence (KB entity docs, authored `.kb/symbols.yaml` entries, or a symbol manifest that already covers every declaration the commit adds or changes in the edited file). Test-only and docs-only edits are exempt.
- The pre-commit hook also blocks a commit whose staged knowledge introduces a `domain-contradictions`, `scenario-feasibility`, `exception-claim-keys` or `kb-consistency` violation, the same finding full `kibi check` reports on that tree. A violation already present at the last commit does not block an unrelated commit.
- The pre-commit hook also runs the requirement-scoped blocking rules on the entity documents the commit stages, from the KB schema that blocks each: `claim-subject-missing`, `claim-subject-undefined` and `subject-definition-missing` (schema 16), `must-positive-scenario` (schema 17, except requirements the upgrade recorded) `related-requirement-unmodeled` (schema 18, run only when a staged requirement has an unmodeled claim) and `quantity-duplicate` (schema 19; a pair counts when the commit stages one of its facts or the requirements grounding them, and a `distinct_from` entry naming no value fact counts on its fact). A finding on an entity the commit does not stage, or one the same entity already had at the last commit, does not block.
- An implemented, unapproved agent-written must requirement past its grace period (`agent-requirement-unapproved-implemented`) is reported at commit as a non-blocking finding; full `kibi check`, which CI runs, still blocks on it, and `kibi signoff` lists it. When the branch's change adds such a requirement or moves its `status`, `priority`, `firmness`, `required_evidence` or `origin`, it is also an open assumption (`unapproved_requirement`, computed rather than recorded): no pull request is opened and nothing is pushed to the default branch until it records `origin.approved_by`.
- At [Kibi level](#kibi-level) `remember` the pre-commit hook runs no verification rule: no `evidence-floor`, `must-positive-scenario` or `symbol-coverage` on the staged change. At `test`, a requirement the commit adds while it is below its floor is reported as a non-blocking evidence floor finding, not refused, so it can land before the scenario and test that lift it.
- The pre-commit hook also blocks a commit that adds a current requirement, or changes the fields that set its evidence floor (`status`, `priority`, `firmness`, `required_evidence`, `origin`), while that requirement is below its floor (`evidence-floor`). The requirement's front matter and links are judged as staged: its evidence (tests, symbols, proof receipts) is read from the synced branch store, as `kibi check` reads it, through a private copy with the staged requirement document projected over the synced one, so an edit not synced yet (adding or removing `origin.approved_by`, say) is judged as it will be committed. A requirement the store does not hold yet is not judged; run `kibi sync` first.
- The pre-commit hook also blocks a commit that adds or edits an entity document without the body context full `kibi check` requires (`entity-context-missing`). An entity that already lacked context at the last commit, or that the schema 8 migration acknowledged in `.kb/manifest.json`, does not block.
- The pre-commit hook warns, without blocking, when a commit edits the test of a current firm requirement and the code that test's receipts cover and the edit drops or loosens a check (fewer assertions or cases, more skip/only/todo markers, trivially true assertions, a widened bound) on a requirement the commit leaves alone. It replays the test as it is at `HEAD` against the staged tree to confirm, and prints `Warning (does not block the commit): TEST-... ` naming the test, the requirement and the lost check only when that old test fails. An old test that still passes draws no warning; a replay that cannot run (a timeout, a broken environment, no `command` integration) prints a short note that the weakening could not be confirmed. The exit code never changes and nothing is written (no receipt, status or `.kb/` file). `KIBI_STAGED_WEAKENING_WARNING=0` turns the warning off; `KIBI_STAGED_WEAKENING_TIMEOUT=<seconds>` (default 120) bounds the whole replay. The selection and the checks comparison need no test run and reuse the knowledge the gate already read; a commit that edits no such test pays only that, and the replay starts only for a test whose checks the comparison found lost. See [`kibi proof replay-base`](#kibi-proof-replay-base---base-ref) for the same report over a revision range.
- Idempotent: safe to run multiple times
- After initialization, ask the coding agent to bootstrap the repository. The
  bootstrap planner owns discovery, approval, source-first application, and
  repair; `doctor` and `sync` are diagnostics/internal lifecycle operations.
- After running, see the quick start guide in README.md for next steps

## `kibi hooks install`

Installs Kibi's git hooks in this checkout, with the same guards as `kibi init`: only into a hooks directory inside the repository, never over a hook Kibi did not write, and not at all when a hook manager owns the hooks. It needs a repository where `kibi init` already ran.

It also wires the manifest merge driver a fresh clone lacks: when `.gitattributes` routes `.kb/symbols.yaml` to `merge=kibi` and `merge.kibi.driver` is set at no level, it sets it in this repository's Git config (never the global one) to the project-local `kibi merge-driver %O %A %B` command (the package manager of the project's lockfile decides how `kibi` is run), and says so. A value already set, here or globally, is never overwritten. A hook manager owning the hooks does not stop this.

**Flags:**
- `--quiet` - What the `prepare` script runs: print only when hooks were installed or the merge driver was set, and always exit 0. It does nothing in CI (`CI` set), outside a Git work tree or before `kibi init`, and installs no hooks where a hook manager owns them.

## `kibi sync`

Extracts entities and relationships from project documents and updates the knowledge base.

**Behavior:**
- Extracts entities from Markdown files with frontmatter
- Imports symbols from YAML manifests
- Keeps the gitignored `.kb/symbol-coordinates.yaml` current: symbols whose identity or source file bytes changed since the last sync are extracted again and every other record is reused, so a no-op sync does no extraction. A fresh clone builds the file on its first sync. When extraction fails, sync warns and keeps the previous coordinates.
- Rewrites a `.kb/symbols.yaml` whose `symbols` sequence is still in YAML flow layout (`symbols: [ { id: … }, … ]`, what @getkibi/cli before 2.18.0 produced by appending to the `symbols: []` that `kibi init` writes) in block layout once, keeping comments and order, so hook scanners and reviewers can read it; the summary line `Rewrote .kb/symbols.yaml in block layout` reports it
- Updates KB for the current git branch
- Runs validation rules on the updated KB
- Prints a summary that opens with `KB Totals` (the entities the branch KB holds after the sync, by type) and `KB Relationships`, counted from the store, followed by `Imported This Sync (changed sources only)`: an incremental sync recompiles only changed sources, so that second block is a delta, not the size of the KB. Both blocks count distinct relationships: an edge stated in an entity's front matter and again in a symbol manifest or shard counts once. When the store cannot be counted, the summary shows the imported counts under `Entity Counts` as before

**Flags:**
- `--validate-only` - Perform validation without making mutations
- `--rebuild` - Rebuild branch snapshot from scratch (discards current KB)
- `--refresh-symbol-coordinates` - Re-extract every symbol's location into `.kb/symbol-coordinates.yaml` and rewrite `.kb/symbols.yaml` in its canonical layout. Plain sync already keeps coordinates current; use this to rebuild them from scratch or to normalize the manifest. Explicit refreshes are fatal on artifact errors, force coordinate-bearing symbols to persist even when normalized hashes match cached state, and only then advance the sync cache (version 2, workspace-root-relative keys; the artifact is a compiler dependency of `symbols.yaml`). A symbol that gets no coordinates is listed as `failed <id>: <reason>`, and `kibi check` keeps reporting it under `symbol-coordinates-missing`. The refresh is refused (exit 1, stored coordinates kept) when a plugin activated for `kibi.symbol-extractor.v2` is not installed or is not the release-qualified build, the problems `kibi doctor` names. A TypeScript or JavaScript symbol whose title names a private class member (`Class.member` or a bare member name for a `private` or `#private` member) is never bound, because the symbol extractor that `kibi check --staged` uses skips private members; its reason says so and asks you to re-point the symbol to the public member or class that owns the behavior, or remove it. Full `kibi check` reports the same symbol under `symbol-granularity` when it has traceability links.
  Extraction misses are reported as failed, including Python and other files handled by the text heuristic. If a qualified symbol title cannot be located, query and validate/upsert a corrected title/sourceFile or an intentional `granularity_reason: extractor-miss` before refreshing. Coverage only offers automatic coordinate repair when current extraction or an explicit coarse anchor can produce coordinates.

**Notes (sync + MCP):**

- Rebuild with `--rebuild` replaces the on-disk branch KB snapshot while MCP can continue running.
- A running MCP session detects same-branch snapshot replacement before serving affected operations.
- If auto-refresh cannot complete during a transient publish conflict, MCP returns a recovery error; retry the tool call after the publish settles.

**Notes:**
- Supports these entity types: req, scenario, test, adr, flag, event, symbol, fact
- **Modeling:** Use `flag` for runtime/config gates; record bugs and workarounds as `fact` entities, usually with `fact_kind: observation` or `meta`. **Strict facts** (subject, property_value) drive contradiction checks, while observation/meta facts are non-blocking notes.
- Symbol manifests must be in YAML format
- Changes are committed to the branch KB's audit log
- A requirement whose stored semantic inventory no longer matches the current semantic advisor fails proposition-complete ingestion. Sync quarantines that requirement (see Quarantine below) and points at `kibi migrate`, which derives or re-derives the inventories it can and lists the ones that need a manual fix.

**Quarantine:**

One source that cannot compile never stops the rest. `kibi sync` quarantines a source that fails extraction (`SOURCE_EXTRACTION_FAILED`), a requirement that fails proposition-complete ingestion (`INVENTORY_INGESTION_FAILED`), and a pending source (an untracked file `kb_upsert` wrote) that was edited outside Kibi (`PENDING_SOURCE_HASH_DRIFT`) or is missing (`PENDING_SOURCE_MISSING`), and a test whose committed proof receipt history was rewritten (`PROOF_RECEIPT_HISTORY_REWRITTEN`). A quarantined source is left out of the compiled store: a source that compiled before keeps the entities it last compiled, and a fresh clone gets nothing from it. Every other source compiles and publishes, and no other source is refused because of it.

- Sync prints each quarantined source on stderr with its error code, its message and the command or edit that fixes it, and carries `quarantined` (and `quarantineCount`) in its result. It exits 0: a post-checkout or post-merge hook runs `kibi sync` last, and a non-zero exit would make a checkout look failed. There is no flag that changes this.
- `kibi check`, `kb_check`, the staged gate and CI report each quarantined source as a blocking `source-quarantined` violation that names the source, its error code and the fix. The pre-commit gate blocks every commit while any source is quarantined, whether or not the commit touches it. `kb_status` reports `syncState: "stale"` with a blocking stale reason (`source_extraction_failed`, or `source_quarantined` with the `errorCode`), and `kibi doctor` lists the sources under "Source quarantine". Quarantine never hides a problem: it only stops one source from blocking the rest.
- A relationship with an endpoint in a quarantined source is not asserted and is not reported again as dangling: the quarantine finding counts the relationships it blocks.
- Quarantine lifts on the next sync that finds the source compilable, whether the fix was an edit, a `git add` or a `kb_upsert`; the relationships that pointed at its entities are asserted again on that sync.
- Still all-or-nothing: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store or a store newer than the CLI, engine, lock, save and publish failures, a damaged coordinate artifact, and a receipt path that escapes the workspace stop the whole sync.
- The anonymous sync usage event carries `quarantine_count` (capped at 100) and `quarantine_category` (one fixed code, or `mixed`), never a path or message.

Normal sync is a delta compile into the running Node engine: unchanged source
files are skipped, changed/deleted source entities are retracted and reasserted
in the journal, and relationship shards are refreshed only when their content
hash changes. `--rebuild` is the explicit generation-replacement path.

## `kibi engine status|stop|janitor`

The engine is automatically started for CLI and MCP operations. `engine status`
prints the workspace/branch daemon PID and journal status; `engine stop` asks it
to flush and exit. A daemon is shared by all clients for the same canonical
workspace path and branch and exits after ten minutes without clients.
Clients find the daemon through a socket in `KIBI_RUNTIME_DIR`, else
`XDG_RUNTIME_DIR`, else `/tmp/kibi-runtime` on Linux (the per-user `TMPDIR` on
macOS). Processes that set these differently cannot see each other's daemon.
The directory must be owned by you and private to you (`chmod 700`); when
`KIBI_RUNTIME_DIR` names one that is not, Kibi prints a warning and uses a
private directory under `/tmp` instead.
When `engine stop` finds no daemon it says so, and names the pid still holding
the branch store if there is one.

`engine janitor` classifies stale engine daemons and branch-store locks left by
crashed engines or removed worktrees. It only reports by default; `--apply`
performs the cleanup, `--all` also sweeps daemon sockets from other workspaces,
and `--format json|table` selects the output. It also reports stale-lock
takeover records (`.kibi-lock-takeover.json`, kind `takeover-record`) older than
the 24 hours `kb_status` shows them for, and `--apply` deletes them. It also
reports the source-authoring lock (`.kb/recovery/source-authoring.lock`, kind
`source-mutation-lock`) and leftover `.reclaimed-*` copies of it. `--apply`
removes a lock whose holder is dead, or whose owner record is missing or
unreadable once the lock is a minute old (younger, it may belong to a writer
still publishing its owner record). A live holder, a `recovery-required.json`
marker or an unfinished recovery journal keeps the lock.
A writer reclaiming a dead holder's lock holds a
`source-authoring.lock.reclaim` claim directory. While the claim is younger
than 30 seconds the janitor reports it and sweeps nothing else of the lock; an
older one was abandoned, and `--apply` removes it.

## `kibi storage status|compact|export`

- `storage status` reports journaled mode, generation, commit sequence, and journal bytes.
- `storage compact` explicitly compacts the RDF journal; idle engines also compact journals over 16 MiB.
- `storage export --output <directory>` writes derived legacy `kb.rdf` and `audit.log` files outside the active branch store. These exports are not authoritative and are never read by the engine.

Node.js 22 or newer is required for both the CLI/MCP clients and the engine.
Bun remains a repository build/test tool, but is not a supported runtime for
the published Kibi packages.

## `kibi prove`

Runs the configured proof producers and ingests valid
`kibi.proof-run.v1` evidence. For each integration, the producer executes
once (`shell: false`), the workspace snapshot is revalidated before and after,
and the artifact is evaluated independently against every selected test's
`kibi.proof-contract.v1` obligations. Derived `kibi.proof-receipt.v1`
receipts append idempotently, and each append compacts that test's history to
the receipts that can still decide proof (`kibi.proof-receipt-compaction.v1`):
kept receipts are never edited or reordered, so coverage decisions do not
change.

```bash
kibi prove --all
kibi prove --test TEST-checkout
kibi prove --requirement REQ-checkout
kibi prove --integration web-e2e
kibi prove --integration web-e2e,api-tests
kibi prove --all --integration-except heavy-suite
kibi prove --stale
kibi prove --requirement REQ-checkout --stale
kibi prove --all --expiring-within 48
kibi prove --all --resume
kibi prove --all --shard 2/3
kibi prove --all --list
```

Selectors: `--test`, `--requirement`, `--integration`, `--all` (default).
`--stale` narrows the selection to tests without a current passing receipt
(missing, stale, failed or contract-mismatched, judged as coverage judges
them); when every selected test is current it runs nothing and says so.
`--expiring-within <hours>` (a whole number from 1 to 1000000) is `--stale`
judged as if the clock were that many hours later: it also selects the tests
whose passing receipt will have aged out of the seven-day limit by then, so
receipts can be refreshed before they expire. It works with every selector,
`--shard` and `--list`.
`--resume` skips integrations an interrupted run with the same selector
already ingested at the current workspace snapshot (recorded in
`.kb/proof/runs/prove-progress.json`); progress lines on stderr name each
integration as it starts and is ingested. `--shard K/N` keeps the K-th of N
disjoint parts of the selection (tests ordered by id and dealt out in turn,
before `--stale` applies), so N parallel runs with `--shard 1/N` to `N/N`
prove every selected test exactly once. `--list` prints the selected test ids
as `{"tests": [...], "shard": "K/N"}` and runs nothing. With `--test`, `--requirement` or
`--stale`, a `playwright` integration whose command is a direct
`playwright test` invocation runs only the selected tests'
`proof_bindings[].source_file` spec files; every producer also receives them
as `KIBI_PROOF_SOURCE_FILES` (a JSON array). An integration that runs whole
under these selectors is listed in the JSON summary's `notNarrowed` with the
reason.
`--integration` accepts one or more comma-separated integration ids.
`--integration-except` is a modifier (it requires a selector such as `--all`)
that skips tests bound to the listed integrations. A selector that matches no
proof-bearing test is an error, so a typo cannot silently prove nothing.

The last stdout line is a JSON summary: `passed` (passing receipts),
`certified` (passing receipts whose certificate re-checked, the only ones that
can support `proved`), `failed`, `unchanged`, and per-integration `runs` whose
`results` carry each test's `kind`, `evidenceLevel` (`proved` or `tested`),
`certificateRejection` and `claimBindings`. A certificate kind whose
certificate does not re-check still passes, and stderr names it
(`prove: TEST-x exhaustive: certificate rejected, <reason>`). Before this
summary used `proved` for the passing count; that key is now `passed`.
The exit code is non-zero when any proof fails or a producer errors.

Producer child processes run with `KIBI_PROOF_RUN=1` (plus
`KIBI_PROOF_OUTPUT`, `KIBI_PROOF_SNAPSHOT`, and other `KIBI_PROOF_*`
variables). Runner configurations that need proof-run-aware behavior —
disabling retries, for example — should branch on `KIBI_PROOF_RUN` instead of
inferring a proof run from output-path variables.

A `command` producer also receives `KIBI_PROOF_TEST_REPORT`. When it writes a
`kibi.proof-test-report.v1` there, each test is evaluated against its own
steps, so one failing step fails only the tests that own it. Each entry of
the summary's `runs` then carries `attribution: "per_test"` and `failedSteps`
(`testId`, `stepIndex`, `command`, `outcome`, `exitCode`). Without a usable
report the run is evaluated as one unit (`attribution: "aggregate"`, with an
`attributionReason`). See
[per-test attribution](proving-requirements.md#per-test-attribution-for-command-integrations).
Ctrl-C (or SIGTERM/SIGHUP) stops the producer's whole process group.

### `kibi proof run-steps [steps-source]`

A ready-made `command` integration producer. Reads `{test_id, steps}` entries
from the steps source: by default the `proof/steps` directory, with one
`<test_id>.json` file per test, or `proof/steps.json` (one JSON array) when
that directory does not exist. A path argument may name either form. A file in
the directory whose `test_id` differs from its file name is refused. It runs the steps of the tests
`kibi prove` selected (`KIBI_PROOF_TEST_IDS`, or `--test <id...>` when run by
hand), each distinct argv once, and writes a `kibi.proof-test-report.v1` to
`KIBI_PROOF_TEST_REPORT`. Exit code 0 when every step passed. Steps time out
after `KIBI_PROOF_STEP_TIMEOUT_MS` (default 15 minutes).

```bash
kibi proof run-steps                 # as an integration command
kibi proof run-steps --test TEST-checkout
```

## `kibi proof inspect`

Detects languages, build systems, test frameworks (including `node --test`
and `bun test` in the scripts of `package.json` and its workspaces), CI
workflows, configured integrations, and the recommended integration level. Deterministic output for
agents. While `.kb/proof/integrations.json` does not exist and a test runner
is detected, the JSON also carries `proposedIntegration` (a `command`
integration running the `package.json` `test` script, or the detected
runner), `contractDefaults` for a test's `proof_contract`, and
`integrationPlan`: a hash-bound `kibi.migration-plan.v2` that writes the file
when applied with `kb_apply_plan` or `kibi apply-plan --input -` (pass
`plan`, `approvedPlanHash` and `approvedActionIds`). `integrationPlanReason`
says why there is no plan, or what applying it does. `--update <id>` plans
adding or replacing one named integration in an existing file. `--command`
proposes that command instead of the detected one (space-separated words, or
a JSON array of argv strings; no shell quoting). Once the file exists,
`currentIntegrations` lists each configured integration as `{ id, producer,
command }` (the text output prints the command); `currentIntegration` keeps
the comma-joined ids for older consumers. The integration only says how
evidence is produced: whether a receipt counts toward `proofTested` depends
on the test's `verification_scope` (see
[proving requirements](proving-requirements.md)).

A `command` integration is judged as one run: any failing test in it fails
every proof obligation that names the integration. When the proposal runs the
package's whole `test` script, `integrationPlanReason` says so and points at
`--command` (with `--update <id>` once the file exists) to run only the
proof-bearing tests, or at a `kibi.proof-test-report.v1` written to
`KIBI_PROOF_TEST_REPORT` for per-test results.

```bash
kibi proof inspect --json
kibi proof inspect --update e2e --json
kibi proof inspect --update unit --command "npx vitest run tests/e2e" --json
```

### `kibi proof explain`

Projects one requirement (`REQ-*`) or symbol (`SYM-*`) from the same
`kibi.requirement-proof.v5` Proof that coverage uses. Human output labels
`required_proofs`, `executable_for`, and `covered_by` as separate blocks so
agents cannot treat them as one chain. `--json` emits the structured
projection (primary plus optional secondary `covered_by` reasons). This
command does not re-evaluate qualification.

```bash
kibi proof explain REQ-EXAMPLE
kibi proof explain SYM-EXAMPLE
kibi proof explain --requirement REQ-EXAMPLE --json
kibi proof explain --symbol SYM-EXAMPLE --json
```

See [proving requirements](proving-requirements.md) for the full workflow:
proof contracts, integration configuration, the artifact reference, adapter
authoring, and troubleshooting. Playwright is an optional first-party
producer (`@getkibi/cli/playwright-reporter`); Kibi itself is runner-neutral.
See [the proof ladder](proof-ladder.md) for what each proof stage and status
means.

### `kibi proof replay-base --base <ref>`

Report only: **old tests on new code** for firm requirements. When one change
edits a test that verifies a current firm requirement *and* the code that
test's receipts cover, `kibi prove` re-runs the edited test, so a weakened test
passes and nothing compares it with the version before the change. This command
finds each such test in `<base>..<head>` (the test's own source, taken from its
`required_proofs`, `proof_bindings` and `executable_for` symbols, changed, and a
symbol linked `covered_by` it changed too), then runs the test **as it was at
`<base>`** against the code at `<head>`, through the same `command`
integration and per-test report `kibi prove` uses, in a temporary Git worktree
of head. The workspace is never written to and no receipt is recorded.

Each test gets an `outcome` (what the old test did) and a `verdict` (what that
means for a reader, given the change and the test's checks):

| Verdict | Meaning |
|---|---|
| `passes` | The old test passes on the new code: the edit weakened nothing it checked. |
| `expected_change` | The old test fails, but the range adds, rewords, supersedes or closes a requirement the test verifies (every requirement the test verifies is restated, or one it verified at `<base>` is retired). A test edited with its rule is expected to differ. |
| `possible_weakening` | The old test fails, the range left the requirements alone, **and** the head test has strictly fewer or looser checks than the base test. This is the class a gate could block on. The honest exits are restoring the behaviour or the checks, or superseding the requirement. |
| `behaviour_changed` | The old test fails, the requirements were left alone, and the head test keeps its checks (it was rewritten, for example to expect a new string). Worth a look; not the gate class. |
| `not_runnable` | The run says nothing about the test, with a `reasonCode`: `build_or_load_error` (a renamed module or API), `environment_error` (a test's own timeout, a missing file or artefact, a stale build, a failed package build, an exhausted budget), `timed_out`, `restore_failed`, or `replay_env_broken` (the head version of the test also fails in the same replay tree). |
| `skipped` | Not replayed, with a `reasonCode`: `test_added` (the range adds the test's source, so there is no earlier version), `no_proof_contract`, `integration_not_configured`, or `producer_unsupported` (only `command` integrations are replayed). |

`outcome` keeps the raw four classes (`passes`, `fails`, `not_runnable`,
`skipped`); an `expected_change`, `possible_weakening` or `behaviour_changed`
verdict all have the outcome `fails`.

A failing replay is **retried once** before it is classified (`attempts: 2`; a
timeout or a build error is not retried, it would only repeat). If it still
fails, the **head** version of the test is run on the head code in the same
replay tree as a control (`control`): if that fails too, the replay tree is
broken and the result is `not_runnable` with `replay_env_broken`, never a fail.
When a test's proof step file (`proof/steps/<TEST-id>.json`) changed in the
range it is restored from `<base>` together with the test source, so the base
command runs.

**Lost or loosened checks.** For a failing test the command compares the test
source at `<base>` and at `<head>` (`checks` in the JSON, one line of
`evidence` per sign). It reads source text, not behaviour, and counts as
weakening: fewer assertions or test cases, a named case with fewer assertions,
more skip/only/todo markers, more trivially true assertions (`toBeDefined`,
`toBeTruthy`, `is not None`, ...), a widened upper bound or a lowered lower
bound (`toBeLessThan(4500)` to `5500`). A rewrite that keeps the counts and the
strength is not. Language coverage is a small table in
`replay-base-checks.ts`: **JavaScript and TypeScript** (bun, vitest, jest,
node:test; `.js .mjs .cjs .jsx .ts .tsx`), **Python** (pytest, unittest), and a
**generic fallback** for any other file that counts assert-like calls
(`assert*`, `expect*`, `check*`, Go `t.Error`, shell `grep -q`/`test`/`[ ]`) and
skip markers; the generic fallback has no case, bound or trivially-true
evidence. A check moved into a helper or a loop reads as lost, so the verdict
is evidence for a reviewer, not proof. Named cases at base with no case of that
name at head are listed as `removedCases` (information only: a renamed case
reads the same way).

The exit code is 0 whatever the results. `--json` emits
`kibi.proof-replay-base.v2`: the outcome and verdict counts and one entry per
test with its requirements (`restatedRequirementIds`, `retiredRequirementIds`),
test files, changed code, outcome, verdict, reason, `attempts`, `control`,
`checks`, and (for a test that did not pass) the end of the run's output.

```bash
kibi proof replay-base --base origin/develop             # head defaults to HEAD
kibi proof replay-base --base origin/develop --head my-branch --json
kibi proof replay-base --base origin/develop --dry-run   # list, do not run
kibi proof replay-base --staged                          # the staged change against HEAD
kibi proof replay-base --base origin/develop --test TEST-checkout-rounding --timeout 10
```

`--staged` judges the change about to be committed: base is `HEAD`, head is the
index content (written as an unreferenced commit object, so no ref, index or
working tree changes) and the old tests run in a temporary worktree with the
staged tree checked out. It cannot be combined with `--base` or `--head`. The
JSON `timings` (`planMs`, `replayMs`) separate selecting the tests from
replaying them: selection reads Git objects only and is cheap, so `--dry-run`
(or `--staged --dry-run`) is the part that fits a commit gate. The pre-commit
hook runs that part on every commit and replays only a test whose checks the
comparison found lost; see the pre-commit notes under `kibi init`.

Run it with head checked out and built: dependencies and build output are
taken from the workspace's ignored directories (`node_modules`, `dist`, ...),
with links to the workspace's own packages pointed at the replay tree. `--test`
(repeatable) replays only the named tests and `--timeout <minutes>` (default
30) bounds each run.

### `kibi proof compact`

One-off migration for stores written before ingest compacted receipt
histories. Applies the ingest policy (`kibi.proof-receipt-compaction.v1`) to
every test against the live workspace snapshot and each test's current
binding: it keeps the newest receipt, the newest passing receipt, and the
newest receipt per scope and contract for the current binding and snapshot,
so every coverage decision is unchanged. Only the `proof_receipts` block of
each test document is rewritten. Histories that are not structurally valid
are reported as skipped and left untouched.

```bash
kibi proof compact --dry-run   # report what would be removed
kibi proof compact
kibi proof compact --test TEST-E2E-EDITOR-001 --json
```

### `kibi proof prune`

Shrinks each test's `proof_receipts` history to its newest entries, keeping
the newest `--keep <n>` (default 1) per test and reporting the before/after
counts. Unlike `kibi proof compact`, prune counts receipts rather than asking
which ones decide proof, so it can drop a receipt that coverage still
selects. Pruned histories remain ordered, structurally valid evidence, and
current-binding rules still apply to the newest receipt.

```bash
kibi proof prune              # keep the newest receipt per test
kibi proof prune --keep 3     # keep the newest three
kibi proof prune --test TEST-E2E-EDITOR-001
```

### `kibi proof migrate-legacy`

Removes legacy `verification_receipts` frontmatter blocks from test
documents that already carry a `proof_contract`. The old blocks contain
stale snapshot hashes and make live-receipt greps error-prone. The block is
spliced out of the authored document and the compiled property is dropped —
nothing else in the document is rewritten.

```bash
kibi proof migrate-legacy
kibi proof migrate-legacy --test TEST-LEGACY-001
```

## `kibi query [type]`

Queries entities from the knowledge base.

**Syntax:**
```bash
kibi query [type] [--id ID] [--tag TAG] [--source PATH] [--relationships ID] [--format json|table] [--limit N] [--offset N]
```

**Arguments:**
- `[type]` - Optional entity type to query (req, scenario, test, adr, flag, event, symbol, fact)
- `--id ID` - Query by exact entity ID
- `--tag TAG` - Filter by tag
- `--source PATH` - Filter by source file path substring
- `--relationships ID` - Return relationships for a specific entity ID
- `--format json|table` - Output format (default: json)
- `--limit N` - Maximum number of results to return (default: 100)
- `--offset N` - Number of results to skip (pagination)

**Examples:**
```bash
# List all requirements as table
kibi query req --format table

# Find specific test
kibi query test --id TEST-mcp-search-discovery

# Find all entities with "security" tag
kibi query req --tag security --format table

# Find entities linked to a source file path
kibi query symbol --source src/auth/login.ts --format table

# Show relationships for one entity
kibi query --relationships REQ-cli-gc

# Get paginated results
kibi query scenario --limit 10 --offset 0
kibi query scenario --limit 10 --offset 10
```

**Typed fact questions** use the JSON route (`kibi query --input -`) with the same fields as the `kb_query` MCP tool: `factKind` (`predicate_schema` lists the askable predicates), `predicate` with order-free `where` arguments, `polarity`, `scope`, `distinct`, or `subjectKey` with `propertyKey`. The answer carries the matching fact rows and a `factQuery` block with the schema, distinct counts, values that exist when nothing matched, warnings and the next call to run.

```bash
printf '%s\n' '{"predicate":"permission_rule","where":{"actor":"admin"}}' | kibi query --input -
printf '%s\n' '{"subjectKey":"user.role_assignment","propertyKey":"max_roles"}' | kibi query --input -
```

**Notes:**
- Returns "No entities found" if query produces no results
- Results are deterministically ordered
- Type, ID, and tag filters can be combined

## `kibi search <query>`

Asks the KB a question. Without `--type` (or `type`) it answers with five one-line decision cards for the requirements and ADRs that match best, ranked by the question's words, scope and supersession and, when the search-hints plugin is installed, by meaning too, with up to seven more decisions related by meaning in `queryAnalysis.hints`. When meaning was fused and the reranker's ONNX runtime and model are in the user's cache, the leading cards are reordered and `queryAnalysis.rerank` says so (`KIBI_SEARCH_RERANK=0` turns that off). A weak answer names no governing requirement and lists the words no card holds in `queryAnalysis.uncoveredTerms`. With a type (`fact`, `scenario`, `test`, `symbol`) it ranks those entities, ten rows by default. Both routes accept natural-language questions, host-agent facets and changed source locations, and add an answer layer; pass `"rankingMode": "legacy"` for lexical ranking.

**Syntax:**
```bash
kibi search <query> [--type TYPE] [--format json|table] [--limit N] [--offset N]
```

**Notes:**
- Searches markdown-backed knowledge and metadata
- Does not search raw code file bodies
- Use `kibi query` for exact follow-up lookups

Intent mode is the default for `kibi search --input -`:

```bash
printf '%s\n' '{
  "query": "what governs downloading a report?",
  "semanticFacets": {"actions": ["export"], "objects": ["CSV file"]},
  "sourceLocations": [{"path": "src/reports/export.ts", "line": 42}]
}' | kibi search --input -
```

Typed intent results include `queryAnalysis` (with `ambiguous` read from `topRivalMargin`, the margin to the best match the top match is not linked to), matched semantic facets, source-location evidence (the requirements a located symbol `implements` match too), bounded traceability graph paths (with `fields: "full"` only), `count` (the whole ranking), `returned` (this page), `truncated`, and `abstained: true` when no result reaches `minScore` (default `0.18`). Superseded and deprecated entities are demoted, and a closed requirement ranks below a current one that matches as well (`demoted: closed`). Source paths must be workspace-relative. The host agent supplies facets; Kibi does not call a model.

An abstained or weak first page that shows no hint also carries `nextActions` (a `kb_query` listing the requirement titles, `required: false`) and, when it abstained, `notes`; see the `kb_search` reference in [mcp-reference.md](mcp-reference.md).

On the first page, `data.answer` (`kibi.search-answer.v1`, on by default; `"answer": false` turns it off) lists the current `governing` requirements with `via` and their linked `facts`, `scenarios`, `tests` (including scenario-backed tests, each with `via`), and `adrs`, plus each requirement's `verdict` (`contradiction`, `infeasible`, `unknown` or `none`, with the contradiction and scenario-feasibility `witnesses` that name it), `exceptions` (requirements that exempt it, with `approvedBy`) and `unknowns`; `rationale` ADRs with their `source` and a decision `excerpt`; `notGoverning` superseded or deprecated requirements with `supersededBy`; `observations` (notes, not rules); `ungoverned` matched facts, scenarios, symbols and tests no requirement owns, with their `rank` (when the top match is one, the `note` says the governing list came from lower-ranked matches) and, for an unlinked fact that disagrees with a governing requirement's fact on the same key arguments, `overriddenBy` naming the fact that holds; `scope` (`branch`, `snapshotId`, `syncedAt`); `truncated`; and a `note`. The layer follows graph links and runs the existing checks for the governing requirements only: it is discovery, not proof, and a `none` verdict means no check named the requirement. A negative-path fact (a situation a rejecting scenario assumes, which must not happen) carries `negativePath`, ranks below the requirement it guards and is titled `Forbidden: …` in the table output, the answer layer and search hints. See the [MCP reference](mcp-reference.md#kb_search) for details.

## `kibi status`

Reports the current KB snapshot, branch, and freshness state.

**Syntax:**
```bash
kibi status [--format json|table]
```

JSON output also exposes `proofSnapshot`, availability, dirty state, file count, and `kibi.workspace-snapshot.v2` version. This deterministic snapshot is the identity coverage uses to accept or reject proof receipts; an unavailable snapshot fails proof closed. Receipt-only frontmatter changes are excluded from the hash so ingesting a receipt cannot invalidate its own proof.

Status also reports the exact `branchAttachment` (`gitBranch`, `kbBranch`,
`kind`, and `migrationRequired`), bounded `staleReasons`, and
`proofSnapshotChanges`. A legacy attachment is read-compatible only;
writes and sync are blocked until the sanctioned migration is applied. Dirty
editor/config paths are reported rather than silently ignored.

Sync stamps the compiler contract it used (a hash of the entity property
schema) into the branch store. When the store was compiled by a CLI build with
a different contract, for example an older build that dropped properties it
did not know, status reports `syncState: "stale"` with a `compiler_changed`
reason even though every source hash still matches. After upgrading to a CLI
whose entity schema changed, every branch store compiled by the older CLI
reports it once. The next `kibi sync` re-imports every source once and clears
it, and the status migration plan covers it with its automatic
`freshness-resync` action (`kibi sync`), so applying that action clears it
too; it gets no review action of its own.

While `.kb/manifest.json` records a KB schema older than this Kibi, the text
output of `kibi status` and `kibi report` starts with one line (text `kibi
check` starts with a note of its own that names `kibi migrate`):
`Migration needed: this KB is at schema N and this Kibi expects schema M. Run
'kibi migrate' to review the upgrade, then 'kibi migrate --yes' to apply it.`
JSON output carries the same information in `schemaStatus` and the migration
plan instead.

Status does not initialise a missing branch store or repair a damaged one. It
instead returns `branchStore` (`missing`, `incomplete`, or `unreadable`) with a
recovery-oriented stale reason. Use the explicit branch commands below after
reviewing that diagnosis.

Kibi compiles one store per branch and never copies another branch's, so a
branch created without the `post-checkout` hook starts with no store (and the
first engine attach creates an empty one, `generation-1:0`). While `.kb/` holds
authored sources, status reports that state as one blocking stale reason,
`branch_store_not_compiled`, whose remediation is `kibi sync` (the missing or
empty store also reads `syncState: "stale"`), and the migration plan carries an automatic
`branch-store-compile` action (`kibi sync`) that runs after
`branch-store-ensure` and any schema upgrade. `kibi check` reports the same
state once, as the canonical `branch-store-not-compiled` violation, instead of
running rules against an empty KB (which used to report every authored
relationship as a `source-relationship-parity` violation).

When migration is needed, JSON status also returns `schemaStatus` and a
`kibi.migration-plan.v2` `migrationPlan`. Actions are typed with a canonical
`planHash`, dependencies, safety class, preconditions, postconditions, and
exact operation/CLI guidance. Status remains read-only.

The plan's `schema-config-upgrade` action runs `kibi migrate --yes`, so it
declares everything that run writes. Its `affectedFiles` list `.gitignore`
(the run adds the canonical derived entries) beside the manifest, config and
`.kb/migrations`. When the schema is behind on the canonical `.kb/` layout,
the authored-source rewrites the run performs are planned as their own
actions, the same ones `kibi migrate --format json` lists, each with its own
files: for example `symbol-legacy-link-mark` (`.kb/symbols.yaml`),
`entity-origin-backfill`, `close-superseded-requirements` and
`source-path-rewrite`. The upgrade depends on them, so approving it without
them is refused, and their passes inside the run are no-ops. While the
upgrade still moves legacy knowledge into `.kb/` or waits on an operator, it
lists `.kb/` instead and says so in `evidence.sourceRewrites`. Applied through
`kb_apply_plan`, the upgrade's `actionResults[].detail` is read from the
migration audit record, for example `Migrated schema 8 -> 9 (audit
.kb/migrations/main.json): legacy-link marks 0, origin backfill 0, superseded
requirements closed 0, source paths rewritten 0, source paths removed 0;
.gitignore updated.`

## `kibi find-gaps [type]` (`gaps` alias)

Runs curated missing/present relationship analysis.

**Syntax:**
```bash
kibi find-gaps [type] [--missing-rel RELS] [--present-rel RELS] [--tag TAGS] [--source PATH] [--limit N] [--offset N] [--format json|table]
```

**Examples:**
```bash
# Requirements missing scenarios or tests
kibi find-gaps req --missing-rel specified_by,verified_by --format table

# Source-linked gap analysis
kibi gaps req --source src/auth --missing-rel verified_by --format table
```

`--missing-rel` and `--present-rel` count a relationship in either direction and treat `verified_by` and its documented inverse `validates` as satisfying each other, so a requirement whose test `validates` it is not reported missing `verified_by`; `relationshipCounts` keeps one count per relationship name.

`find-gaps` is the canonical command name and dedicated JSON route. `gaps` is a true Commander alias for the same action, so flag and `--input` behavior are identical under either spelling.

The JSON payload carries `rows` (the current page), `count` (matching rows before pagination), `summary` (`total`, the same number, and `provenanceStubs`, the bootstrap facts tagged `bootstrap:provenance-stub` that match the filters but are counted apart from knowledge; they enter `rows` only when `--tag` names that tag) and `meta`.

## `kibi coverage`

Generates curated coverage reports.

**Syntax:**
```bash
kibi coverage [--by req|symbol|type] [--tag TAGS] [--include-passing] [--status STATUSES] [--no-include-transitive] [--limit N] [--offset N] [--include-migration-preview] [--migration-limit N] [--migration-offset N] [--migration-predicate-limit N] [--migration-predicate-min-score 0..1] [--format json|table]
```

**Notes:**
- Requirement coverage summaries distinguish evaluated must-priority requirements from `not_applicable` rows. The link counts (`evaluated`, `fullyCovered`, `notApplicable` and the `missing*` gaps) judge only `priority: must` requirements, and the summary says so with `linkCoverageScope: "priority_must"`; the table titles that group `Links (priority: must)`. A KB without must-priority requirements reads `evaluated: 0` there while `evidenceLevels` and `proofTested` still count every requirement.
- `--include-passing` adds rows with a tested or not-applicable proof outcome back into requirement results; compatibility-oriented structural coverage remains visible on every returned row.
- `--status <statuses>` (comma-separated: `tested`, `missing`, `unresolved`, `not_applicable`) selects requirement rows by `proofStatus` and implies include-passing. Use it to enumerate one slice — e.g. `kibi coverage --by req --status not_applicable` lists every out-of-scope requirement with its typed applicability reason (`proofStages.applicability.reason`: superseded, a status-vocabulary mismatch, or a proof exemption). The summary always reflects the whole KB; pagination applies to the filtered rows.
- Requirement coverage rows include coverage-depth labels when evidence can be classified: `direct_passing_e2e`, `scenario_passing_e2e`, `unit_only`, `open_or_nonpassing_tests_only`, `scenario_only_no_test`, or `no_test_evidence`.
- Coverage-depth labels are informational. They do not change existing covered/uncovered pass-fail semantics, and typed test fields (`verification_scope`, then `verification_perspective`) take precedence over legacy `e2e` tags or `/e2e/` path heuristics.
- Requirement rows also expose the additive `kibi.requirement-proof.v5` contract. `proofStatus` is `tested` (named `proven` before v4), `unresolved`, `missing`, or `not_applicable` for a non-current requirement, and is intentionally independent from compatibility-oriented `coverageStatus`. Each row also carries `evidenceLevel` (`proved`, `tested`, `asserted` or `unverified`) and the `evidence[]` entries that earned it, and the summary counts rows per level under `evidenceLevels`; `proofTested` (named `proofProven` before v4) counts tested rows. From v5 each row also carries `claimEvidence[]`, `claimSummary` and `unprovedClaims` (a requirement is proved only when a certificate binding derives every applicable claim), the summary totals them under `proofClaims`, and the table's Evidence column shows `n/m claims proved`. The summary also counts current requirements with an evidence floor under `evidenceFloors` (`met`, `below`, `pendingReproof`; a floor of `unverified` is not counted), and the table's Floor column shows each row's floor and status (for example `tested pending reproof`). See `docs/proof-ladder.md` for the per-stage semantics and the evidence levels.
- `proofStages` records semantic inventory, logical grounding, contradiction, scenario, scenario-test, passing E2E, executable-symbol, production-symbol, and exact source-coordinate evidence. `proofGaps` lists only blocking issues that prevent `tested`. The passing-E2E stage exposes per-scenario `scenarioObligations`; every linked E2E proof-bearing test is mandatory, while unit/integration-only ancillary tests remain nonblocking when the scenario has qualifying E2E evidence. `proofAdvisories` is reserved for explicitly non-blocking context; missing, stale, failed, invalid, snapshot-unavailable, and contract-mismatched E2E evidence remains in `proofGaps`. `proofRepairs` ranks concrete recovery actions for blocking gaps only.
- Requirement reports also include `repairPlan` (`kibi.repair-plan.v1`). It groups gaps into one small batch per requirement and dependency phase, marks only the earliest unresolved batch `ready`, and links later batches through `dependsOn`. Every batch is read-only guidance with `autoApplicable: false`, a reviewed `workflowSteps` sequence, targeted `validationRules`, and a sequential-write policy.
- Requirement and symbol reports also include the shared `migrationPlan` (`kibi.migration-plan.v2`). Apply only ready automatic actions after explicitly approving its exact hash and action IDs; review, operator, and E2E execution actions remain agent/operator work.
- `repairPlan.scope.complete` is false and `status` is `partial` whenever `limit`/`offset` exclude actionable requirements. Increase the limit and reset the offset before using a plan as a project-wide migration inventory. The plan ID is stable for the same snapshot, filters, evidence, and gaps; receipt ages and check timestamps do not churn it.
- `--include-migration-preview` adds `kibi.legacy-migration-plan.v1` for ready semantic-inventory batches. It defaults to one requirement, reconstructs normalized authored Markdown with exact SHA-256 source identity and UTF-8 proposition spans, ranks project-local schemas before built-ins, and emits review-only property patches. The patch stores authored prose in requirement-only `semantic_text` and never replaces an independent `text_ref`; only an existing `semantic_text` that differs from the current normalized Markdown blocks the batch as source drift. All candidates remain `writeEligible: false` and all batches `autoApplicable: false`.
- The passing-E2E stage requires append-only proof-receipt history for every linked scenario-backed E2E test. New evidence is produced by `kibi prove` as `kibi.proof-receipt.v1`. Only a fresh passed receipt bound to the live `proofSnapshot`, current contract hash, and effective execution fingerprint qualifies; authored `status: passing` remains structural metadata.
- Symbol rows classify `traceabilityRole` as `production`, `executable_test`, or `mixed`. Executable-only test symbols are `not_applicable` to production coverage instead of being counted as fully covered. A production symbol whose `sourceFile` no longer exists in the workspace is `uncovered` with the `source_missing` gap, even when its links are complete, until the symbol is repaired, moved, or deleted.

## `kibi report`

Generates a polished, self-contained HTML view of requirement health and a
matching SVG badge. This is a human-facing presentation command over the
existing `kb_coverage` operation, not an additional JSON/MCP operation.

**Syntax:**
```bash
kibi report [--output PATH] [--open] [--tag TAGS] [--limit N] [--certificates FILE]
```

**Options:**
- `--output <path>` writes to an HTML file or to `index.html` inside a directory. Directory output also writes `badge.svg`; explicit file output writes `<name>.badge.svg` beside the HTML. The default is `kibi-report/index.html` plus `kibi-report/badge.svg`.
- `--open` opens the report with the operating system's default browser after the file is written successfully.
- `--tag <tags>` limits requirement and symbol health to comma-separated tags.
- `--limit <n>` sets the maximum complete requirement row set. It defaults to 10,000 and fails instead of publishing partial per-requirement metrics.
- `--certificates <file>` publishes a `kibi.certificates.v1` bundle written by `kibi check --write-certificates` next to the report (`kb-certificates.json`, or `<name>.kb-certificates.json` beside an explicit HTML file) and links it with its certificate count per kind. The report does not re-check the bundle; `kibi check --certificates` does.

**Report contents:**
- The tested percentage and count use current requirements only; superseded and otherwise non-current requirements are reported as excluded rather than lowering the score.
- Summary metrics show current requirements, requirements tested end to end, requirements proved by certificate, asserted or unverified (by evidence level), requirements below their evidence floor or pending re-proof, missing scenarios, stale E2E evidence, unique contradiction witnesses, unmapped production symbols, and requirements without implementation.
- Requirement cards separate semantic grounding, scenario, implementation, E2E-test, and fresh-receipt stages, plus a certificate stage when a test carries a certificate (its proof kinds and claims proved). Each card shows the evidence level, the evidence floor and whether it is met, below or pending re-proof (`*` marks a floor set by `required_evidence` rather than the firm default), a `Proved` badge for proved requirements, and any certificate or claim-binding rejections. Cards below their floor sort right after contradictions. Search, health filters (proved, tested, needs attention, below floor, pending re-proof, stale, contradictions), and proof-gate filters run entirely in the generated file. Filter buttons include counts. Relative evidence and generation ages are computed in the viewer from preserved absolute timestamps.
- Stale KB state and dirty workspace proof evaluation are shown as a prominent snapshot warning.
- Stale KB state and dirty workspace proof evaluation are shown as a prominent snapshot warning.
- All KB-provided values are HTML-escaped. The report has no CDN, font, script, or other network dependency, so the output directory can be hosted as-is.
- The generated SVG badge uses the same complete coverage snapshot as the report. It pairs the Kibi logo with a `kibi` label in Codecov/Shields chrome (regular 11px type, `#555` label pane, reserved padding, and white status text), sizes itself to the tested-percentage message (`87% tested`), and uses conservative colors: red for a contradiction or a requirement below its evidence floor, amber for a stale snapshot.

**Examples:**
```bash
# Generate kibi-report/index.html and open it
kibi report --open

# Write the single-file site to a CI staging directory
kibi report --output public/requirement-health

# Publish a focused report
kibi report --tag billing,security --output artifacts/kibi.html
```

For GitHub Pages, follow the copyable workflow in
[docs/examples/github/kibi-report.yml](examples/github/kibi-report.yml) or run
`kibi init --github`. That command scaffolds the same documented integration.
Pull requests generate and validate `kibi report`, then upload `kibi-pr-report`;
only the default branch publishes the canonical Pages site. Enable
**Settings → Pages → Source → GitHub Actions**. Details, package-manager
adaptations, owner-site URLs, and the badge-only opt-out are in
[GitHub badge + report](github-integration.md).

Wrap the published badge image in a link to the report so clicking it opens the
dashboard:

```markdown
[![Kibi requirement health](https://OWNER.github.io/REPOSITORY/kibi-report/badge.svg)](https://OWNER.github.io/REPOSITORY/kibi-report/)
```

To publish requirement health in a documentation site you already have
(Hugo, Docusaurus, MkDocs, ...), generate both views in the site build: the
JSON for your own templates and the self-contained report as a static page.

```bash
kibi sync
kibi coverage --by req --include-passing --format json > site/data/requirements.json
kibi report --output site/static/requirements
```

Run `kibi sync` first, with `KIBI_BRANCH` set in CI. Every requirement row in
the JSON carries its `proofStatus`, `evidenceLevel` and coverage stages, so a
page template can list them; the report directory can be linked as-is.

Actions artifacts expire and do not provide a stable anonymous URL, so the
badge and its target should use the GitHub Pages deployment rather than the
ordinary downloadable artifact. The Pages URL must be anonymously reachable for
the badge to render in a public README; use an appropriate authenticated static
host when the report must remain private.

## `kibi signoff`

Shows the person what they are signing off on, in one readable view. Agents
run it before asking for signoff at the end of a change, and with
`--questions` whenever decisions about rules wait for the person. It is a CLI
command, not an MCP operation; the `kibi-decisions` and `kibi-commit-review`
skills say when to run it. Viewing reports and never blocks; the commit gate
(`kibi check --staged`) is what holds a decision only the person makes until
`--approve` has recorded their answer.

**Syntax:**
```bash
kibi signoff [--staged] [--format chat|md|html|json] [--output PATH] [--open] [--no-proof]
kibi signoff --questions <path|-> [--format chat|md|html|json] [--output PATH] [--open]
kibi signoff --approve <path|->
kibi signoff --assume <path|->
```

**Summary view (default):** lists each requirement the change adds, rewrites
or retires (from the Git diff of `.kb/requirements/` against `HEAD`, with
untracked files; `--staged` uses the index), and each current requirement the
changed code implements whose document did not change. Each entry quotes the
statement (the previous one too for a rewrite) with its firmness, origin,
replaced requirements, scenarios and proof state. The proof state names the
evidence level, the evidence floor and whether it is met (a floor lowered with
`required_evidence` says so, since approving the requirement accepts it), and
any certificate that no longer re-checks. Each firm-edit receipt the change
adds or rewrites (see `kibi review-firm-edit`) is listed under its
requirement as the agent's verdict, labelled "judged by the agent, not
approved by you". The view names the project's Kibi level under its heading
(`Kibi level: test (the default)`), and a "Decisions only you make" section
lists a change of the level against `HEAD` and each changed requirement whose
evidence floor is now lower, each as approved (by whom, with the person's own
words) or waiting for the person's answer; the JSON view carries them as
`level` and `decisions`. `--no-proof` skips the proof
lookup, which runs a full coverage pass and can take tens of seconds on a
large knowledge base.

Open choices come first: the assumptions waiting for you, then each firm
requirement the code was recorded as contradicting that no assumption covers,
with what contradicts it, the commit behind that code and the question the
agent recorded (`conflictQuestion` on the `contradicted` review); the JSON view
carries them as `assumptions` and `contradictions`.

**Questions view (`--questions`):** reads JSON from a file or stdin (`-`):
`{"questions":[{"id"?, "title"?, "statement", "quote"?, "firmness"?, "governs"?, "conflictsWith"?, "question"?, "answer"?}]}`
or a bare array. Each decision is numbered, and the view quotes the recorded
requirement it changes (`id`) or conflicts with (`conflictsWith`) next to the
proposed statement and the person's own words. Decisions with an `answer` are
shown as answered, so the agent can re-render the view as the person replies.

**Approving a decision (`--approve`):** reads JSON from a file or stdin (`-`):
`{"approvals":[{"kind":"level"|"evidence", "requirementId"? (evidence only), "from", "to", "approvedBy", "ref"}]}`
or a bare array. `from` and `to` are the two ends of the decision as the
view shows them, `approvedBy` is the person's name and `ref` their own words
that approved the change, quoted; the command refuses an approval without
either. Each approval is one tracked file under
`.kb/decision-approvals/` (`level--<hash>.json` or
`evidence-REQ-<id>--<hash>.json`) holding `version`, `kind`, `requirementId`,
`from`, `to`, `approvedBy`, `ref` and `recordedAt`. Stage the files with the
change they approve: `kibi check --staged` blocks a commit that moves the Kibi
level or lowers a requirement's evidence floor (`decision_unapproved`) until a
staged or committed approval matches its kind, requirement, `from` and `to`.
The agent records the person's stated answer; as with `origin.ref`, the record
is only as honest as the quote. The hooks of every host only warn the agent
about such a change while it works, and ask nobody.

**Recording an assumption (`--assume`):** where only the person decides and no
code edit carries the choice, the agent records it and carries on. Reads JSON
from a file or stdin (`-`):
`{"assumptions":[{"kind":"level"|"evidence"|"supersede", "requirementId"? (not for level), "from"?, "to"? (level and evidence), "proposedStatement"?, "side"? (supersede), "question", "recommendation", "rollback"?: [commit]}]}`.
A `level` or `evidence` entry must name a change the working tree or branch
holds, so make the change first; a `supersede` entry names a current firm
requirement, the statement the agent would record and the side it took
(`keep_code` or `make_change`), and leaves the requirement as it is. `rollback`
takes only ids of commits the work itself made; leave it out and Kibi works out
how to undo the work. An edit
that makes part of a firm requirement false is recorded with `kibi
review-firm-edit` instead. Each assumption is one tracked file under
`.kb/assumptions/`; stage it with the change. `kibi check --staged` then warns
where it would block, and no pull request opens until the person answers:
`--approve` for a level or evidence change, a requirement that supersedes the
rule for the others, or reversal of the work. An assumption is never an
approval.

**Output:**
- `chat` (default) prints the view as plain Markdown (headings, quoted
  statements, lists) for the agent to put in its reply, or in a messaging
  tool's message when replies go through one. Any Markdown surface renders it.
  The path of the HTML page goes to stderr, so stdout stays pasteable. Long
  summaries stop after 15 entries and point to the HTML page.
- `md` prints the same Markdown inside a fenced `kibi-signoff` or
  `kibi-questions` block, for hosts whose plugin draws that block (the
  OpenCode terminal). Elsewhere a fence shows as raw code.
- `html` writes a self-contained page (no network, strict content security
  policy) and prints its path; `--output` chooses the file and `--open` opens
  it in the default browser.
- `json` prints the `kibi.signoff.v1` view.

`KIBI_SIGNOFF_FORMAT` (`chat`, `md`, `html` or `json`) sets the default
format for a host.

Every run also writes `.kb/briefs/signoff/latest.json`, `latest.md` and
`latest.html`, which `kibi init` already ignores in Git. `latest.html` is a
self-contained page, so an agent whose host can carry a file or publish a
page can attach it next to the Markdown. The host integrations build on these
files:

| Host | What it offers |
| --- | --- |
| Claude Code | `/kibi-signoff`; a fenced block still renders as Markdown through the `MessageDisplay` hook |
| Cursor, ZCode | `/kibi-signoff` |
| OpenCode | The fenced block (`--format md`) drawn as a framed card, `/kibi-signoff`, and a toast for each new view |
| VS Code (and Cursor with the extension) | The **Kibi: Show Requirements Signoff** panel |
| Claude Code, Codex, Cursor, ZCode hooks; OpenCode v1 and 2.x plugin | After a session writes a requirement, the stop hook (OpenCode: when the session goes idle) asks once for `kibi signoff` unless it already ran since |

**Examples:**
```bash
# Summary of the working tree for the end-of-work signoff
kibi signoff

# The fenced block for the OpenCode terminal card
kibi signoff --format md

# Staged change, as a page in the browser
kibi signoff --staged --format html --open

# Decisions waiting for the person
printf '%s' '{"questions":[{"id":"REQ-042","statement":"Exports stay in CSV.","quote":"keep CSV for now","firmness":"firm"}]}' \
  | kibi signoff --questions -
```

## `kibi review-firm-edit`

Records the agent's verdict on its change to code that implements a current
firm requirement, a rule a person set. `kibi check --staged` blocks such a
change (`firm_edit_unreviewed`) until every edited symbol has a current
`keeps` receipt. MCP lists it as `kb_review_firm_edit` in every tool profile.
The blocking finding prints the exact input to send, with the requirement,
file and symbol filled and the note left empty.

In the languages Kibi reads declarations from (JavaScript, TypeScript and the
`kibi-lang-*` packs), a change that only edits plain comments needs no receipt.
A comment is plain when it is a line comment, or a block comment that opens and
closes on one line, whose marker (`//`, `#`, `--`, `%`, `/*`, `<#` or `--[[`) is
followed by a space and prose with no directive punctuation or tool keyword.
`kibi check` lists those files in a non-blocking note
(`firm_edit_comment_only_skipped`). Documentation comments, multi-line block
comments, decorators and comments before the file's first declaration still
count as code. Comments a documentation tool reads count as documentation: in Go
and Ruby a comment on or directly above a declaration outside a function body, in
Terraform and HCL a comment directly above a top-level block, and a whole run of
comment lines that holds a PowerShell help keyword (`# .SYNOPSIS`), an LDoc
`---` or a shell `# @` line. A file whose comments Kibi cannot tell apart for certain (a shell
or Ruby heredoc, an unclosed string, a `.pl` file that is not clearly Prolog) is
compared as written, as are files Kibi reads whole (CSS, SQL, JSON).

In JS and TS files, imports are judged by the code that uses them. A declaration
that uses an imported name needs a review when a change binds that name to
another module or export, and its receipt records what its imported names stand
for. Top-level variables that take a module or one of its exports by name from
`require` or `await import` count as imports here. A name
the file declared itself and now imports counts as a move, not a swap. A record
that stands for a whole file needs none when the change only
reorders imports or adds or removes imports nothing uses; `kibi check` notes it
(`firm_edit_import_only_skipped`).

**Syntax:**
```bash
kibi review-firm-edit --input <path|->
```

**Input:** `{"reviews":[{"requirementId", "sourceFile", "symbol", "verdict": "keeps"|"changes"|"sibling_holds"|"sibling_not_applicable", "note", "requestQuote"?, "conflictQuestion"?, "testId"?}], "dryRun"?, "staged"?}`.
`symbol` is the name `kibi check` gives (`expireKey`, `KeyStore.rotate`, or
a coarse `.kb/symbols.yaml` title such as `boot module`, bound to its source
coordinates) and must carry an `implements` link to the requirement; a symbol
the change removed is reviewed through its record at HEAD. With
`"staged": true` the code and the requirement are read from the Git index, as
`kibi check --staged` reads them, so a file with further unstaged edits can
still be reviewed; `note` says in one line
why the change keeps or changes the rule. The requirement must be current and
firm. Every entry is validated before any receipt is written, and a refusal
(`VALIDATION_FAILED`, rule `firm_edit_review_invalid`) writes nothing.

**Receipts:** each entry writes
`.kb/firm-edit-reviews/<REQ-id>/<symbol>--<hash>.json` (the hash covers the
source file and symbol), replacing an earlier receipt for the same
requirement and symbol, including one an earlier release wrote as
`<file>--<symbol>.json`. A receipt holds the verdict,
the note, a hash of the requirement's statement and a hash of the symbol's
code as they are when it is recorded. It stops matching when the statement
changes, when the requirement is superseded or retired, or when the symbol's
code changes, so record it after the edit and again after a later edit.
Stage it with the change: `kibi check --staged` reads receipts from the
index. Where clauses of another predicate or function stand between
those of the reviewed one, the hash covers only its own lines, and the receipt
also lists each run of them (`codeBlocks`), so the agent hooks find the code
however far apart the runs have moved.

- `keeps` clears `firm_edit_unreviewed` for that symbol.
- `changes` turns the finding into `firm_edit_breaks_rule`, which stays
  blocking until the requirement is superseded with the person's words in
  `origin.ref` (a superseded requirement is no longer current, so its code is
  no longer gated). With `conflictQuestion` (and `side: "make_change"`) the
  same call also records a `rule_change` assumption: the finding becomes a
  warning, and the person decides before the pull request.

A receipt is the agent's judgment, never the person's approval; `kibi
signoff` shows it as such. Hooks read receipts too: the Claude Code
PreToolUse hook lets the retry of an edit it asked about through when a
`keeps` receipt recorded after the question covers every edited symbol (a
receipt from an earlier session never skips the question), and the Codex,
Cursor, ZCode and OpenCode notices name this command (OpenCode v1 and 2.x stop the
first attempt of such an edit once and let the same edit through when it is
tried again). `KIBI_CONFIRM_FIRM_EDITS=0` turns off only the hook question, never
the staged gate.

**Example:**
```bash
echo '{"reviews":[{"requirementId":"REQ-key-expiry","sourceFile":"src/keys.ts","symbol":"expireKey","verdict":"keeps","note":"Same ninety days, constant written another way."}]}' \
  | kibi review-firm-edit --input -
git add .kb/firm-edit-reviews
```

### Sibling rules of new code

`kibi review-firm-edit` also records the verdicts the commit gate asks for
when a commit links new code to a requirement. When a commit adds an
`implements` link (a new symbol, or a new requirement on a symbol whose file
the commit edits), `kibi check --staged` lists the other current requirements
on the same subject and blocks the commit (`sibling_rule_unreviewed`) until
each has a verdict for that symbol:

- `{"verdict": "sibling_holds", "testId": "TEST-...", "note"}`: the rule holds
  for the new code. The test must exist and the symbol must have a
  `covered_by` link to it.
- `{"verdict": "sibling_not_applicable", "note"}`: the rule does not apply.
  The note gives the reason in at least 6 words.

The entry carries the sibling's id as `requirementId`, with the symbol and its
file. The finding lists every sibling with its statement and the exact input
to send. A sibling is a current requirement (not retired or
superseded), with or without code, that shares a claim subject
(`semantic_inventory[].subjects`, or the `subject_key` of a fact it
`constrains`) with a requirement the symbol implements, whatever its
directory. Each verdict is one file,
`.kb/sibling-reviews/<REQ-id>/<symbol>--<hash>.json`, bound to the sibling's
statement and the symbol's code: it goes stale when either changes, so record
it after the last edit and stage it with the change. A symbol the base commit
already had is asked again about the siblings it has a verdict for when the
commit edits its file; if it moved or was renamed, the gate finds the verdict
where the symbol used to be and asks for it to be recorded again at the new
place (recording removes the files left behind). A commit that edits a
requirement's statement, or adds a verdict recorded against an older one, is
refused until the verdicts on that requirement are recorded again. A merge
commit is judged on what the merge itself changed. `kibi check-diff` repeats the check over a pull request's
whole range, judging each verdict by its requirement's current statement and its test. A verdict
is the agent's judgment, never the person's approval.

```bash
echo '{"reviews":[{"requirementId":"REQ-write-evidence","sourceFile":"src/bulk.ts","symbol":"bulkWrite","verdict":"sibling_holds","testId":"TEST-bulk-write","note":"bulkWrite records the caller of every record it writes."}]}' \
  | kibi review-firm-edit --input -
git add .kb/sibling-reviews
```

## `kibi graph`

Runs bounded graph traversal from one or more seed IDs.

**Syntax:**
```bash
kibi graph --from IDS [--relationships RELS] [--direction outgoing|incoming|both] [--depth N] [--entity-types TYPES] [--max-nodes N] [--max-edges N] [--format json|table]
```

**Examples:**
```bash
# Follow requirement links outward
kibi graph --from REQ-cli-gc --direction outgoing --depth 2 --format table

# Inspect both incoming and outgoing relationships
kibi graph --from REQ-mcp-search-discovery,TEST-mcp-search-discovery --direction both --depth 2 --format json
```

## `kibi check`

Validates knowledge base integrity and runs inference rules.

**Behavior:**
- Runs the canonical and advisory rules of the knowledge layer at every [Kibi level](#kibi-level), and those of the verification layer (`evidence-floor`, `symbol-coverage`, `must-priority-coverage`, `must-positive-scenario`, `proof-contract-claims`, `domain-member-uncovered`, `proof-contract-symbols`) only at level `test`. Each rule's layer is in `packages/core/schema/rule-registry.json`. `--rules` runs the rules it names at any level.
- Validates required fields are present
- Checks requirement coverage (must-priority rules)
- Detects dangling references (entities that reference non-existent IDs)
- Detects cycles in dependency graphs
- Enforces `strict-fact-shape` as a canonical blocking check and supports advisory modeling checks (`strict-req-fact-pairing`, `predicate-verifiability`, `proof-contract-symbols`) that run by default as non-blocking `qualityDiagnostics` (a requirement constraining a subject fact is paired by a `requires_property` fact on that `subject_key` or a `requires_predicate` fact about it: the predicate fact's own `subject_key`, else the argument its project-local schema names `subject`, else its first argument), and default-off migration diagnostics (`strict-readiness`, `semantic-completeness`) that run only when explicitly selected with `--rules`. Canonical rules always populate blocking `violations[]`. `--rules` is an invocation-time diagnostic filter only; leftover `.kb/config.json` cannot disable canonical checks. `proof-contract-symbols` reports unresolved `required_proofs.symbol_id` values, type-shape required proofs, and `proof_bindings.source_file` disagreement with the named symbol `sourceFile`. Kibi does not infer TEST names from filenames.
- Runs the canonical `scenario-feasibility` check (a success scenario whose assumed values cannot hold, alone or together, with the property facts and typed rules of current requirements that govern it, by scope and validity window) and two advisory analysis-gap checks by default: `scenario-feasibility-unknown` (a success scenario whose feasibility cannot be decided: no assumptions, contradictory assumptions, an unconstrained or incomparable assumption, conflicting governing requirements, a rule the assumptions neither satisfy nor refute, or a conflict only with constraints whose validity window may not cover the scenario) and `rule-key-arguments-missing` (an opposing rule pair left `unresolved` only because a condition predicate declares no `key_arguments`; the finding names the predicate as `namespace:name/arity` and the key positions that would decide the pair). Both advisory checks report non-blocking `qualityDiagnostics`.
- Runs the canonical `scenario-outcome-mismatch` check: a scenario that expects `rejection` or `error` while current requirements govern every value it assumes and permit them together exercises no failure side, so the knowledge base predicts success for it.
- Runs the canonical `exception-claim-keys` check (an exception requirement's `exempts_claims` must name claims of a requirement it `exempts`) and the advisory `numeric-string-value` check (a `property_value` fact stores a plain decimal as `value_type: string` where the comparison is numeric, so contradiction and feasibility checks skip it; the suggestion gives the typed `value_int`/`value_number` replacement).
- Runs two canonical lifecycle checks: `superseded-requirement-open` (a requirement that another requirement `supersedes` must have `status: closed`; requirements that supersede each other, directly or through a chain, are reported once per cycle with every member and edge, and their members are not reported again as open; `no-cycles` follows only `depends_on`) and `source-path-dangling` (an authored `source` frontmatter field must name an existing workspace path, with any `#anchor` ignored, an existing entity id, or an http(s) URL; a missing `source` is fine). The authored field is dead data: the compiled `source` is always the entity's own file, and Kibi never writes the field, so `kb_upsert` cannot change it. Each `source-path-dangling` finding therefore names the automatic fix in its evidence: `rewrite` when the value names a knowledge file by its pre-canonical path (`documentation/<lane>/...` or `<lane>/...` relative to the knowledge root) and that file exists under `.kb/<lane>/` and is not the entity's own file, otherwise `remove` (`self` when the value names the entity's own file, `dangling` when it names nothing Kibi can map). The same rule covers `text_ref` when its value is shaped like one workspace file path (a directory, a file name with an extension, no spaces; a `#anchor` is ignored) and that file does not exist; prose, entity ids, URLs and lists in `text_ref` are never judged. `text_ref` is evidence, so Kibi never removes it: a pre-canonical knowledge path whose file exists under `.kb/` gets `evidence.rewrite` (with `evidence.field: text_ref`), and anything else gets `evidence.refused` and a review action for a person. A `text_ref` that is a requirement's semantic source (declared `semantic_source_field: text_ref`, or a requirement without `semantic_text`) is never rewritten automatically, since that changes the inventory hash. Both checks block, and `kibi migrate` repairs them (see below).
- Runs the canonical `entity-context-missing` check on authored sources: a current `req`, `scenario`, `test`, `adr` or observation/meta `fact` needs at least 12 words of body context that do not restate its title (requirements: only text under `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` or `Evidence` headings). Entities the schema 8 migration acknowledged (tagged `review:context-missing` and recorded in `.kb/manifest.json` as `contextAcknowledged`) are counted by the info diagnostic `entity-context-acknowledged`; the tag on any other entity is still a violation.
- With `--staged`, refuses a commit that adds or retitles a requirement whose title ends in an ellipsis (`requirement-title-cut`), or a fact titled `<key> = <value>` or `... clause N` (`fact-title-key-shaped`), at any schema version. A title the commit leaves as it was is not judged.
- Runs four canonical decision-firmness checks on authored requirements and ADRs (KB schema 9): `decision-firm-unreferenced` (a current decision marked `firmness: firm` must name the human words it rests on in `origin.ref`, or `approval_ref` on a requirement), `decision-firm-superseded` (a decision that supersedes a firm one, retired or not, must itself be firm; from KB schema 10 a decision without `firmness` is firm unless an agent wrote it, and the supersedes of such decisions recorded before schema 10 are acknowledged in `firmSupersedeAcknowledged`), `decision-firm-edited` (a decision that was firm at `HEAD` must not have its title, stated meaning, recorded reason, `## Source` section, an ADR's body or its firmness changed, or be retired or reopened, in the working tree unless the edit cites new human words in `origin.ref` or `approval_ref`; `kb_upsert` refuses such a write up front) and `supersedes-reason-missing` (a current decision that supersedes another needs a `## Why this changed` section of at least 12 words naming the evidence). Supersede edges the schema 9 migration acknowledged (`supersedesReasonAcknowledged` in `.kb/manifest.json`) are counted by the info diagnostic `supersedes-reason-acknowledged` instead. See [Decision firmness](entity-schema.md#decision-firmness).
- Runs the canonical `kb-consistency` check: the facts current requirements name must hold together, jointly and not only pairwise. Each run produces a `kibi.certificates.v1` bundle (a model or an irreducible contradiction core per property context, a truth value per predicate atom, a decision per decision key, a stratum assignment or a negation cycle for the stored rules) and re-checks it with the independent checker. A re-verified contradiction is a blocking violation that names the core facts, the requirements behind them and one model per dropped fact, with the certificate under `evidence.certificate`; a certificate the checker rejects also blocks. The advisory `kb-consistency-unresolved` check reports each context the checker cannot compare (mixed value types or units, an unsupported operator or polarity, a contradiction whose validity windows never overlap) as a non-blocking diagnostic; it never counts as consistent. See [Knowledge-base certificates](./proof-ladder.md#knowledge-base-certificates).
- Runs the canonical `evidence-floor` check (KB schema 11): every current requirement's evidence level (`proved`, `tested`, `asserted`, `unverified`) must reach its floor, which is `required_evidence` when set, otherwise `tested` for a firm requirement or (from KB schema 15) one a person approved (`origin.approved_by`) that states no `firmness`, and no floor for any other. A requirement whose receipts are only older than the code counts as pending re-proof and passes unless `--fresh-evidence` is given. Each finding names the level, the floor and where the floor came from, and its suggestion says what would raise the level. See [Evidence floors](./proof-ladder.md#evidence-floors).
- Runs the canonical `domain-member-uncovered` check (KB schema 23): a set fact a current requirement grounds a claim on can name a domain Kibi reads from the code (`domain_source`: the symbol whose export is the domain, with `domain_field` for a list of records). The fact must name every member of the export as the code defines it, and a passing test of the requirement must record a case witness for each member, so a new host, operation, route or status the code gains is reported until the requirement covers it. A receipt older than the code defers the witness part until the next `kibi prove`; `--fresh-evidence` does not defer it. At `test` level the pre-commit hook also blocks a commit that changes the file a domain lives in, or a requirement that names one, while it does not cover its domain.
- Runs the canonical `agent-requirement-unapproved-implemented` check (KB schema 15): a current `priority: must` requirement with `origin.kind: agent` that production symbols implement must have `origin.approved_by` once it is more than 14 days old by `origin.recorded_at`, else by a `created_at` its front matter states (a requirement with neither counts as older, as does one whose date is not ISO 8601 or lies more than a day in the future; the `created_at` sync fills in is not read). `kibi upsert` refuses such a `created_at` or `origin.recorded_at` on a requirement. See [Evidence floors](./proof-ladder.md#evidence-floors).
- Runs five canonical domain-subject checks (KB schema 16): `claim-subject-missing` (a current requirement's unmodeled claim, an inventory entry with status `ambiguous`, `ontology_gap` or `missing`, whose role is `normative`, `condition`, `exception` or `definition`, must name the subjects it is about under the entry's `subjects`), `claim-subject-undefined` (every subject key a claim names, and every `part_of`, `kind_of` or `distinct_from` key of an active subject fact, must be defined by an active `fact_kind: subject` fact; from KB schema 24 so must the `subject_key` of every subject fact a current requirement constrains and every fact it grounds a claim on (`property_value`, `predicate` or `rule`), and an archived subject fact defines nothing), `subject-definition-missing` (a subject fact's body is its definition: at least 8 words, each Chinese or Japanese character counting as a word, that do not restate the title or `subject_key` and add at least 3 words of their own beyond them and function words; a definition that 3 or more subjects repeat with only the key or title changed is a template, not a definition; a body that opens with `Definition not stated:` and says where the subject is named records the gap instead, and so does the older bootstrap body `Subject <key>, shared by the requirements bootstrap planned from ...`), `subject-duplicate` (two facts with the same `subject_key`, keys with the same words up to simple plurals such as `report.export` and `report.exports`, or keys and titles whose words mostly coincide, token Jaccard at least 0.7; an ancestor and its descendant such as `report_export` and `report.export.pdf`, siblings under different parents such as `web.drawing.view` and `mobile.drawing.view`, and a pair either fact relates through `distinct_from`, `part_of` or `kind_of` are exempt) and `subject-hierarchy-invalid` (no subject lists its own key under `part_of`, `kind_of` or `distinct_from`, and following `part_of`, `kind_of` and the nearest defined dotted prefix upward never comes back to where it started). A KB whose `.kb/manifest.json` records an older schema skips them until `kibi migrate` upgrades it. See [Subject facts](entity-schema.md#subject-facts).
- Runs the canonical `must-positive-scenario` check (KB schema 17): a current must requirement needs an active scenario with `expects: success` that it links through `specified_by` and that `assumes` a `property_value`, predicate or rule fact (the subject fact itself does not count) on one of its subjects or a narrower one, so `scenario-feasibility` can refuse the behaviour it promises when another current requirement forbids it. Must requirements that `kibi migrate` recorded under `positiveScenarioAcknowledged` in `.kb/manifest.json` during the schema 17 upgrade are exempt. A requirement that names a subject no active subject fact defines is told to define the subject first.
- Runs the canonical `related-requirement-unmodeled` check (KB schema 18): a current requirement with an unmodeled rule claim (an inventory entry with status `missing`, or `ontology_gap` or `ambiguous` on a `normative`, `condition`, `exception` or `definition` claim) is a blocking violation against the current requirements it pairs with, through a `relates_to` edge in either direction or a subject both are about (an `ontology_gap` claim counts for the subjects its entry names, or narrower ones). `domain-contradictions` compares grounded facts only, so the pair stays blocked until the claims are modeled, one requirement supersedes the other, or a `pair_reviews` entry on either requirement settles it: `with` the other id, `verdict` `no_conflict` with `separated_by` or `interacts` with `resolved_by` (an active scenario either requirement is `specified_by`, an active fact either links through `constrains` or `requires_*`, a third current requirement, or a `condition` or `exception` claim key of either; never the two requirements themselves), and `claims` naming every unmodeled claim by `claim_key` (a `payload_hash` is accepted and ignored). A verdict counts only while a `relates_to` edge links the pair; a `conflict` verdict never settles it; and on a pair with a must or firm requirement, a verdict whose `origin` is missing or not `kind: human`, or that sits on a requirement an agent wrote, counts only with `origin.approved_by`. There is one finding per requirement and problem: it names the claims, the requirements it pairs with and how (the first 8, then how many more), and what the verdicts lack; it also names a `with` that is no current requirement, and `missing` claims whose role states no rule, to model, set to `ontology_gap` with a reason when no predicate can state them, or review (`nonlogical` is accepted only for `rationale`, `example` and `subjective` claims); an `interacts` verdict whose `resolved_by` names one of the pair or something that resolves nothing is told which entry was rejected and why. On a KB below schema 18 the earlier form of the rule runs, and `claim-subject-missing` and `claim-subject-undefined` apply from schema 16.
- Runs the canonical `quantity-duplicate` check (KB schema 19): two active `property_value` facts, each grounded by a current requirement through `requires_property`, must not state one quantity under different `subject_key.property_key`. A pair is one quantity when the values are equal and comparable (numbers other than 0 and 1 after unit canonicalization, or sets of at least two members; booleans and strings are never compared), the requirements are implemented by symbols in one source file, and one signal holds: a shared implementing symbol, a proof `value_source` that implements the other requirement, or property keys or claim texts sharing at least half the words of the shorter. A pair grounded by one requirement, or where either fact lists the other's key under `distinct_from`, is exempt, and a `distinct_from` entry naming no active value fact is reported. The finding names both facts, keys, values, requirements and the shared file; ground both claims on one key, or add `distinct_from` with the difference in the fact's body. `kb_upsert` warns on a value fact write that states a twin's quantity, on a dry run or write that moves a value away from a twin still stating the old one, and on a requirement write whose `requires_property` grounds such a fact. A requirement write that adds a `requires_property` link also gets a `quantity-duplicate (note):` line for a value fact in the same file whose key or claim words match although the values differ; the note never blocks. A KB below schema 19 skips the rule until `kibi migrate` upgrades it. See [One quantity under two keys](inference-rules.md#one-quantity-under-two-keys).
- Runs two canonical retirement checks (KB schema 14): `retired-reason-missing` (a requirement with `status: retired` must state a non-blank `retired_reason`) and `retired-owner-only` (a current fact, scenario or test whose every owning requirement is retired: the requirements grounding a fact, specifying a scenario, or verifying a test directly or through a scenario; a fact or scenario with `status: deprecated` is archived and not reported). See [Retired requirements](entity-schema.md#retired-requirements).
- Runs four advisory lifecycle checks by default: `symbol-owner-superseded` (a symbol whose every `implements` target is superseded, deprecated or retired, so no current requirement owns it; a `closed` requirement is done, not retired; up to 25 symbols per check, then one summary finding), `adr-unlinked` (an accepted ADR that no requirement or other ADR links with, in either direction; a symbol's `constrained_by` link does not count), `adr-proposed` (info: an ADR still `proposed` and not superseded) and `requirement-rationale-missing` (a current requirement whose `origin.kind` is `human` or `agent` has no `rationale` field, no `## Rationale`, `## Why` or `## Context` section in its body, and no link to an ADR; up to 25 per check, then one summary finding). Imported and migrated requirements are not asked for a rationale.
- Runs three advisory approval checks by default, all non-blocking: `exception-unapproved` (a current exception requirement `exempts` another requirement but has no `approved_by`, so it exempts nothing), `exception-approval-self-attested` (an exception whose `origin.kind` is `agent` records `approved_by`, but `origin.approved_by` or `approval_ref` is missing, so nothing corroborates that a person approved it) and `agent-requirement-unapproved` (info: current requirements with `origin.kind: agent` and no `origin.approved_by`, listed by id up to 25 per check, then one summary finding with the remaining ids). Kibi cannot verify that a person approved anything; these checks make agent-recorded approvals visible so a human can confirm them.
- Runs two canonical check-policy rules, inert unless a package is activated for `kibi.check-policy.v1` (such as the experimental `@getkibi/plugin-ui`): `policy-ownership` (a production symbol in the policy's file set must implement a current requirement grounded in one of its predicates, unless tagged with the policy's exempt tag) and `policy-markers` (a file implementing a requirement that names a pattern must contain every marker the KB declares for it, in the file or its declared sibling templates). Kibi reads the policy as JSON from the package and never imports plugin code; a policy that cannot be read blocks. See [plugin-development.md](./plugin-development.md#check-policy).
- Runs vocabulary-convergence checks by default, all advisory and non-blocking (see [Vocabulary convergence checks](#vocabulary-convergence-checks)): `domain-redundancy`, `subject-key-identity`, `subject-key-shape`, `entity-id-style`, `predicate-schema-conformance` (warnings) and `domain-implication`, `ontology-quality` (info).
- Runs the canonical, blocking symbol-to-source check `symbol-granularity`, which reads each judged symbol's working-tree `sourceFile` with the same source analyzers as `kibi check --staged`: a symbol with `implements`, `covered_by` or `executable_for` links and no allowed `granularity_reason` violates it when it covers its file coarsely while narrower behavioral declarations exist, including when its `title` names no declaration the extractor produces (a private class member, or a removed, renamed or non-exported declaration). It is the staged gate's `symbol_granularity_violation`, evaluated for every symbol with every declaration of the file as a candidate. A file the analyzers cannot fully analyze is skipped. Only the source files of judged symbols are parsed, once per check and for syntax only, so the rule adds a few seconds to a full check.
- Runs the advisory `symbol-coordinates-missing` check (warning, non-blocking): an active symbol whose `sourceFile` exists but which has no coordinates, because Kibi could not place it there (no declaration with its title, a file the analyzer cannot read, a missing plugin or grammar pack), is linked to no code. `kb_upsert` of such a symbol warns too.
- With `--changed [paths...]`, runs the `--staged` gate over what a commit of every current change would hold: the index plus the working tree's staged, unstaged, untracked and deleted files (ignored files stay out). It copies the index to a scratch file in the git directory, adds the working tree to the copy and judges the copy, so the real index is never written and the scratch file is removed afterwards. With paths, only those paths and `.kb` are added on top of the index; a relative path is read from the directory the command runs in, also in a subdirectory of the workspace, and a path that is neither in the working tree nor tracked by git is refused rather than skipped, since skipping it would judge nothing and pass. Exit codes and output are those of `--staged`. It cannot be combined with `--certificates` or `--write-certificates`. `kb_check` with `changed: true` (and optional `sourceFiles`) runs it in a child process and returns `commitAllowed` with the findings.
- With `--changed --base <ref>`, judges the commits `merge-base(<ref>, HEAD)..HEAD` as one commit onto the merge-base, exactly as `kibi check --staged` would judge that diff, where a skipped or missing pre-commit hook cannot bypass the gate (CI runs `kibi check --changed --base origin/<base branch> --json` on every pull request into `develop`). It checks the range's final tree out into a scratch repository that shares the real repository's objects and has the merge-base as HEAD, runs the `--staged` gate there and removes it, so the real index, HEAD and working tree are never written. Declarations the range does not add or change stay non-blocking debt, as for one commit. Exit codes and output are those of `--staged`. A ref that names no commit, a history with no commit shared with HEAD (a shallow clone: fetch the full history) and paths named with `--base` are refused as `VALIDATION_FAILED`, which is not retryable. `kb_check` takes it as `base` with `changed: true`.
- Every finding in `--format json` and `kb_check` output carries `blocks`: `"commit"` when the commit gate refuses a commit over it, `"merge"` when the full check fails over it (so CI refuses the merge), and `"none"` when it is advice. The full check tags `violations` and `violationGroups` `merge`, blocking `qualityDiagnostics` `merge`, blocking `impactDiagnostics` `commit` and the rest `none`; `--staged` and `--changed` tag every violation `commit` and other blocking findings `commit`.
- With `--staged`, the temporary store the gate builds is never saved to disk while it is filled, and the evidence floor is evaluated only for the requirements the commit touches. A one-function change on a test project with 8,457 entities went from 7m17s to 48s with the same verdict.
- With `--staged`, inventories every index path before analysis. TypeScript and JavaScript keep their blocking symbol checks; Kibi metadata is validated through its typed lanes; every other readable UTF-8 text file receives advisory file-level ownership and impact-evidence checks.
- With `--staged`, runs the full-check `symbol-coverage` rule on the staged knowledge for every changed symbol: each changed source symbol and each symbol whose staged `.kb/symbols.yaml` entry changed. It is the same Prolog rule, so a direct `verified_by(Req,Test)` or `validates(Test,Req)` does not count once the requirement has a scenario, and the requirement/scenario/test graph is read from the index, not the working tree. A clean `kibi check` therefore does not leave a coverage gap for the next commit to trip over, and the staged gate does not pass coverage the full check rejects.
- With `--staged`, a staged entity document or relationship shard under `.kb/` also runs the `domain-contradictions`, `scenario-feasibility`, `exception-claim-keys` and `kb-consistency` rules on the staged tree and blocks on each violation the last commit's tree does not already have. Violations already committed are left to the full check, so they do not block unrelated commits.
- With `--staged`, each staged entity document (requirement, scenario, test, ADR, observation or meta fact) is checked with `entity-context-missing`, reading only the file. A finding blocks when the entity did not already have it at the last commit's tree; entities listed under `contextAcknowledged` in the staged `.kb/manifest.json` are exempt, so a migration commit passes.
- Staged deletions and renames retain committed content and ownership for removal review. Binary blobs, unsupported encodings, symlinks, and submodules are reported with explicit skipped reasons and remain non-blocking.
- Reports blocking `violations[]` with actionable suggestions and additive `qualityDiagnostics[]` audit signals for modeling quality, coverage depth, broad requirements, duplicate coordinates, symbol fanout, and strict-fact review
- When `.kb/usage.log` exists, an unfiltered check also turns failed or insufficient `kibi.telemetry-acceptance.v1` metrics into ranked, non-blocking `category: telemetry` quality diagnostics; a missing log is skipped because diagnostic logging is opt-in
- When `.kb/manifest.json` records an older schema than this Kibi writes, the text output starts with `Note: KB schemaVersion <N> is older than the latest version <M>; run 'kibi migrate' to plan the upgrade.`: rules a later schema adds are not checked until the upgrade runs, so a clean result does not cover them yet. `--format json` carries the same upgrade as the `schema-config-upgrade` action of `migrationPlan`
- Keeps advisory quality diagnostics non-blocking by default: `review`, `info`, and non-blocking `warning` diagnostics do not change the exit code; hard violations, `severity: "error"`, or `blocking: true` still fail the check

**Flags:**
- `--staged` - Only check staged files (not whole repo)
- `--kb-path <path>` - Path to KB directory (optional)
- `--rules <rule1,rule2>` - Comma-separated list of rules to run (optional)
- `--min-links <N>` - Minimum requirement links per symbol for staged traceability (default: 1)
- `--dry-run` - Show staged-traceability effects without modifying files
- `--format json|text` - Output structured JSON for integrations such as OpenCode scheduled checks, or human-readable text output (default: text)
- `--fix` - Show each violation's whole fix suggestion. Text output otherwise prints the first sentence of each suggestion.
- `--symbol-debt` - List the unrecorded declarations per file. Without it a full check reports only their count: a passing check prints one line, `✓ No violations. 66 rules. 2,924 unrecorded declarations in 522 files do not block (kibi check --symbol-debt lists them).`, and JSON `symbolDebt` carries `total` and `fileCount` without `files`.
- `--fresh-evidence` - The `evidence-floor` rule judges proof receipts as they are: a requirement whose receipts are only older than the code fails instead of counting as pending re-proof, and the proof snapshot must be clean. Run it right after `kibi prove`
- `--write-certificates <file>` - Also save the `kibi.certificates.v1` bundle the `kb-consistency` rule re-checked (not with `--staged`)
- `--certificates <file>` - Only re-check a saved bundle against the current KB with the independent checker and print the `kibi.verification.v1` report (one verdict per theorem: `proved`, `disproved` or `unresolved`, and every rejected certificate with the reason; `--format json` prints it as JSON). Exits 1 when a certificate is rejected or missing or a theorem is disproved; cannot be combined with `--write-certificates`, `--staged` or `--rules`

### Staged Impact Evidence

When `kibi check --staged` reports `kibi_impact_evidence_missing`, first use Kibi discovery (`kb_search`, then `kb_query`) through visible MCP tools or trusted CLI JSON routes to inspect existing requirements, scenarios, tests, facts, and symbols for the edited source file. If the edit changes behavior, update the KB through either peer surface and also stage tracked evidence that the commit can carry: related entity markdown under `.kb/` or authored `.kb/symbols.yaml` entries. An edit where every declaration the commit adds or changes already has a `.kb/symbols.yaml` entry (and no entry the commit is judged on names a gone declaration) needs nothing more: coordinates are derived locally and never staged. No declaration line in a note or commit message waives the diagnostic: staged evidence or full manifest coverage are the only ways to clear `kibi_impact_evidence_missing`.

A commit is judged only on what it changes. Compared with the base tree, a declaration is in the change when its title is new or its text differs once comments and whitespace are dropped (a declaration that only moved or was reformatted is not); a record is judged when the commit removes it, adds or changes it, or removes or renames its declaration. A copied file and an added file are judged on every declaration. Gaps the commit did not cause (unchanged declarations with no record, untouched records whose declaration was already gone) never block: the text output prints one `Symbol records: <file> has N declaration(s) without a .kb/symbols.yaml record that this commit did not add or change ...` line per file, `--format json` lists them under `inheritedSymbolGaps`, and no action is required.

One declaration that the commit adds or changes and that no requirement owns is printed as one block, first, instead of up to four findings for the same cause (`symbols_manifest_stale`, `kibi_impact_evidence_missing`, `symbol_semantic_review_needed` and the `Traceability failed` row):

```text
[BLOCKS COMMIT] renameTag (src/tags.ts:5) is new and no requirement owns it.
  If one of these already states what it does, link it to that one (never pick one only to pass the gate):
    REQ-tags-001: Tag creation
      kb_upsert {"type":"req","id":"REQ-tags-001","properties":{"title":"Tag creation","status":"open"},"implementedBy":[{"sourceFile":"src/tags.ts","symbol":"renameTag","coveredBy":["TEST-tags-001"]}]}
  If it is new behavior, record a requirement for it first (template: kb_skills kibi-commit-review), then link it the same way.

CLI: pipe a kb_upsert input to npx --no-install kibi upsert --input -. Then: git add .kb && git commit
```

The candidates are the requirements other code in the same file implements, in id order; Kibi never picks one. The first three get a paste-ready `kb_upsert` input, whose `coveredBy` names the tests that cover that other code; the rest are named. A type, interface or enum gets a symbol record with `symbol_role: type-shape` instead, since it needs no requirement link. A declaration that has a record but no `implements` link says so ("has a symbol record but no requirement owns it"). Findings that also name other declarations stay as they were. `--format json` keeps every underlying finding under `violations` and `qualityDiagnostics` and adds `ownerFindings`: per declaration, `blocks: "commit"`, `symbol`, `file`, `line`, `state` (`new` or `unlinked`), `typeShape`, `causes` (the ids it stands for), `candidates` (`id`, `title`, `status`, `tests`) and `payloads`.

Both `kibi_impact_evidence_missing` and `symbols_manifest_stale` carry `Detail:` lines that name the cause per file: how many declarations the commit adds or changes and exactly which of the judged ones are missing from `.kb/symbols.yaml` (with their definition lines). When the Detail lines list uncovered symbols, fix the cause first — author `.kb/symbols.yaml` entries for those symbols (`kibi upsert`), each with a `symbol_role`; behavioral code also needs `implements`/`covered_by` links, and a function, class, method, property, accessor or a variable holding a function always does — and re-point or retire entries listed as evidence without a matching symbol; the same comparison drives the printed `Suggestion:`. The comparison is by symbol title: coordinates are derived, so a declaration that only moved is never a finding. Detail lines name every symbol, never a shortened list; the `--json` diagnostic `evidence` (`symbolsManifest[].missing`/`extra`, `uncoveredSymbols[].titles`) carries the same complete lists.

Generated files are left to their generator. A staged TypeScript or JavaScript file that the commit's base marks generated (a `package.json` `kibi.generatedPaths` glob, `linguist-generated` or `linguist-vendored` in `.gitattributes`, or a generator header such as `@generated` or `Code generated ... DO NOT EDIT` in the committed version of the file) does not need a requirement link for its symbols, and other generated staged files get no `staged_file_ownership_missing` warning. The output names those files (`Generated files: symbols without a requirement link in ...`). The marks are read from the commit's base, so a change cannot exempt itself by adding a header, an attribute or a pattern; a new generated file is exempt once a committed `.gitattributes` rule or `kibi.generatedPaths` glob covers it. A generated file that `.kb/symbols.yaml` names keeps the full check, and symbols that already carry a requirement link are still checked. A `!` pattern in `kibi.generatedPaths` (`"!src/gen/hand-written.ts"`) or `linguist-generated=false` brings a file back under the check.

While a merge commit is being made (`MERGE_HEAD` exists, for example after resolving conflicts), `kibi check --staged` judges only what the merge itself changed: staged files whose content equals a merged parent's are taken from that parent unchanged, sit in the comparison base, and are neither listed nor checked. The output says how many files were skipped this way (`Merge commit: N staged file(s) are taken unchanged from the merged branch ...`); any debt in them was inherited from that branch. A file the merge resolved or edited is judged in full.

One thing is judged even in a file taken unchanged: a symbol record's `implements` and `covered_by` links. A link that HEAD held, or that the merged branch added, that neither side removed and that the merge result no longer has was lost by the merge resolution, and is reported in a warning naming the symbol, link type and target. A link a side removed, retargeted or deleted with its record gets no warning. A lost link, and a link the merged branch removed, are also judged as if an ordinary commit removed them, so dropping a firm requirement's code link reports `firm_edit_unreviewed` or `symbol-coverage`. A link HEAD had already removed is not asked about again. Nor is a removal on the merged branch when that branch holds a `keeps` firm-edit receipt for it that was current in the commit that wrote it, so a reviewed unlink stays accepted even if the branch restated the requirement afterwards, or when the target was a current firm requirement neither on HEAD nor in the commit that removed the link. Git runs no pre-commit hook on a merge it commits by itself, so this applies to a merge committed with `git commit` (after conflicts, or with `git merge --no-commit`).

A relationship whose endpoint the staged knowledge does not hold, as after a merge where one side deletes an entity the other side links to, blocks the commit with one `no-dangling-refs` finding per link. Restore the entity or remove the link.

A commit that changes `.kb/symbols.yaml` must stage it in the canonical layout `kibi sync --refresh-symbol-coordinates` writes (`symbols-manifest-layout`), the same comparison as `kibi check-generated --staged`.

When the staged change moves knowledge files into the canonical `.kb/` layout, as the first commit after `kibi migrate` does, `kibi check --staged` compares each moved file with its committed content at the old path instead of treating it as new. A move qualifies when Git detects it as a rename (or, for a small file the move also rewrote below Git's similarity threshold, when exactly one deleted file and one added file share the file name), the old path is outside `.kb/`, and the new path is the same kind of knowledge file: an entity document into the `.kb/` lane of the same name (`docs/requirements/REQ-x.md` to `.kb/requirements/REQ-x.md`), or `symbols.yaml` / `symbol-coordinates.yaml` onto the canonical file. Only the edits the commit made inside those files are judged, so the move is not blocked by findings the files already had, for example `symbol-coverage` for every symbol of a migrated manifest. A manifest record the commit adds or changes, including records migration rewrites, is still checked in full. The output starts with `Baseline: HEAD with N staged knowledge rename(s) into .kb/ resolved ...`; full `kibi check` still reports the pre-existing findings. Renames inside `.kb/` and edits to files that were already canonical are compared with HEAD as before.

When the staged commit carries a `kibi migrate` run, a symbol record whose only differences from its base are fields the migration writes mechanically is not counted as changed by the commit: a `granularity_reason: legacy-link` the base did not have, and an added `review:context-missing` tag (`origin`, a removed dead `source` and a pinned `semantic_text` are not part of the compared symbol record). The output then also starts with `Migration commit: N symbol record(s) changed only by kibi migrate ... are not judged as changed by this commit: <ids>`. A commit carries a migration when the staged `.kb/manifest.json` records a newer `schemaVersion` than the base, or the commit removes the legacy `.kb/config.json`; the audit record under `.kb/migrations/` is ignored by Git, so it is not the signal. Outside such a commit, adding `legacy-link` to an existing record is a change like any other. Records the commit adds, and records it edits in any other field (an `implements` link, for example), are judged in full.

A staged requirement whose semantic inventory is missing or no longer matches its prose blocks the commit with the same test `kibi sync` applies (proposition-complete ingestion) when the requirement declares an inventory contract (`semantic_inventory_version`, `semantic_source_hash` or `semantic_inventory`) in the staged file or in `HEAD`, when it is new: its path is not in `HEAD` (a renamed requirement counts as new), or when its statement (the prose the inventory covers) differs from `HEAD`. A repository's first commit is exempt, and so is `git commit --amend` of it, since `kibi sync` imports it as its semantic baseline. Other requirements without a contract, for example one whose commit only edits its Context section, are left to `kibi sync`. A staged ADR that declares an inventory contract is judged the same way; one without a contract is not judged. Each finding names the requirement or ADR and the contract errors; re-derive a drifted inventory with `kibi migrate`, or run `kb_model` analyze with the complete prose and write the inventory contract it returns.

KB writes through MCP or CLI JSON routes update branch state, but they do not automatically stage markdown or manifest files. The staged hook can only accept evidence present in the staged change-set, so run the required sync/authoring step and `git add` the tracked evidence before rerunning `kibi check --staged`.

**Examples:**
```bash
# Check entire KB
kibi check

# Export structured two-lane check output for automation
kibi check --format json

# List the non-blocking unrecorded declarations per file
kibi check --symbol-debt

# Check only staged changes
kibi check --staged

# Run specific rules
kibi check --rules must-priority-coverage,no-dangling-refs

# Audit advisory strict-fact modeling without failing canonical health
kibi check --rules strict-fact-shape

# Audit strict requirement/fact pairing without failing canonical health
kibi check --rules strict-req-fact-pairing

# Audit predicate ontology links without failing canonical health
kibi check --rules predicate-verifiability

# Audit Prolog validation query plans
kibi check --rules query-plan-safety

# Audit requirement status vocabulary (catches ADR statuses on reqs)
kibi check --rules req-status-vocabulary

# Audit vocabulary convergence (duplicates, subject keys, prose-in-atoms)
kibi check --rules domain-redundancy,subject-key-identity,subject-key-shape,ontology-quality
```

### Vocabulary convergence checks

Deduplication and contradiction checks only work when equivalent prose lands on
the same subject, predicate, and arguments. These rules measure and nudge that
convergence. They are advisory: findings are non-blocking `qualityDiagnostics`
and never change the exit code. All of them are deterministic over the
compiled KB (Prolog, plus TypeScript for `predicate-schema-conformance`, which
also needs the built-in predicate catalog); none calls a plugin or the network.

| Rule | Severity | Reports |
| --- | --- | --- |
| `domain-redundancy` | warning | Two distinct current requirements ground the identical logical term (same predicate/property signature after unit canonicalization, same polarity) or link the same ground fact via `requires_property`, `requires_predicate`, or `requires_rule`. Pairs linked by `supersedes` or `restates` (either direction) are exempt. Evidence carries both requirement IDs, both fact IDs, and the signature. Links are grouped by signature once, so cost grows with the number of links, not with requirement pairs. |
| `domain-implication` | info | Same subject and property, comparable numeric operators, and one bound strictly implies the other (`lte 30 min` implies `lte 3600 s`). Reported as "Implied by", never as a duplicate. |
| `subject-key-identity` | warning | A subject key of the form `req.<segment>[.…]` where `<segment>` is a normalized existing requirement ID (`req.req_cli_gc` for `REQ-cli-gc`, or without the `req_` prefix). Every requirement becoming its own subject makes cross-requirement checks impossible. Also reports one subject or claim minted as several facts: more than one active `subject` fact with the same `subject_key`, and more than one active `property_value` fact with the same `subject_key`, `property_key`, `operator`, `polarity` (absent means `require`), typed value and `unit` (a `forbid` fact states the opposite of its `require` twin, so the pair is never reported; facts linked only by superseded or deprecated requirements are history, not live duplicates; facts that differ in operator, such as the two bounds of a range, or in value, such as two requirements bounding the same property differently, are distinct claims that `domain-contradictions` and `domain-implication` compare). Each group is reported once, on its first fact id, with every fact id in the evidence. |
| `subject-key-shape` | warning | Subject facts whose key is not dotted `component.aspect[.sub]` with lowercase snake segments (`cli.check.staged`), and `property_value` facts whose `property_key` numbers a clause (`clause_03_must_refresh_...`, `contract_clause_2`) instead of naming a property other requirements can share. |
| `subject-namespace-split` | warning | One subject area written under two forms: active subjects `<area>.*` beside `<prefix>.<area>.*`, where `<prefix>` is the first segment of more than half of the subject keys and is not itself a subject (a defined `billing` is a broader subject, so `billing.auth` is its sub-area, not `auth` under another name). Requirements on the two forms never share a subject. Reported once per area, on the first subject fact without the prefix. `kb_upsert` of a subject fact warns when it splits an area. |
| `property-key-restates-claim` | info | A `property_key` of seven or more underscore-separated words on a fact a current requirement grounds on through `requires_property` or `requires_predicate`. Such a key spells out one claim, so no other requirement reuses it and the claims are never compared. Put the member of a collection in the `subject_key` and reuse a property key the subject already has. `kb_upsert` warns the same way, for a fact a current requirement already grounds on and for a requirement that links one. |
| `ontology-quality` | info | A predicate (namespace, name, arity) with at least `KIBI_ONTOLOGY_QUALITY_MIN_FACTS` facts (default 8) where the share of argument slots holding a value that occurs in only one fact is at least `KIBI_ONTOLOGY_QUALITY_MAX_SINGLETON_RATIO` (default 0.6): prose is being compressed into atoms. The message names each argument whose own singleton share reaches the threshold. Both variables are read from the invoking `kibi`/MCP process. |
| `predicate-schema-conformance` | warning | A predicate fact with no `predicate_schema` for its namespace, name, and arity (project-local, or the built-in catalog in the `default` namespace), a fact using a value outside a declared argument vocabulary, or a schema whose `argument_constants`/`argument_aliases` are malformed. When the repair is mechanical, the finding carries it and `kibi migrate` offers it as an automatic action (see below). |
| `entity-id-style` | warning | Markdown entities whose filename stem differs from the frontmatter `id`. New purely numeric IDs (`REQ-123`) are reported where they are created: `kb_upsert` warnings (including `dryRun: true` and `kibi validate-upsert`) and staged added or renamed entity files (`--staged`). Committed legacy numbered entities are never flagged. |

Property values are compared after unit canonicalization: durations convert to
seconds, data sizes to bytes (SI `kB`/`MB`, IEC `KiB`/`MiB`), and percentages
to percent. The authored value is stored unchanged. Unknown or ambiguous units
(`KB`, `Mb`, `month`) stay as written and are never equated with anything else.

A `predicate_schema` can close an argument's vocabulary: `argument_constants`
lists the allowed values per argument name, and `argument_aliases` maps legacy
spellings to one of them. Arguments without an entry stay open.

```yaml
fact_kind: predicate_schema
predicate_name: check_finding_policy
argument_names: [rule, finding, severity]
argument_constants:
  severity: [warning, info]
argument_aliases:
  severity: { warn: warning }
```

`kb_upsert` rejects a predicate fact that uses an undeclared value or an alias
(naming the constant to use), and predicate suggestion (`kb_model` mode
`predicates`, CLI `suggest-predicates`) binds aliases to their
constant and leaves undeclared values unbound. Existing facts are converged by
`kibi migrate` (below).

While editing, agents can run impact diagnostics through MCP `kb_check({sourceFiles:[...], includeImpactDiagnostics:true, includeWorkingTreeDiff:true})` or the equivalent `kibi check --input <file|->` JSON route. `kibi check --staged` remains the commit-time git-hook gate once files are staged.

`kibi check --format json` (and `--staged --format json`) prints the MCP-shaped payload `{"structuredContent": {...}}`, the form the OpenCode scheduled check and other integrations read. The `kibi check --input <file|->` JSON route is a catalog route and prints the standard `{"kibiProtocol", "operation", "status", "data", ...}` envelope every JSON route prints, with the `kb_check` result (violations, quality diagnostics, migration plan) under `data`. Structured JSON output preserves the same two-lane model used by MCP: hard correctness failures appear under `structuredContent.violations[]`, while advisory audit signals appear under `structuredContent.qualityDiagnostics[]`. For `--staged`, one envelope is emitted for every outcome. `structuredContent.staged.files[]` records each path's Git status, analysis depth, disposition, ownership, evidence, provider, and skipped reason; file-level advisory findings appear in `structuredContent.diagnostics[]`, and a commit-time warning about a weakened test appears in `structuredContent.advisories[]` (`id` `test_weakened` when the HEAD version of the test fails on the staged code, `test_weakening_unconfirmed` when the replay could not say; each carries `testId`, `requirementIds`, `evidence`, `blocks: "none"`; `kb_check` with `changed: true` returns the list as `advisories`). Advisory-only output is still a successful check; integrations should inspect `blocking` and `severity` instead of treating every diagnostic as a failure.

**See also:** [Staged Symbol Traceability](#staged-symbol-traceability) for `--staged` usage details.

## `kibi doctor`

Verifies environment setup and diagnostics.

**Behavior:**
- Reports the Kibi release this install belongs to ("Kibi release"), using the release manifest that the installed `@getkibi/core` ships (`release.json`): the release version and its KB schema, operation protocol and plugin API versions. It warns ("Mixed install") when an installed Kibi package has a different version than that release lists, and also warns when `@getkibi/core` predates release manifests. A local pack stamped `<version>-dev.<suffix>` counts as its base version. JSON output carries the manifest under `runtime.release` and the per-package comparison under the check's `details`
- Reports whether a newer `@getkibi/cli` is published on npm ("Kibi updates"): a newer version is a warning that names both versions, the update command for this install and, when the newer release writes a newer KB schema, the schema move and `kibi migrate`. It uses the cached daily answer and asks the registry only when that is a day old; an unreachable registry passes without a warning, and CI, tests and `KIBI_UPDATE_CHECK=0` / `NO_UPDATE_NOTIFIER` skip the check (see [Update notices](install.md#update-notices))
- Resolves the SWI-Prolog Kibi runs (`KIBI_SWIPL`, then the bundled `@getkibi/swipl-<platform>` package, then `swipl` on `PATH`), reports its source, path, and version, and loads every library Kibi requires; when the bundle is missing on a supported platform it names the package to add
- Verifies `.kb/` directory exists
- Validates `.kb/manifest.json` syntax
- Recognizes leftover `.kb/config.json` and recommends `kibi migrate --yes`
- Checks git repository presence: outside any repository it is a warning carrying the `no_git_repository` advisory (what is off until there is a repository, and `git init`, then `kibi init`), not a failure
- Lists each quarantined source ("Source quarantine"): fails naming the source, its error code and the fix while `kibi sync` has left any source out of the compiled store.
- Checks the current branch's KB store ("Branch store"): when `.kb/` holds authored sources but the store is missing or empty (journal sequence 0, nothing compiled), it warns that the next Kibi query or check compiles it when auto-sync is on (`kibi.setup.autoSync`, the default), and fails naming `kibi sync` when auto-sync is off (`KIBI_AUTO_SYNC=0` or `autoSync: false`) or the attachment is read-only, detached or awaiting migration; an incomplete or unreadable store points at `kibi branch recover`
- Verifies git hooks are installed and executable, reading them from the directory Git uses (`git rev-parse --git-path hooks`). Missing hooks are a warning (`!`, `"warning": true` in JSON, counted in the top-level `warnings`), not a failure: without them a new branch is not compiled on checkout and commits skip `kibi check --staged`
- When a hook manager owns the hooks (lefthook, husky, the pre-commit framework), reads the commands from its configuration instead of the generated hook files. A hook whose configuration visibly runs Kibi's commands passes; one that does not (for example because it calls a task runner) is a warning with `kibi init --print-hook <hook> --format <manager>` as the remediation, since doctor cannot see through the runner
- Otherwise treats a hook without a kibi-managed section as the project's own hook (hand-written, husky, lefthook, ...). A custom pre-commit passes when it runs both `kibi check-generated --staged --changed-only` and `kibi check --staged` (via `kibi`, `npx kibi`, `node_modules/.bin/kibi` or `"$KIBI_BIN"`; commented lines do not count), and a custom post-rewrite passes when it runs `kibi sync`. Otherwise the check fails and the remediation shows what to delegate to and `kibi init --print-hook <hook>`, because `kibi init` never edits a custom hook
- Fails when an installed kibi-managed hook section differs from what the running CLI installs ("Kibi-managed hook sections"), compared by content rather than by version, for example a pre-commit hook written before the generated-manifest gate
- Reports the engine daemon serving this workspace and branch ("Engine daemon"), without starting one: its package versions and SWI-Prolog from the daemon handshake. A daemon with other package versions than this CLI is reported, not failed; the next Kibi command stops and replaces it
- Warns ("Manifest merge driver"), once `.kb/symbols.yaml` holds a symbol, when Git does not route `.kb/symbols.yaml` to `kibi merge-driver` (`merge=kibi` in `.gitattributes`) or `merge.kibi.driver` is not set, and prints only the setup steps that are missing (the `.gitattributes` lines, the `git config` command, or both); merges still work without it, with ordinary line conflicts; the driver command names the project's package manager (from its lockfile)
- Fails ("Capability plugins") when a plugin `package.json#kibi.plugins` declares is not installed in the workspace (run `npm install`), and when an installed release-qualified source analyzer such as `@getkibi/plugin-treesitter` is not the exact build this Kibi pins (its pinned file hashes or version differ, for example an older build published under the same version): the remediation is to remove `node_modules/<package>` and install the qualified build. Doctor resolves and hashes the package; it never imports plugin code
- Warns, rather than fails, when the secret of an activated plugin is missing and every capability of that plugin is in `augment` mode (for example `TYPESAFE_API_KEY` for `@getkibi/plugin-jev`): the plugin is skipped and builtin providers keep answering. In `replace` mode the missing secret is a failure
- Warns ("Plugin offers"), without failing, about each optional plugin that fits the project and that `package.json` neither activates nor declines, with why it fits and how to enable or decline it (for `@getkibi/plugin-treesitter`, why it fits is under "Capability plugins"). `kibi status` prints the same offers, and agents hear them once per Kibi release at session start ([fit rules](mcp-reference.md#optional-plugin-offers))
- Reports issues with remediation suggestions

**Examples:**
```bash
kibi doctor
kibi doctor --format json
```

JSON mode emits `kibi.doctor.v1` with resolved CLI, core, and MCP versions and
their entrypoint/package locations so release validation can prove which
artifacts are executing.

**Common Issues Found:**
- SWI-Prolog not found → Add the platform package it names, or see the [install guide](install.md#which-swi-prolog-kibi-uses)
- `.kb/` missing → Run `kibi init`
- Git hooks missing (warning) → Run `kibi init`
- Branch store not compiled with auto-sync off → Run `kibi sync`
- Kibi-managed hook section without kibi CLI resolution → Run `kibi init` to regenerate it
- Custom (non-Kibi) pre-commit hook does not run `kibi check-generated --staged --changed-only` and `kibi check --staged` → Add both to the hook; `kibi init --print-hook pre-commit` prints a ready-to-paste snippet. Re-running `kibi init` does not help, because init never edits a custom hook. An unmarked file that is an old Kibi template can instead be deleted so `kibi init` reinstalls it
- Kibi-managed hook sections outdated for this CLI → Run `kibi migrate --yes` (or `kibi init`) to refresh them (hooks are shared by every worktree of the repository)
- `.kb/manifest.json` missing beside a legacy `.kb/config.json` → Run `kibi migrate --yes` (not `kibi init`)
- Legacy knowledge files that `kibi migrate` cannot move (a destination already exists) → doctor prints the same resolution `kibi migrate` and the migration plan report (stale symbols subset, generated coordinates, ambiguous symbols manifest, or a conflict to compare), instead of sending you back to `kibi migrate`. Legacy copies identical to their `.kb/` file are counted separately; `kibi migrate --yes` removes them
- Config invalid → Check `.kb/manifest.json` syntax; leftover `.kb/config.json` is retired with `kibi migrate --yes`

## Release package validation

Release validation packs the published packages in dependency order, verifies
their compiled entrypoints and dependency ranges, and exercises isolated npm
and pnpm consumers. Consumer repositories own their local update scripts and
dependency overrides; Kibi does not rewrite a consumer's manifests or
workspace configuration.

## `kibi usage-metrics`

Reports adoption and quality metrics from `.kb/usage.log`.

**Syntax:**
```bash
kibi usage-metrics [--format json|table] [--limit N] [--require-acceptance]
```

**Behavior:**
- Reads `.kb/usage.log` from the current repository
- Summarizes tool usage, branch activity, and success/error outcomes
- Reports telemetry completeness and zero-result rates
- Shows `kb_check` violation trend entries and grouped `kb_upsert` error categories
- Limits the zero-result source-file leaderboard with `--limit`
- Adds a versioned `kibi.telemetry-acceptance.v1` report over the latest 200 events. It measures telemetry completeness, advisor-before-requirement-write use, exact validation-before-upsert use, lookup-before-first-edit (per host session, whether `kb_search` or `kb_query` ran before the first edit of a requirement-linked file, read from host plugin hook rows), source-linked zero-result rate, proof-gap recovery, receipt freshness, and repeated mutation failures.
- Separates `failed` from `insufficient_evidence`: an empty, stale (older than seven days), future-dated, partial-coverage, or pre-field-upgrade log cannot pass merely because no failure was observable

**Flags:**
- `--format json|table` - Output format (default: table)
- `--limit N` - Maximum number of top zero-result source files to include (default: 10)
- `--require-acceptance` - Exit non-zero unless the acceptance status is exactly `passed`; the report is still printed for repair automation

**Examples:**
```bash
# Show the default table report
kibi usage-metrics

# Export the full report structure as JSON
kibi usage-metrics --format json

# Show only the top 5 zero-result source files
kibi usage-metrics --limit 5

# Enforce the telemetry report as a completion gate
kibi usage-metrics --format json --require-acceptance
```

**Notes:**
- Returns an error if `.kb/usage.log` does not exist in the current repository
- `--limit` must be a positive integer
- Default thresholds are conservative and inspectable in `acceptance.policy`: at least 95% telemetry completeness, 100% advisor/preflight sequencing when applicable, 100% of host sessions looking requirements up before their first linked edit when hook rows record one, no more than 20% zero-result source lookups, no receipt-specific gaps, and fewer than three consecutive failures for any mutation target

## `kibi usage-remediation`

Builds a read-only `kibi.telemetry-remediation.v1` report from `.kb/usage.log`.

```bash
kibi usage-remediation [--format json|table] [--limit N]
```

- Enumerates the exact log line, request, timestamp, tool, target, reason, and repair action for events behind failed or insufficient acceptance metrics. Log lines count every line of `.kb/usage.log`, including host hook rows; a session whose first requirement-linked edit had no earlier lookup points at that hook row
- Preserves session and actor identifiers when available; advisor and preflight evidence cannot match a write when both records expose different correlation identifiers
- Keeps missing complete coverage evidence as an explicit report-level item
- Sorts deterministically by repair rank, log line, and stable item identity
- Does not write to the knowledge base or usage log; `--limit` only bounds rendered table rows and never truncates JSON evidence
- The report uses exact canonical payload fingerprints for validation correlation when available and a deterministic legacy fingerprint otherwise. Requirement-advisor correlation requires the same requirement and, when both events expose it, the same semantic source hash.



## `kibi telemetry`

Shows or changes the anonymous usage telemetry setting for the current user.

```bash
kibi telemetry [status|enable|disable] [--format text|json]
```

- `status` (the default) prints whether telemetry is on, why (for example `KIBI_TELEMETRY=0`, `CI environment` or `on by default`), and where the settings and queue live
- `disable` saves the opt-out for this user and deletes any events still queued; `enable` saves an opt-in, which does not apply in CI or test runs
- `KIBI_TELEMETRY=0` and `DO_NOT_TRACK=1` always win over the saved choice
- `--format json` prints `{ enabled, reason, directory, docs }`

What is sent and when is described in [Usage telemetry](./telemetry.md).
## `kibi migrate`

Previews or applies the structured branch migration plan. With no mutation
flags, it is a read-only preview; `--format json` returns the complete
`kibi.migration-plan.v2` action graph.

**Behavior:**
- Upgrades entity schemas and internal storage formats
- Marks pre-existing coarse symbol links with `granularity_reason: legacy-link` at any schema version, using the same rule as the staged granularity gate (`kibi check --staged`): a traceability link is coarse when the source declares narrower behavioral symbols, such as the methods of a linked class (`ClassName.methodName`) or other exported functions when the linked title is not declared at all. The pass is idempotent; the plan offers it as the automatic `symbol_legacy_link_mark` action (id `symbol-legacy-link-mark`), bound to the hash of `.kb/symbols.yaml` it was planned from and listing each symbol with the narrower symbols that make it coarse
- Refreshes generated symbol coordinates, the way `kibi sync --refresh-symbol-coordinates` does, whenever the run rewrote or moved `.kb/symbols.yaml` (a moved legacy manifest, or legacy-link marks, which change a record's coordinate identity), and prints `Refreshed generated symbol coordinates for the migrated .kb/symbols.yaml; ...`. The `symbol-legacy-link-mark` plan action refreshes them the same way. The first commit after a migration therefore carries a current `.kb/symbols.yaml`, and the pre-commit `kibi check-generated --staged` gate reports no drift. A symbol that gets no coordinates is listed as `failed <id>: <reason>` as in sync; if the refresh itself fails, the migration stays applied and a warning names `kibi sync --refresh-symbol-coordinates` as the step to run before committing
- Fixes legacy requirement modeling to follow strict fact-pairing rules
- Moves legacy `documentation/` knowledge lanes and leftover `.kb/config.json` into the canonical `.kb/` layout
- Replaces the pre-canonical blanket `.kb/` gitignore stanza with derived-runtime ignores so migrated `.kb/<lane>/` files are trackable
- Schema 13: adds `.kb/symbol-coordinates.yaml` to `.gitignore` and removes it from the Git index (`git rm --cached`; the local file stays), because sync derives coordinates from source. Commit the removal with the migration
- Schema 14: accepts `status: retired` (with `retired_reason`) on requirements, and `kibi check` blocks `retired-reason-missing` and `retired-owner-only`. No file is rewritten. At any schema version the plan lists each `closed` requirement that nothing supersedes and whose own source says it was retired (its `proof_exempt_reason` or title says retired or archived, its body says "this requirement was retired", or a `historical-status:` tag records retired, archived, deprecated or superseded) as a `req_retired_status_suggest` review action (id `req-retired-status-<REQ>`). Its evidence lists the `signals` and the `retiredReason` it would write; approving it by id (`--approved-action req-retired-status-<REQ>`) sets `status: retired` and `retired_reason`, changing only those two lines, and refuses when the requirement is no longer `closed`. `--dry-run` and `--yes` print the requirements it found. Leave a requirement that is done and still valid `closed` and mark the action deferred
- Schema 16: domain subjects. No file is rewritten by the upgrade itself; at any schema version the plan lists the subject layer's open items. An unmodeled rule claim that names no subject gets `claim_subject_anchor_suggest` (id `claim-subject-anchor-<REQ>-<claim_key>`) when its words match one defined subject better than any other: approving it by id adds `subjects: [<subject_key>]` to the inventory entry, inserting only those lines. A tie or no match gets `claim_subject_anchor_review` with the candidates, for a person to pick or define. A subject fact without a definition gets `subject_definition_review` (id `subject-definition-<FACT>`), and two subject facts that read as one get `subject_duplicate_review` (id `subject-duplicate-<FACT>-<FACT>`). Kibi never writes a definition
- Schema 19: `quantity-duplicate` blocks two value facts of current requirements that state one quantity under different keys. No file is rewritten: whether two facts are one quantity is a person's call, so at any schema version the plan lists each pair as a `quantity_duplicate_review` action (id `quantity-duplicate-<FACT>-<FACT>`) naming both claims, keys, values, requirements and files, and the upgrade notes how many pairs it found. Ground both claims on one key, or add `distinct_from` on either fact when they are different quantities; Kibi never writes `distinct_from` on its own.
- Schema 20: [Kibi levels](#kibi-level). No file is rewritten: the upgrade leaves the level as it is, so a project that sets none stays at `test`, and its note says how a person chooses `remember` (set `kibi.level` in `package.json`, or `level` in `.kb/setup.json`, to `remember`, or run `kibi init --level remember`).
- Schema 21: a requirement can record what it rests on (`rests_on`, see [entity schema](entity-schema.md)). No file is rewritten. Kibi releases before schema 21 drop the field when they rewrite a requirement, so everyone on the project needs this release or later.
- Schema 22: a proof receipt can record the inputs its test observed (`case_witnesses`, see [proving requirements](proving-requirements.md)). No file is rewritten. A Kibi release before schema 22 rejects a receipt that carries the field and quarantines its test, so everyone on the project needs this release or later; an older Kibi that meets a schema 22 knowledge base asks to be upgraded instead.
- Schema 23: a set fact can name the code-read domain its members belong to (`domain_source`, see [entity schema](entity-schema.md)), and `domain-member-uncovered` then requires the requirement to cover every member. No file is rewritten, and no earlier knowledge base carries the field. Kibi releases before schema 23 ignore `domain_source` and check nothing, so everyone on the project needs this release or later.
- Schema 24: `claim-subject-undefined` also covers the subject of every subject fact a current requirement constrains and every fact it grounds a claim on. No file is rewritten; run `kibi check` after the upgrade, then reactivate or define each subject it names, or move the fact to an existing one.
- Treats malformed `.kb/config.json` as a blocker instead of guessing `documentation/` paths
- Classifies a legacy file whose `.kb/` destination already exists, with or without a legacy `.kb/config.json`: a byte-identical copy is removed (the dry run lists it as `would remove`), and anything else blocks the move with a resolution. A legacy symbols manifest whose symbol ids are all in `.kb/symbols.yaml` is reported as a stale subset to remove with `git rm`, a `symbol-coordinates.yaml` copy as generated (keep `.kb/`, `kibi sync --refresh-symbol-coordinates` regenerates it), and other content as a conflict to compare. Kibi only deletes the identical copy itself.
- Without `paths.symbols` in a legacy config whose lanes sit under another folder (for example `kibi-docs/requirements`), takes the symbols manifest beside those lanes (`kibi-docs/symbols.yaml`) instead of the `documentation/symbols.yaml` default. When a `documentation/symbols.yaml` exists too, or is the only candidate, the move is blocked as ambiguous until `paths.symbols` names the current manifest or the stale one is removed.
- Writes `.kb/manifest.json` with the latest `schemaVersion`. While a legacy `.kb/config.json` is present, its `schemaVersion` is where the migration starts, even when a manifest already sits beside it, so no legacy step is skipped. The file move records that legacy version in the manifest and the latest one is written only after the schema steps, so an interrupted run replays them. An empty `.kb/symbols.yaml` seeded by an older `kibi init` does not block the move; the legacy symbols manifest replaces it.
- After moving files in a Git repository, writes a pending-source receipt (`.kb/recovery/pending-sources/`, the record `kb_upsert` keeps for files it creates) for every moved file Git does not track yet, so `kibi sync` compiles the moved knowledge at once. Kibi never stages files: the warning asks you to stage them (`git add .kb`, plus the removals under the legacy folders) before committing, and each receipt retires once Git tracks its file. Later migration steps that rewrite a moved file rebind its receipt.
- Collapses the `source-relationship-parity` findings that `kibi check` explains by untracked files (evidence `untrackedSources`) into one `untracked_knowledge_sources` review action (id `untracked-knowledge-sources`) that lists the files and the number of relationships, instead of one action per relationship.
- Offers `predicate_schema_alignment` actions for `predicate-schema-conformance` findings with a mechanical repair: moving a predicate fact to the only namespace whose schema matches its name and arity, and rewriting argument aliases to their declared constants (with the matching `canonical_key`). Each action is `automatic`, carries the exact `kb_upsert` input, and re-reads the fact before writing; a fact that changed since planning fails the action instead of being overwritten. Ambiguous namespaces and undeclared values stay review actions.
- Schema 6 (from 5 or older): the `entity_origin_backfill` action records `origin: {kind: migration, ref: "kibi migrate v5->v6", recorded_at}` as the last frontmatter key of every authored entity that has no `origin`; every other byte of the file stays as it was, and entities that already carry an `origin` are left alone. Its evidence lists the count, the count per type, and any file it cannot stamp safely (with the reason).
- Schema 8 (from 7 or older): the `entity_body_context` step edits front matter only; every body stays byte-identical. Its `semantic_text_pin` action writes `semantic_text` on each requirement that lacks it, using the pre-schema-8 derivation from the body, so claim spans and hashes do not move once context sections are excluded from derived meaning. Its `context_missing_tag` action adds the tag `review:context-missing` to each current `req`, `scenario`, `test`, `adr` and observation/meta `fact` that fails the body-context test and records those ids (and any already tagged) in `.kb/manifest.json` as `contextAcknowledged`; it never writes prose. Both are idempotent, and `--dry-run` reports the counts (tagged entities per type). `kibi check` treats tagged entities as acknowledged legacy and counts them in the advisory `entity-context-acknowledged` diagnostic.
- Derives the inventory of a requirement that states none when `kibi sync` would refuse it. Sync accepts a requirement without an inventory only as legacy content: one the store compiled before with its prose unchanged, or one in the first compilation's baseline. A requirement written since by an older Kibi, or staged as new while another branch store has synced, fails proposition-complete ingestion with `INVENTORY_INGESTION_FAILED`. `kibi migrate` reads the current branch store's sync cache with the rule sync applies, and a `semantic_inventory_rederive` action (automatic) writes the contract `kb_upsert` derives from the prose: a claim a grounding link already names is `modeled`, every other assertive claim is recorded as `missing`, context claims are `nonlogical`, and `logic_claims` and `semantic_source_hash` follow. Legacy content sync already accepts is left byte for byte. A requirement with a grounding link no claim of its prose matches gets a `semantic_inventory_review` action instead.
- Folds stray pending-source receipts. A receipt is filed under the hash of the path it names, and every write rebinds the receipt of that name. A legacy storage move that rewrote the path inside a receipt without renaming it left a second receipt for the file, which kept the old bytes' hash after the next rewrite and made `kibi sync` refuse the untracked file with `PENDING_SOURCE_HASH_DRIFT`. A `pending_source_receipts_fold` action (automatic) keeps the receipt filed under the file's own path and removes or renames the strays; no authored source changes. The storage move itself now files each receipt under its new path.
- Re-derives drifted semantic inventories of requirements, and of ADRs that carry one, at any schema version. When the current semantic advisor reads a requirement's prose differently from its stored `semantic_inventory` (for example a claim it used to call `rationale` is now `normative`), `kibi sync` rejects the requirement. `kibi migrate` lists every such requirement. A `semantic_inventory_rederive` action (automatic) rewrites the inventory with the current advisor: a claim whose `claim_key` and `claim_text` still match keeps its status, so a modeled claim stays modeled with its grounding; a new or reclassified claim becomes unresolved (`ontology_gap`, `ambiguous` or `missing`), never modeled; `logic_claims` and `semantic_source_hash` are rewritten to match. Only the contract fields change. The action re-checks the contract hash it was planned with before writing. A requirement Kibi cannot re-derive safely (a grounding fact whose `claim_key` is no longer a modeled claim, or a modeled claim that is now context) gets a `semantic_inventory_review` action instead. Its evidence carries the re-derived `contract` (inventory, `logic_claims`, source hash) and its instruction says to write that contract into the requirement's front matter and re-ground or remove the listed grounding links in the file itself, because `kibi sync` rejects the requirement and store-backed tools cannot see it yet. It also gives a `kibi model --input -` analyze input (`{"mode":"analyze","type":"req","id":...,"text":...}`) that passes the public schema. When the requirement would pass ingestion once the orphaned grounding links are gone (each link in its own front matter `links`, pointing at a fact whose `claim_key` is no longer a modeled claim), the plan also offers `semantic_inventory_rederive_drop_grounding` (id `semantic-inventory-rederive-drop-grounding-<REQ>`, safety `review`): it writes the re-derived contract and removes exactly the grounding links listed in its evidence (`droppedGrounding`); the facts stay. It drops modeled logic, so `--apply-safe` never selects it on its own: approve it by id with `--approved-action`. It re-checks the contract hash and the link list it was planned with, and verifies that the rewritten requirement passes ingestion before writing anything. `kibi sync` stays fail-closed: it still rejects the whole sync while any requirement fails.
- Maps the legacy delivery statuses `implemented`, `done` and `completed` to `status: closed` plus the tag `implemented` in one automatic `req_status_delivered_map` action (id `req-status-delivered-map`). These statuses are outside the entity schema, so `kibi sync` cannot compile such a requirement and store-backed tools do not see it; closed with the tag `implemented` keeps the meaning (delivered, and a must-priority requirement still owes its scenario and test). The evidence lists each mapping (`{requirementId, path, from, to, tag}`); the edit replaces the `status` line and adds the tag to `tags` when it is missing, leaving every other byte of the file alone. `kibi migrate --yes` applies it and prints `Mapped legacy status implemented -> closed (tag implemented) on N requirement(s): ...`.
- Writes again the titles earlier Kibi versions wrote badly, at any schema version: a requirement title cut with an ellipsis is derived again from the unchanged statement, and a fact title of the form `<key> = <value>` (or `==`, `!=`, `>=`, `<=`) or ending `clause N` is derived from the fact's claim text. Only the title line changes. A fact with no claim text, or whose claim text also reads as a key and a value, is reported and left as it is. The commit gate and `decision-firm-edited` accept this retitle of a firm requirement without new human words; any other title change to a firm decision still needs them, and `kibi check --staged` refuses one written by hand.
- States the folder-implied `type` (`req` under `.kb/requirements/`, `scenario` under `.kb/scenarios/`, and so on) as the last front matter key of every authored entity file that has none, at any schema version, in one automatic `entity_type_backfill` action (id `entity-type-backfill`). Such files were written before Kibi stated the type in front matter; sync already reads the type from the folder, but every Kibi write states it, so without this the first `kb_upsert` after a migration would add an unrelated `type:` line to the user's change. Only that line is added. `kibi migrate --yes` applies it and prints `Stated the folder-implied type on N entity file(s) without one (...)`; a KB migrated by an earlier version gets it from its next `kibi migrate`.
- Lists every other requirement whose authored status is outside the requirement vocabulary (`req-status-vocabulary`, for example ADR `status: accepted`, or an unknown status such as `wip`) as a `req_status_vocabulary_map` review action (id `req-status-vocabulary-map-<REQ>`), planned from the source files so it is available before the KB compiles. Such a requirement is skipped by the proof ladder and its semantic inventory is never validated, so drift stays hidden until the status changes. The evidence suggests a target (`accepted`, `proposed` and `draft` map to `open`; `superseded` to `closed`; `deprecated` and `rejected` to `retired`, which then needs a `retired_reason`) and reports the `latentDrift`: the ingestion errors the requirement would have with that status. The target is a semantic choice, so the action runs only when approved by id; it replaces only the `status` line and refuses when the status changed since planning. To pick another status, set it in the file instead. When the latent drift exists, the plan adds the matching re-derivation (`semantic_inventory_rederive`, or the drop-grounding variant) as a review action that depends on the status action, so approving both (`--approved-action req-status-vocabulary-map-<REQ>,semantic-inventory-rederive-<REQ>`) applies them in order, and approving the re-derivation alone is refused. A status without a suggestion gets a plain review action. When the status keeps the file from compiling, the evidence carries the `extractionError` and the instruction says that `kibi sync` cannot compile the requirement until the status is fixed.
- Repairs the blocking lifecycle findings from authored sources at any schema version. A `close_superseded_requirements` action (automatic, id `close-superseded-requirements`) sets `status: closed` on every superseded requirement that is not closed, replacing only the `status` line. Requirements that supersede each other are never closed automatically: each cycle gets a `review_supersession_cycle` action naming every member and edge, so a person decides which requirement is current. A `source_path_rewrite` action (automatic, id `source-path-rewrite`) repairs every authored `source` field that is redundant or dead; the compiled `source` is always the entity's own file, so nothing Kibi compiles is lost. Its evidence lists rewrites (`{entityId, file, from, to}`): a value that names another knowledge file by its pre-canonical path (`documentation/<lane>/...`, or `<lane>/...` relative to the knowledge root) is pointed at that file under `.kb/<lane>/`, keeping any `#anchor`. It also lists removals (`{entityId, file, from, reason}`): a value that names the entity's own file, in the pre-canonical or `.kb/` spelling, with or without `./` or `#anchor`, compared case-insensitively, is removed with reason `self`, and a dangling value Kibi cannot map is removed with reason `dangling`. A value that names another existing workspace path, an http(s) URL or an existing entity id is provenance and stays. Each edit replaces or removes only the `source` line and must read back with every other frontmatter key unchanged. A value Kibi cannot edit safely (one spanning several lines, for example) gets a `review_source_path_dangling` action for a person instead; that is the only review this repair produces. Both automatic actions re-read their files and refuse to write when the value changed since planning; `migration-sync` depends on them. `kibi migrate --yes` performs the same repairs directly, prints the cycles and the source fields it could not edit as warnings, and `--dry-run` prints the counts it would rewrite and remove.
- Lists the schema 6 items a person must decide as review actions with stable ids: exceptions that exempt a requirement but have no `approved_by` (`review_exception_unapproved`), agent-recorded exception approvals nobody corroborated (`review_exception_approval_self_attested`), one action per predicate named by `rule-key-arguments-missing` (`review_predicate_key_arguments`), one per scenario reported by `scenario-feasibility-unknown` (`review_scenario_feasibility_unknown`), one queue for the agent-authored requirements `agent-requirement-unapproved` lists (`review_agent_requirements_unapproved`), one queue for the symbols `symbol-owner-superseded` lists (`review_symbol_owner_superseded`), one queue for the requirements `requirement-rationale-missing` lists (`review_requirement_rationale_missing`), one action per ADR reported by `adr-unlinked` (`review_adr_unlinked`) or `adr-proposed` (`review_adr_proposed`), and any blocking violation. It also lists, as one review queue (`review_inline_implements_comment`), every `implements REQ-...` comment still in a tracked source file: Kibi no longer reads these comments, so each one whose link still holds needs a `.kb/symbols.yaml` entry, and the comment can then be deleted. The evidence gives each comment's file, line, the ids it names, and `manifestLinked` (the ids a manifest symbol of the same file already implements, for which deleting the comment loses nothing). `kibi migrate` never edits source code.
- When the plan rewrites authored sources, the schema upgrade depends on those rewrites and a `migration-sync` action recompiles the KB, so the check and coverage readback after `--apply-safe` already see the migrated files. `migration-sync` is left out while a requirement still needs a manual inventory fix, because sync would reject it, and when no source is rewritten and the status plan already compiles or resyncs the KB after the schema upgrade, so the plan matches the `kb_status` plan. For the same reason, the status plan's `freshness-resync` and `branch-store-compile` syncs depend on the inventory re-derivations, and are blocked (evidence `blockedBy`) while a `semantic_inventory_review` is open.
- Plans quality actions only from a branch store that has been synced at least once; a never-synced store is reported as an incomplete `quality` domain instead of as one missing-relationship action per authored link.
- Refreshes the kibi-managed sections of this checkout's Git hooks (`post-checkout`, `post-merge`, `post-rewrite`, `pre-commit`) when they differ from the template the running CLI installs, at any schema version, so `kibi doctor` passes "Kibi-managed hook sections" after an upgrade without a `kibi init`. The comparison is by content, not by version string, so a section written by another build of the same version is refreshed too. Only the text between `# BEGIN kibi-managed` and `# END kibi-managed` is rewritten; user-authored lines stay, a hook without a kibi-managed section is never installed, a symlinked hook is left alone with a warning, and nothing is touched where a hook manager owns the hooks or the hooks directory resolves outside the repository. `kibi migrate --yes` prints `Refreshed the kibi-managed sections of <hooks> ...`, and `--dry-run` names them. The plan offers it as the automatic `managed_hook_sections_outdated` action (id `git-hooks-refresh`, category `hooks`), whose evidence lists the hooks and the SHA-256 `templateDigest` of the templates it was planned with; applying it with a CLI whose templates differ is refused, so rerun `kibi migrate` for a current plan
- Idempotent: safe to run if already on the latest version. A second run after a completed migration plans no schema 6 actions, and `kibi migrate --yes` reports that no migration is needed.

- The text preview lists migration actions apart from the quality backlog: review findings `kibi check` and `kb_status` report at any schema version (codes `quality_*`, `coverage_*`, and check reviews such as `review_adr_unlinked`) are counted per code under "Quality backlog (not part of the migration)", and `Migration: complete` means no migration action remains even when the backlog is long. `--backlog` lists each backlog action; `--format json` keeps the complete, unchanged plan.
- After a completed migration, prints how to wire `kibi merge-driver` for `.kb/symbols.yaml` when Git does not route the file to it yet

**Flags:**
- `--dry-run` - Show what would be migrated without making changes
- `--backlog` - In the text preview, list every quality and coverage backlog action instead of counts per code
- `--yes` - Apply migration changes without prompting
- `--format json|table` - Render the structured plan or a concise table. With `--apply-safe`, the table form prints the outcome, one line per action and a summary of the remaining plan; `--format json` prints the full apply result
- `--apply-safe [SHA256]` - Apply only approved deterministic actions of the plan with this hash. The text preview prints the exact `kibi migrate --apply-safe <hash>` command when the plan has ready automatic actions. A plan applies only with its current hash: when the plan changed after it was printed, nothing is applied and the error names the new hash and what changed (actions added, removed or changed state, and whether the KB snapshot, workspace files, branch or config moved)
- `--approved-plan-hash SHA256` - The same hash as a separate flag (`--apply-safe --approved-plan-hash <hash>`); giving two different hashes is an error
- `--approved-action ID` - Explicit action ID (repeatable or comma-separated): an automatic action, or a review action Kibi can execute once approved (`semantic_inventory_rederive_drop_grounding`, `req_status_vocabulary_map`, `req_retired_status_suggest`, `claim_subject_anchor_suggest`, or a `semantic_inventory_rederive` that depends on a status mapping). Without it, `--apply-safe` applies every ready automatic action and no review action. `--approved-action` and `--approved-plan-hash` only apply with `--apply-safe`; given without it, the command applies nothing and exits with code 2

After `--apply-safe`, the table form prints the plan `kibi migrate` builds now
(`Remaining plan <hash>: <status>; actions: N (M migration, K quality
backlog); automatic-ready: R`) and records it like the preview does, so that
hash is one `--apply-safe` accepts. N counts every action of the plan, as the
JSON `summary.actionCount` does; the text preview's `Migration: M action(s)`
line counts only the migration section, and its `Plan status` line gives the
total; when it still has ready automatic actions,
the next `kibi migrate --apply-safe <hash>` command follows.

**Example (predicate vocabulary):**
```bash
kibi migrate --format json > plan.json        # review predicate_schema_alignment actions
kibi migrate --apply-safe --approved-plan-hash "$(jq -r .planHash plan.json)"
```

**Example (schema 5 to 6):**
```bash
kibi migrate --format json > plan.json        # origin backfill, inventory re-derivations, review items
kibi migrate --apply-safe --approved-plan-hash "$(jq -r .planHash plan.json)"
kibi migrate --format json                    # remaining review actions, now including kibi check findings
```

`kibi migrate --yes` performs the same automatic steps without a plan: it
stamps origins, maps the legacy delivery statuses, re-derives the inventories
it can, prints a warning for each requirement that needs a manual fix, and
records `entityOriginBackfill`, `supersededRequirementsClosed`,
`sourcePathsRewritten`, `sourcePathsRemoved` and `legacyStatusesMapped` in
`.kb/migrations/<branch>.json`, with `status: applied` and, as
`preMigrationWarning`, the schema warning the KB showed before the run.
`kibi migrate --dry-run` prints what it would change, including the review
counts below.

Like `--apply-safe` with its `migration-sync` action, `kibi migrate --yes`
then compiles the branch store from the rewritten sources (`Recompiled the
branch store from the migrated sources (kibi sync).`), so the next `kibi
check` and `kibi status` read the migrated KB rather than a stale store. It
skips the sync while a requirement status or inventory would make `kibi sync`
reject the KB, and says to run `kibi sync` once those are fixed; a sync that
fails leaves the migration applied and prints a warning.

From schema 15 or older, `--yes` and `--dry-run` also print the schema 16
review counts (`Schema 16 review: ...`): unmodeled claims that name no subject,
split into those with a suggested subject to approve by id
(`claim_subject_anchor_suggest`) and those a person anchors by hand
(`claim_subject_anchor_review`), subject facts that need a definition
(`subject_definition_review`), subject pairs that read as one or share one
`subject_key` (`subject_duplicate_review`), and subjects that name themselves
or loop through `part_of`, `kind_of` or dotted keys
(`subject_hierarchy_review`). A subject fact with no body at all gets the same
`Definition not stated: ...` note bootstrap writes (the automatic
`subject_definition_not_stated` action in the plan); a body with any text is
never replaced. After the sync, `--yes` runs a plain `kibi check` on the
synced store. When it reports any blocking finding (the rules schemas 15-18
added, such as `claim-subject-missing` or `agent-requirement-unapproved-implemented`,
or any other), the run prints `Schema upgrade applied, but review work
remains: kibi check reports N blocking finding(s) the upgrade does not fix
(...)` with the count per rule and the next steps, instead of `Migration
complete`. N is the count `kibi check` reports.

When work remains that `--yes` does not apply (a requirement status with no
safe mapping, an inventory that needs a manual fix, or a lifecycle item a
person decides), the run does not print `Migration complete`. It prints
`Migration incomplete: N requirement(s) are not compiled, so kb_query,
kb_coverage and kb_upsert do not see them, and M other item(s) need a
decision.`, one line per uncompiled requirement with its file, the extraction
error and the edit that fixes it, and the next command to run. The exit code
stays 0, as for any run that leaves review actions; `kibi status` and
`kibi check` keep reporting the uncompiled files until they compile.

**Notes:**
- Use `kibi status` to check if a migration is pending for your branch.
- Safe application rejects stale hashes, blocked actions, review/operator actions,
  and actions omitted from `--approved-action`.
- Migration is recommended when upgrading `@getkibi/cli` or `@getkibi/mcp` packages.
- Migration refreshes symbol coordinates itself when it rewrites the symbols manifest; run `kibi sync --refresh-symbol-coordinates` only if it warned that the refresh failed or coordinate diagnostics remain.

## `kibi gc`

Garbage collects stale branch knowledge bases.

**Behavior:**
- Lists branch KBs that no longer exist in git
- Quarantines stale stores first; irreversible deletion requires explicit purge
- Keeps quarantined stores restorable during the retention window (30 days by default)
- Safe by default (dry-run mode)

**Flags:**
- `--dry-run` - Only list stale branches (default)
- `--force` - Quarantine stale branches (reversible)
- `--purge` - Permanently purge quarantined stores past retention
- `--retention-days <n>` - Retention window for purge (default: 30)

**Examples:**
```bash
# List stale branches (safe)
kibi gc --dry-run

# Quarantine stale branches
kibi gc --force

# Purge expired quarantined stores
kibi gc --purge --retention-days 30
```

**Notes:**
- Use `--dry-run` first to see what would be deleted
- Stale = an exact or legacy store whose branch is not a local Git head or
  worktree branch; remote-only refs do not keep stores live

## `kibi merge-driver <base> <current> <other>`

Git merge driver for `.kb/symbols.yaml` and `.kb/relationships/*.yaml`. Git
passes the ancestor (`%O`), current (`%A`), and other (`%B`) versions; the
driver merges the record lists by `id` and writes the result to `<current>`.

**Behavior:**
- Keeps records added on either side, applies one-sided edits and deletions,
  and unions relationships and links both sides added to one symbol
- Reproduces the current file byte for byte when the other side changed nothing
- Writes `.kb/symbols.yaml` in the canonical layout when the current file was in it
- On a real conflict (both sides changed the same field differently, an edit
  against a deletion, duplicate ids, or invalid YAML) prints each conflict,
  leaves ordinary conflict markers, and exits 1

**Setup:**
```text
# .gitattributes
.kb/symbols.yaml merge=kibi
.kb/relationships/*.yaml merge=kibi
```
```bash
git config merge.kibi.driver "npm exec --no -- kibi merge-driver %O %A %B"
```

Use `pnpm exec kibi`, `yarn exec kibi` or `bunx --no-install kibi` in place of
`npm exec --no -- kibi` in pnpm, Yarn or Bun repositories; `kibi doctor` and
`kibi migrate` print the command for the lockfile they find.

`.kb/symbol-coordinates.yaml` is never committed, so it never conflicts; the
next sync after the merge rebuilds it. For a CI job that applies this to
open pull requests, see
[GitHub badge + report](github-integration.md#merge-conflicts-in-kibi-manifests).

## `kibi branch`

Lists and manages branch knowledge bases.

**Syntax:**
```bash
kibi branch ensure
kibi branch migrate --from <legacy-branch> --to <active-branch> [--apply --approval-hash <sha256>]
kibi branch recover [--apply]
kibi branch restore --branch <branch> [--apply]
```

**Arguments:**
- `ensure` - Ensure the active branch has a branch-local KB snapshot
- `migrate` - Preview (or, with `--apply`, atomically move) a legacy branch KB into the exact active Git branch namespace
- `recover` - Preview (or, with `--apply`, rebuild) an incomplete or unreadable exact branch store from authored sources while preserving the original bytes
- `restore` - Preview (or, with `--apply`, restore) the newest quarantined store for `--branch` within its retention window: an exact store returns to its exact path, and a legacy literal-named store that `kibi gc` quarantined returns to its legacy path, ready for `kibi branch migrate`

**Flags:**
- `--to <active-branch>` - Explicit exact Git identity receiving a legacy-store migration; it must match the active branch
- `--approval-hash <sha256>` - Required hash copied from the preview; source bytes and identities must still match exactly

**Behavior:**
- Ensures the active git branch has a compiled KB under `.kb/branches/<exact-ref-sha256>/branch.json`
- A missing exact branch store is compiled from the current checkout's tracked sources; no other branch store is copied
- Branch names are never normalized; `master` and `main` are separate namespaces and remote-only refs do not keep stores live
- `migrate` previews by default, stops an attached branch engine before applying, requires the exact target namespace to be absent, and preserves journals/audit/cache files.
- `migrate` is an explicit old/new legacy-literal-path migration. It rejects inferred renames and arbitrary branch-store cloning.
  The old and new identities may be equal when moving a literal store for the current branch into its hashed path.
- `recover` publishes only after a clean rebuild has succeeded, moves the prior store to `.kb/recovery/<branch>/...`, and writes an audit record. It never renames a Git branch.

**Detached HEAD:** when HEAD is detached but its commit is the tip of exactly
one local branch (for example `git checkout <sha>` of a branch tip, or a tool
that detaches before running), Kibi attaches that branch's KB. With zero or
several candidate branches (a CI checkout of a bare SHA, a bisect, a commit two
branches share) Kibi guesses no branch identity:

- Read-only operations (`search`, `query`, `status`, `check`, `coverage`,
  `graph`, and their CLI JSON routes and MCP tools) answer from a read-only
  snapshot compiled from the checkout's tracked sources into
  `.kb/branches/<sha256("kibi-internal/detached-head-snapshot")>`. The snapshot
  is refreshed incrementally before each read, never touches a branch KB, and
  every answer carries a `detached_head_read_only` warning diagnostic naming
  the commit, the branches at HEAD, the store path, and `writes: "refused"`.
- Writes (`upsert`, `delete`, `apply-plan`, `sync`, and other `kb-write` or
  `workspace-write` operations) are refused with the way out: check out a
  branch (`git switch <branch>` or `git switch -c <branch>`) or set
  `KIBI_BRANCH`.

`KIBI_BRANCH` still overrides the Git identity verbatim. `kibi gc` keeps the
snapshot store while HEAD is detached on it and collects it afterwards.

**Examples:**
```bash
# Ensure the current branch has a KB
kibi branch ensure

# Preview then apply a legacy literal-store migration while on the target branch
kibi branch migrate --from old-ref --to feature/target
kibi branch migrate --from old-ref --to feature/target --apply --approval-hash <preview-hash>

# Preview then recover an unreadable store for the active exact branch
kibi branch recover
kibi branch recover --apply
```

## `kibi deps lock|fetch|status`

Manage KB dependencies: other repositories' knowledge bases this project reads,
read-only, at pinned commits. Declare them in `.kb/dependencies.json`:

```json
{
  "version": 1,
  "dependencies": {
    "billing-service": { "git": "git@example.com:acme/billing-service.git", "ref": "v3.2.0" },
    "catalog": { "git": "https://example.com/acme/platform.git", "ref": "main", "directory": "services/catalog" }
  }
}
```

`git` is any URL or path `git` can fetch; `ref` is a tag, branch or commit (the
remote `HEAD` when absent); `directory` names the subdirectory that holds the
Kibi workspace in a monorepo. Names use lowercase letters, digits, `.`, `_`
and `-`. A `git` or `ref` value that starts with `-` or holds a control
character is refused (`DEPENDENCIES_INVALID`), so it cannot reach git as an
option.

A dependency is pinned, not trusted: Kibi reads its `.kb/` sources and nothing
else. The process that serves a dependency does not load the plugins its
`package.json#kibi` names or its `.env.kibi` and `.env` files, and fetches run
with git's `ext` transport disabled.

- `kibi deps lock [names...]` resolves each ref to a commit, fetches it, checks
  that it holds a Kibi KB of schema 6 or newer, and writes
  `.kb/dependencies.lock.json`. Existing pins are kept, so a dependency only
  moves when you name it or pass `--update`. Commit both files.
- `kibi deps fetch` fetches every pinned commit into the shared cache, for CI or
  before going offline. Reads fetch on first use otherwise.
- `kibi deps status` lists each dependency with its pinned commit, KB schema and
  cache state (`not_locked`, `lock_stale`, `not_fetched`, `fetched`); it exits
  1 when a dependency needs `kibi deps lock`.

All three accept `--format json`. They need `git` on `PATH`. Git runs without a
terminal prompt, so private repositories need credentials git already has (SSH
keys, a credential helper or a CI token).

Kibi reads the dependency's committed `.kb/` sources at the pinned commit; the
dependency publishes nothing extra. Pin a tag whose commit already carries the
KB you want to read: `kibi deps lock` checks that `.kb/manifest.json` exists and
names a supported schema, but a KB with no entities yet locks and then answers
every read with nothing. A good default is the release of the dependency your
project actually uses, so the answers describe the code you run.

Read a dependency with `--kb <name>` on `kibi search`, `kibi query`,
`kibi status`, `kibi find-gaps`, `kibi coverage` and `kibi graph`, or with `kb`
in their JSON route input:

```bash
kibi search "how are refunds approved" --kb billing-service
printf '%s\n' '{"query":"refund approval","kb":"billing-service"}' | kibi search --input -
```

The answer comes from the dependency's own KB at the pinned commit, compiled
once into a read-only store inside its cached checkout on the first read (a few
seconds for a large KB; later reads reuse it). The project's own `.kb/`, branch
store, sync, check and hooks never read or write it. Writes are refused: write
commands have no `--kb` option, and their JSON routes reject a `kb` field.
Failures carry a `DEPENDENCY_*` code; the
[error reference](error-reference.md#kb-dependency-errors-dependency_) lists
them with their fixes. The cache lives in `$KIBI_DEPENDENCY_CACHE`, else
`$XDG_CACHE_HOME/kibi/dependencies`, else `~/.cache/kibi/dependencies`, keyed by
repository URL and commit, so projects pinning the same commit share it.

## `kibi skills`

Manage and inspect bundled agent skills. Skills are reusable Markdown guidance packages shipped with Kibi.

**Behavior:**
- Lists available bundled skills
- Loads a skill's manifest and body
- Reads individual resources declared by a skill
- Validates a local skill bundle directory

**Subcommands:**

```bash
kibi skills list [--format json|table]
kibi skills load <id> [--format json|markdown]
kibi skills read <id> <resource> [--format text|json]
kibi skills validate <path> [--format json|table]
```

**Arguments:**
- `list` - Show all bundled skills with ID, name, version, and description
- `load <id>` - Load a skill by its bundled ID. Returns the skill body and manifest.
- `read <id> <resource>` - Read a specific resource file declared in the skill manifest
- `validate <path>` - Validate a local skill bundle directory against the skill schema. The Kibi fields (`id`, `version`, `kibiCompatibility`, `tags`, `resources`) may sit at the top level of the front matter or under `metadata:`, as in the Claude Code and ZCode bundles; a top-level field wins.

**Flags:**
- `--format json|table` - Output format for `list` and `validate` (default: table)
- `--format json|markdown` - Output format for `load` (default: markdown)
- `--format text|json` - Output format for `read` (default: text)

**Examples:**
```bash
# List all bundled skills
kibi skills list

# Load the canonical usage skill as markdown
kibi skills load kibi-usage --format markdown

# Read a specific resource from a skill
kibi skills read kibi-usage resources/fact-lanes.md --format text
```

**Notes:**
- Skills are bundled with Kibi. Remote installation, marketplace, and script execution are not supported in v1.
- OpenCode is an adapter for skill discovery, not the source of truth. The bundled skill set is authoritative.
- Generic MCP/CLI agents should start with [generic-agent onboarding](generic-agent-onboarding.md) and load `kibi-usage`. Do not copy a long prompt as a substitute for skill discovery.
- The JSON routes `skills-list`, `skills-load`, `skills-read`, and the consolidated `skill` route (`{"action":"list"|"load"|"read", ...}`) back the MCP `kb_skills` tool.

## Environment files

Before a command runs, the CLI and the MCP server load the same env files.
Non-empty process variables win; then the project file `<workspace>/.env.kibi`
(or the file `KIBI_ENV_FILE` names), then the user file
`~/.config/kibi/env` (`$XDG_CONFIG_HOME/kibi/env`), then the legacy
`<workspace>/.env`, which only fills gaps. Blank values count as unset.

The project and legacy files are workspace files: a cloned repository controls
them. They may set provider secrets (any key outside the `KIBI_` namespace,
such as `TYPESAFE_API_KEY`) and provider settings (`KIBI_JEV_*`). Kibi ignores
every other key there:

- any other `KIBI_*` key, including executable and module paths
  (`KIBI_NODE_PATH`, `KIBI_SWIPL`, `KIBI_KB_PL_PATH`, `KIBI_<MODULE>_PATH`),
  runtime and log locations (`KIBI_RUNTIME_DIR`, diagnostic log paths),
  `KIBI_ENV_FILE`, workspace and branch selection (`KIBI_WORKSPACE`,
  `KIBI_PROJECT_ROOT`, `KIBI_ROOT`, `KIBI_BRANCH`, `KIBI_KB_DEPENDENCY`), proof
  commands (`KIBI_PROOF_*`) and safety switches such as
  `KIBI_CONFIRM_FIRM_EDITS`;
- process variables: `PATH`, `HOME`, `USERPROFILE`, `TMPDIR`, `TMP`, `TEMP`,
  `SHELL`, `SWI_HOME_DIR`, `BASH_ENV`, `EDITOR` and the like, and the families
  `NODE_*`, `NPM_CONFIG_*`, `BUN_*`, `LD_*`, `DYLD_*`, `GIT_*`, `SSH_*`,
  `XDG_*`, `PYTHON*`, `SWIPL*`, `SSL_CERT_*`, `MALLOC_*` and the proxy
  variables (matched in any letter case).

Each command prints the ignored key names once on stderr, never their values.
Set those keys in the process environment or in the user file, which Kibi
applies unfiltered. The policy is `isWorkspaceEnvKeyAllowed` in
`packages/cli/src/env/workspace-env-policy.ts`.

## Workspace selection

The CLI runs in the current directory. The MCP server answers from the
workspace it started in and can route single calls elsewhere through
`workspaceRoot` (see the [MCP reference](mcp-reference.md#workspace-routing)).
These environment variables decide which workspace that is:

| Variable | Effect |
| --- | --- |
| `KIBI_WORKSPACE`, `KIBI_PROJECT_ROOT`, `KIBI_ROOT` | Pin the workspace. The CLI and MCP server use it instead of the working directory, and a pinned MCP server does not route calls to other workspaces. |
| `KIBI_MCP_ATTACH_ROOT` | Set by host launchers (Claude Code, Codex, Cursor, ZCode plugins) to the session's workspace; the launcher starts the MCP server there. It does not pin: per-call `workspaceRoot` routing to worktrees stays enabled. An operator-set `KIBI_WORKSPACE` still passes through and pins. |

A detached HEAD whose commit is the tip of exactly one local branch attaches
that branch's KB. Any other detached HEAD serves reads from a read-only
snapshot of the checkout and refuses writes; see [`kibi branch`](#kibi-branch).

## Engine read limits

All CLI and MCP clients of a workspace branch share one engine process with a
single Prolog queue. A read can be bounded so a runaway query cannot hold that
queue:

| Variable | Effect |
| --- | --- |
| `KIBI_PROLOG_TIMEOUT_MS` | Hard per-query timeout, in milliseconds, for Prolog queries across the CLI, engine daemon, and MCP server (default `120000`). Raise this for very large KBs on contended CI runners. |
| `KIBI_ENGINE_READ_TIME_LIMIT_MS` | Wall-clock budget, in milliseconds, for each read-only engine request (capped at 5 s below `KIBI_PROLOG_TIMEOUT_MS`, 115000 by default). |
| `KIBI_ENGINE_READ_INFERENCE_LIMIT` | Logical-inference budget for each read-only engine request. |

Both are unset by default (reads are unbounded, as before). Write requests,
module loads, and `kibi sync` compilation are never bounded. The read-only
queries a write operation such as `kibi upsert` runs before it writes are
reads, so a write can fail with `QUERY_LIMIT_EXCEEDED` before anything is
written. A read that reaches its
limit is stopped inside Prolog and fails with error code
`QUERY_LIMIT_EXCEEDED`; the envelope's `error.details.limitExceeded` is
`{ "kind": "time" | "inferences", "limit": <n> }`. It is never reported as an
empty or partial answer.

## Staged Symbol Traceability

`kibi check-generated --staged` compares the staged `.kb/symbols.yaml` bytes
with the canonical layout a refresh writes, computed from the exact Git index,
and fails when `.kb/symbol-coordinates.yaml` is in the index: coordinates are
derived locally by every sync and never committed (schema 13; `kibi migrate`
untracks the file). It also fails if the index changes while it runs. The
command does not alter the index or working tree. Run
`kibi sync --refresh-symbol-coordinates`, review the diff, then stage only the
intended hunks (`git add -p`) before retrying. CI runs the full check before
`prove --all`. The installed pre-commit hook uses `--changed-only` to skip the
check when the staged change does not touch the symbol manifest.
An initialized repository with no symbols has no coordinate artifact to
refresh, so its first commit is allowed without that file.

The `kibi check --staged` command inventories every staged path and enforces traceability on code before commit.

**Purpose:**
Every new or modified code symbol (function, class, method, accessor, behavioral class property, or module) must be explicitly linked to at least one requirement before it can be committed. This prevents "orphan" code from being merged and catches edits hidden behind broad class/module links when a narrower changed anchor exists.

**How to link a symbol:**
Model the code as a symbol in the manifest (`.kb/symbols.yaml`, written through `kb_upsert` or `kibi upsert`): `implements` to the requirement it implements for production code, or `executable_for` to a `TEST-*` entity for executable test code. Use `covered_by` to link symbols to the tests that exercise them. The canonical traceability chain is `REQ-<area>-<behavior>` → `SCEN-<area>-<behavior>` → `TEST-<area>-<behavior>`. This satisfies the staged check without modifying source code. Physical symbol coordinates are derived separately into `.kb/symbol-coordinates.yaml` and refreshed via `kibi sync --refresh-symbol-coordinates` when code changes.

Source comments are not a link: an inline `// implements REQ-<area>-<behavior>` comment is ignored by every check, and only the symbol manifest counts. `kibi migrate` reports comments left from older versions as `review_inline_implements_comment` actions.

**How to use:**
```bash
# Check staged files for traceability coverage
kibi check --staged
```

This command reads blob content from the Git index rather than the working tree. It reports any new or modified TypeScript/JavaScript symbols that do not have requirement links in the symbol manifest. It also reports `symbol-coverage` for changed symbols (the full-check rule), stale symbol-coordinate evidence and `symbol_granularity_violation` when a changed behavioral member such as `UploadPageComponent.processingProgressLabel` is covered only by a coarse class/module relationship without an audited `granularity_reason`. If violations are found and this is run as a pre-commit hook, the commit will be blocked.

Readable UTF-8 files outside the TypeScript/JavaScript and Kibi metadata lanes receive advisory file-level checks. This includes Python, shell scripts, YAML and Compose files, Dockerfiles, Markdown, JSON, and other text formats. Kibi resolves ownership only from real source-linked symbol entities and typed `implements` relationships in committed knowledge plus the staged KB changes. Unstaged KB edits and unrelated staged entities do not satisfy the advisory check. Files under `.kb/` (the schema, manifest and entity files Kibi writes) need no requirement ownership.

With a configured source analyzer (such as `@getkibi/plugin-treesitter`), a changed line belongs to the innermost declaration that contains it: an edit inside a method changes the method, not its class, and the class counts as changed only when a line of its own (its header, a field) changes. When the analysis is partial (a C/C++ `#include`, a Bash `source`, a PHP `require_once`, a Python decorator), the declarations the analyzer placed are still checked like fully analyzed ones; a staged line inside a gap and outside every placed declaration does not fail the check but is named for a file-level review. A result capped at the analyzer's symbol or diagnostic limit places no declaration, so its touched gaps are all reviewed at file level. Failed analysis, syntax errors and timeouts still fail the check.

The text and JSON output include the complete path inventory, counts by analysis depth, and an explicit reason for skipped content. “No staged files found” is reserved for an empty Git index. Binary blobs, non-UTF-8 text, symlinks, and submodules are reported but do not block the commit.

The staged CLI gate does not prove that linked prose still matches the source edit. Use an impact-enabled `kb_check` through MCP or CLI JSON mode while editing to get `symbol_semantic_review_needed` guidance and inspect linked requirements/scenarios/tests before deciding whether to update KB entities.

Quality diagnostics may also appear during full or staged checks. They are designed to surface auditability problems automatically without creating a new command agents must remember: broad requirement reviews, multi-requirement symbol fanout, mixed-purpose class/component reviews, duplicate symbol-coordinate reviews, status misuse, strict-fact modeling gaps, and coverage-depth labels are review signals unless explicitly marked blocking.

**Scope Note**: Staged symbol checks handle explicitly modeled symbols and extracted TypeScript/JavaScript anchors, including exported class methods, accessors, and behavior-bearing class properties. Other readable text currently receives file-level analysis. Automatic extraction of framework-specific `test()` or `it()` callbacks is not currently supported.

**Analysis depth:**
- Symbol-level: TypeScript and JavaScript (`.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs`, `.cjs`)
- Metadata: Kibi entity Markdown, symbol manifests, coordinate manifests, relationship shards, and `.kb/manifest.json`
- Advisory file-level: all other readable UTF-8 files
- Explicitly skipped: binary blobs, unsupported encodings, symlinks, and submodules

**CLI Flags for staged checking:**
- `--staged` - Only check staged files
- `--min-links <N>` - Minimum requirement links per symbol (default: 1)
- `--kb-path <path>` - Path to KB directory
- `--rules <rule1,rule2>` - Specific rules to run
- `--dry-run` - Show what would be blocked without blocking commit

**See also:**
- [Troubleshooting](troubleshooting.md) - Hook repair and remediation
- [AGENTS.md](../AGENTS.md) - Agent-specific workflows

---

## `kibi derive-test-plan <entityId>` (alias: `kibi testgen`)

Derives a test plan (`kibi.test-plan.v1`) for a requirement or ADR from its typed claims. It reads the knowledge base and writes nothing.

```bash
kibi testgen REQ-retry-limit --lang typescript --uncovered-only --json
```

**Options:**
- `--lang <language>` — template language: `typescript` (`bun:test`), `python` (`pytest`), `rust` (`cargo test`) or `prolog` (`plunit`); default `typescript`
- `--limit <n>` — obligations per page, 1 to 200 (default `12`)
- `--offset <n>` — obligation offset (default `0`)
- `--uncovered-only` — page only the uncovered obligations
- `--json` — print the whole plan

The plan holds `obligations`, `summary`, `pagination`, `forbiddenMockSymbols` (the symbols linked by `implements`, or `constrained_by` for an ADR, which tests must run rather than mock), `upsertSpecs`, `activationSpecs`, `skippedObligations` and `template`.

To use it:

1. Apply `upsertSpecs` one by one, in order, with `kibi upsert` / `kb_upsert`. They create a draft test, the facts each scenario assumes and draft scenarios. Each drafted scenario and test has a body naming the requirement, obligation and facts it comes from.
2. Where an assumed fact holds `<a value outside the set>`, replace it with a real value the set does not list.
3. Save `template.content` and replace each failing body with a check that runs the real code.
4. Once the test passes, apply `activationSpecs`, in order. They set the scenarios and the test to `active` and link the scenarios from the requirement or ADR.

`kb_upsert` can warn, on an assumed property fact, that a requirement should be updated to its value. An assumed fact states a situation, not a rule, so that warning does not apply to it.

Drafts do not count as coverage, and are not linked until step 4: every scenario linked with `specified_by` counts in the entity's proof, a draft included, so a link without a passing receipt can lower its evidence level and make `kibi check` report `evidence-floor`. After step 4, run `kibi prove` for the test.

A scenario is drafted as `success` only when no fact refuses its values. A value that another fact or rule of the same requirement or ADR refuses is drafted as `rejection`. An obligation has no outcome when the facts contradict each other, when a fact that would refuse the value applies only at certain times, or when another current requirement refuses it. A rule witness has no outcome when another rule of the same action predicts the opposite under its facts, since Kibi states no priority between rules (see [the proof ladder](proof-ladder.md#multi-dimensional-test-obligations)). Those, the obligations no fact can state, and those whose facts were not found within the search limit, are listed in `skippedObligations` with the reason, for a person to decide.

The JSON form, and the MCP tool, is `kb_model` with `mode: "test-plan"`:

```bash
printf '%s\n' '{"mode":"test-plan","entityId":"REQ-retry-limit"}' | kibi model --input -
```

---

*For detailed system architecture, see [architecture.md](architecture.md)*
*For entity and relationship schemas, see [entity-schema.md](entity-schema.md)*
*For MCP server reference, see [mcp-reference.md](mcp-reference.md)*
