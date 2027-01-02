# Agent Guidelines for Kibi

Repo-specific rules for agents working on Kibi. Tool schemas, workflows and modeling detail live elsewhere (see Quick References); this file only states policy.

## Product Mission

Kibi is an **opinionated requirements framework for AI coding agents that enforces intent**, not a human-maintained requirements database or passive retrieval memory.

- Humans state intent and resolve genuine ambiguity; agents translate it into branch-local requirements, scenarios, tests, semantic facts and code-symbol links.
- Symbols need requirement ownership, requirements need clause-complete semantics and scenarios, scenarios need tests, and proof-bearing tests need fresh end-to-end evidence for the current code snapshot.
- LLMs interpret and author; typed representations and Prolog check schema, coherence, contradictions, traceability and proof deterministically.
- Prolog proves only what has been encoded. Ambiguity, ontology gaps, incomplete grounding and stale evidence stay explicit; they are never treated as proof.

Public shorthand: **Requirements your agent maintains, backed by fresh tests. Break one, and the commit fails.**

## Source of Truth

1. The operation specs' `businessInputSchema` (which the CLI JSON route and MCP both validate against) and the CLI JSON result contracts define the executable contract. MCP `inputSchema` advertises the same contract, with large proof fields shown as one-line stubs.
2. Bundled Kibi skills (start with `kibi-usage`) define agent workflows.
3. Reference docs (`docs/mcp-reference.md`, `docs/entity-schema.md`) explain them to humans.
4. This file holds repo-specific policy. If it disagrees with a schema, follow the schema and fix this file.

Skill text is guidance, never permission to bypass schemas, approvals or mutation safeguards.

## Using Kibi

- Select the interface by capability: visible MCP `kb_*` tools first; otherwise the trusted project-local CLI JSON routes (`printf '%s\n' '{...}' | npx --no-install kibi <route> --input -`); if neither is available, stop and tell the operator. Never infer MCP availability from config files.
- Load workflow guidance with `kb_skills` (`action: "list"` / `"load"`; CLI: `kibi skills-list`, `kibi skills-load`).
- Do **not** read or edit `.kb/` files directly. Go through Kibi operations.
- CLI-only operations (sync, refresh) may be run when needed for validation or freshness.
- Infrastructure setup or repair beyond `kibi init` / `/kibi-bootstrap` is for the operator.

### Workflow

- **Discover:** `kb_search` first, then `kb_query` for exact `id`/`type`/`sourceFile`/`tags`. Use `kb_status` when freshness matters; `kb_find_gaps`, `kb_coverage`, `kb_graph` for analysis.
- **Mutate:** query before mutate, create endpoints before linking, run `kb_upsert` sequentially in small batches, use `kb_delete` only for intentional removals.
- **Validate:** targeted `kb_check` while iterating, a final `kb_check` before completion. Do not hand off until `kibi status` reports a clean, fresh KB; resolve the cause rather than noting it as a caveat.

Graph coverage is useful for discovery but is **not semantic proof**.

## Modeling Rules

- Canonical entity types: `req`, `scenario`, `test`, `adr`, `flag`, `event`, `symbol`, `fact`.
- Traceability chain: `REQ-* -> SCEN-* -> TEST-*`. Prefer typed relationships (`specified_by`, `verified_by`, `validates`, `implements`, `covered_by`, `executable_for`); plain `links` import only as `relates_to`.
- `restates` (req -> req) when two current requirements intentionally ground the same term; `supersedes` when one replaces the other. Requirement semantics evolve append-only via `supersedes`.

### Naming (no numbering)

- `<TYPE>-<area>-<behavior>` in kebab-case (`REQ-cli-gc`, `SCEN-mcp-search-discovery`, `ADR-capability-plugins-v1`). The filename stem equals the `id`.
- Never pick "the next number"; parallel branches collide. `kb_search` the area first and update or supersede an existing entity instead of duplicating it (`-v2` only for a direct superseding replacement). A collision with another branch usually means duplicated work: reconcile, don't rename.
- `subject_key` is dotted `component.aspect[.sub]` in lowercase snake segments, never derived from a requirement ID.
- Legacy numbered entities (`REQ-001`…) are grandfathered and must not be renamed.

### Choosing flag vs fact

- `flag` = runtime/config gate.
- `fact` with `fact_kind: observation` or `meta` = bug, workaround and incident notes (non-blocking lane).
- Never create a `flag` for a bug or workaround without an actual gate. When both exist, use the paired model: `flag` for the gate, `fact` for the issue evidence.

### Semantic facts

- Contradiction-checked requirements link to a `fact_kind: subject` via `constrains` and a `fact_kind: property_value` via `requires_property`. Typed fact fields are snake_case only.
- For domain claims, call `kb_model` with `mode: "predicates"` (CLI: `kibi suggest-predicates`) before writing prose and prefer the returned `fact_kind: predicate` plan linked via `requires_predicate`. Reuse `predicate_schema` `argument_constants` instead of minting atoms. If no predicate fits, use an `observation` tagged `review:ontology-gap`.
- Field examples and recovery guidance: `docs/modeling-cheatsheet.md`, `docs/error-reference.md`.

## Symbol Traceability

- New or modified symbols must trace to at least one requirement through their `.kb/symbols.yaml` entry: `implements` for production code, `executable_for` for test/e2e code. Code comments are never a traceability link; do not add `// implements` comments.
- `.kb/symbol-coordinates.yaml` is a gitignored cache that every `kibi sync` derives; never commit it. Commit `.kb/symbols.yaml` changes (new, renamed or removed logical symbols) with the code.

## Before you open a PR

- **Claims ledger.** List each sentence of your changeset with the test that fails without it, run through the CLI JSON or MCP route. A test of an inner function does not count. Link each equivalence, refusal, universality and removal sentence with `<!-- test: path::test title -->` after it; the pre-commit hook, `release:check` and CI fail on one without a test, and on two changesets that contradict each other (CONTRIBUTING.md, "Changeset claims").
- **"No behaviour change" needs a comparison you did not build.** Compare against the last release on inputs you did not write. Kibi's own KB is not enough: it follows Kibi's naming conventions. The `ci-differential` job does this on the hunt corpus (CONTRIBUTING.md, "Hunt corpus"); declare an intended difference with `<!-- differential: scenario-id -->` in the changeset, and add a scenario for the bug you fix.
- **A new operation, tool, host or mode has siblings.** `kb_search` for every requirement on the same subject and grep for every list that names its siblings (tool catalogs, host hooks, docs, fixtures). Each one gets a test or a stated reason.
- **Run your own output.** After a write, run `kibi check`. Send back every retry or corrected input you print. Execute every command you tell the user to run.
- **Vary your fixtures away from this repository's habits.** Use a file name stem that differs from the id, Kibi in a member folder, absolute and backslash paths, deletions as well as edits, no `LANG`/`LC_ALL`, and a peer that does not answer.
- **Write the test from the requirement's condition first, both sides of it,** before you read the code path. If a test asserts behaviour outside the requirement's condition, stop and ask.
- **Host work says which hosts were run and which were only traced,** and is checked against the host's SDK types or documented events.
- **Never commit code ahead of its record.** Make sure the Git hooks are installed in your clone before you write code.

## README and Landing Page

Any meaningful change must update `README.md` and the docs-site landing page (`landingContent` in `docs-site/theme.ts`, plus the `docs-site/content/` pages it links to) in the same PR.

- Meaningful means anything a user or evaluator would notice: a new, changed or removed feature, command, MCP tool, option, default, install step, supported platform or agent host, or a change to what Kibi claims to do.
- Internal refactors, tests, CI and tooling changes don't need it. Say "README/landing: no impact" in the PR description when you skip it, so reviewers see the call was made.
- Keep both accurate rather than promotional: no claims the code doesn't back.

## Releases (npm packages)

Applies to publishable packages (`@getkibi/core`, `@getkibi/cli`, `@getkibi/mcp`, `@getkibi/opencode`, `@getkibi/codex`, `@getkibi/cursor`, `@getkibi/pi`, `@getkibi/dsh`, and the other `packages/*` published to npm).

- Add a changeset in the same work. Its body opens with a marker line, `<!-- release: <category>[, highlight] -->`; changeset front matter takes only package bumps, so release metadata lives in the body. Categories: `new`, `performance`, `behaviour` (anything that can refuse something that used to pass, changes a default, or needs `kibi migrate` / `kibi init` again), `fix`, and `internal` (refactors, build, test or docs-only changes that still bump a package). Add `highlight` to put the entry in the notes' Highlights section.
- The first paragraph after the marker is the release-notes entry. It opens with a bold title ending in a period, then one or two sentences on what the user notices and what to do, such as `**Smaller search answers.** \`kb_search\` summary answers are 22 to 35% smaller (benchmark, 27 runs).` A `performance` entry states at least one measured number in that paragraph, with what it was measured on. The rest of the body is the technical summary. One changeset is one entry: a pull request with several user-visible items adds several changesets. `bun run release:check` rejects a changeset without a valid marker and entry; `bun run release:notes` prints the draft notes from the pending changesets.
- Use Conventional Commits. Never `npm publish` manually.
- **Release order: freeze, bug hunt, fix, version, master.** A release starts by freezing `develop` (no PRs board the merge train except release work), then one bug-hunt round on `develop`, then every finding is fixed on `develop`, then the version-packages PR, and `master` moves to that version commit right after it merges. Versioning is the last step before `master`; nothing lands between the version PR and `master`.
- **Announce the freeze in `.github/release-freeze.json`.** Start a release with a pull request labelled `release-fix` that adds `{ "freezeAt": "<ISO time>", "until": "<ISO time>" }` (the planned freeze start and the planned end of the release). The merge train reads it from `develop`: from 24 hours before `freezeAt` until `until` it does not board feature pull requests, and it says on each one when it can board. Release work still boards: a pull request labelled `release-fix` (findings fixed during the hunt), the `chore(release): version packages for YYYY.M.N` pull request and the receipt refresh. Extend `until` with a `release-fix` pull request if the release runs long, and delete the file once `master` moved (an expired file holds nothing).
- **Every pull request carries one fresh-context review before it boards, and stays under the size limit.** The review is a comment from a repository owner, member or collaborator whose first line is `Kibi review: pass <head sha>`, written with the method in `docs/reviewer-brief.md`; a review of an earlier head holds only through merges of `develop` and receipt refreshes. A pull request over 2,500 changed lines or 100 files (not counting `.kb/`, lockfiles, generated bundles and skill mirrors, changelogs and `releases/`) is split, or carries the `size-override` label when it cannot be. The train comments on a held pull request and boards it when the hold clears.
- **Only the release PR changes versions.** Feature and fix PRs never run `bun run version-packages` and never change `packages/core/release.json`, `releases/history.json` or package versions, even for a package rename; they add changesets. The release PR is titled `chore(release): version packages for YYYY.M.N`.
- **`bun run version-packages` runs on `develop`, in the release PR only; never merge `master` back into `develop`.** It assigns the Kibi release version (`YYYY.M.N`), patch-bumps `@getkibi/core` when nothing else does, and rewrites `packages/core/release.json` and `releases/history.json`. Never edit package versions or those files by hand; `bun run release:check` fails on drift.
- **An unpublished release keeps its number.** `version-packages` reuses the release in `release.json` when its `kibi@YYYY.M.N` tag does not exist (run `git fetch --tags` first), and assigns the next number only after a release was published. A published release is never re-cut.
- **Master only ever points at a `develop` commit.** Never push, merge or open a pull request straight into `master`, hotfixes included: a fix lands on `develop` (and may be released on its own with the same order), then `master` moves to that `develop` commit. `master` never carries a commit `develop` lacks, so it stays an ancestor of `develop`.
- After `bun run version-packages`, run `bun run release:refresh` before committing (refreshes `bun.lock` and verifies `--frozen-lockfile`, formats `packages/*/package.json`, rebuilds `plugin-treesitter` and `plugin-search-hints` and runs `verify-assets.mjs --write`, runs `qualify-source-analyzers.mjs --write`, `bun run build`, `kibi sync --refresh-symbol-coordinates`, and `bun run release:check`).
- Compatibility work keys off the compatibility versions in the release manifest (KB schema, operation protocol, plugin API), not package versions.
- **Release notes advertise the release.** The version-packages release PR and the `kibi@YYYY.M.N` GitHub release describe what a user gets in plain language, not a package table or a copy of the changesets. `bun run version-packages` writes a draft to `releases/notes/YYYY.M.N.md` from the pending changesets (Highlights, New, Performance, Behaviour changes, Fixes, and one closing line for internal changes); the release PR starts from that file and edits it, and the GitHub release body is that file followed by the package table. Group by "New", "Performance" (with the measured numbers), "Behaviour changes" (anything that can refuse something that used to pass, or needs `kibi migrate` / `kibi init` again), and "Fixes". Write one or two sentences per item about what the user notices and what to do. Fold internal refactors and test-only changes into one line at the end. Mention every new or renamed command, option, check rule and default. Keep it accurate: no claim the code doesn't back.
- After version or wiring changes used for dogfooding, run `bun run build` (and `bun run sync:cursor-dogfood` for Cursor).

## Quality Bar

- **Architecture first, no half-measures.** Always strive for the cleanest, best long-term architecture — never settle for half-measures, workarounds, or cutting corners. When the clean solution is broader or challenges an earlier assumption, say so and build it properly.
- **Pre-existing issues are yours.** Never hand off past broken tests, validation failures, stale KB state or diagnostics, even if they predate your change, unless the user explicitly narrows scope.
- **Tests:** assert observable behavior, not lines. Don't add coverage-only files or refactor production code just to cover it; consolidate existing `*.coverage.test.ts` files when you touch their code. Restore mocks, isolate filesystem effects and reset global state; verify both isolated and full-suite runs.
- **Every host:** each feature must work in every agent host Kibi supports (Antigravity, Claude Code, Codex, Cursor, DeepSeek Harness, Factory Droid through the Claude Code plugin, Kilo Code through the OpenCode plugin, Mistral Vibe, OpenClaw, OpenCode, Pi, ZCode, and GitHub Copilot, Kiro and other Agent Plugins 1.1 clients through the portable Agent Plugin) and in a setup with no agent host (plain CLI, any MCP client, CI). A feature built through one host's hook, plugin or environment variable needs the equivalent for the others and a fallback for the hostless setup, or the PR must say why a host cannot have it.
- **Upgrades:** a change to `kibi migrate`, `kibi sync`'s refusals, the storage layout or the sync cache is checked against the upgrade corpus (`CONTRIBUTING.md`, "Upgrade corpus"). After a release, run `bun scripts/build-kb-corpus.ts <version>` and commit the file it writes.
- **Proof:** run `bun run proof:prepush` on the clean, committed branch after refreshing Kibi. For changes to proof contracts, coverage links or proof tooling, also run `bun run proof:replay`. Passing tests alone do not establish the proof baseline.
- **Gates measure, they are not targets.** When a CI gate fails, fix what it measures. Never make it pass by lowering a threshold, editing or padding a gold or eval set, adding a new corpus version, adding baseline or allowlist entries, or recording approvals or waivers. A change to a gate's inputs (gold files, thresholds, baselines, the workflow step that runs it) needs the maintainer's explicit approval, quoted in the PR; without it, stop and report the numbers. Eval questions cover Kibi's behaviour and must not single out one agent host.
- **Internal telemetry:** agents working on Kibi run with `KIBI_TELEMETRY_INTERNAL=1` in every process that runs Kibi (shell, MCP server, hooks), so their anonymous telemetry is marked internal and kept out of usage figures. The repository's harness configs and checkout MCP templates set it (Claude Code dogfood enables `.mcp.dev.json` at local scope; root `.mcp.json` is the public consumer config). Export it in any other shell, harness or benchmark run.
- **Post-merge smoke verification (FenceBench):** after significant or cross-cutting changes merge to `develop`, run a fast, limited-scope FenceBench bughunt/smoke session (single `kibi` arm, 1–3 arcs, `--attempts 1`, `--effort low`, with `KIBI_TELEMETRY_INTERNAL=1`) to verify end-to-end agent behaviour. Always isolate verification output via `FENCEBENCH_RUNS_DIR` (e.g. a `/tmp/fencebench-verify-*` directory), never write verification runs into FenceBench's `runs/` or `results/` directories, and never mix verification smoke runs with benchmark metrics or reports.
- **Clean tree:** delete session artifacts (`.playwright-mcp/`, ad hoc logs, scratch files) and review `git status` before staging; avoid `git add -A`.

## Quick References

`docs/mcp-reference.md` · `docs/entity-schema.md` · `docs/modeling-cheatsheet.md` · `docs/error-reference.md` · `docs/inference-rules.md` · `docs/cli-reference.md` · `docs/generic-agent-onboarding.md` · `docs/mutation-testing.md` · `CONTRIBUTING.md`
