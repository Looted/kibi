# kibi-antigravity

## 0.3.0

### Minor Changes

- 1abb284: A firm requirement that the code already contradicts can now be recorded as in doubt, so it is no longer cited as support for a change:

  - `kb_review_firm_edit` takes a `contradicted` verdict (with `statementVersion` and a note on what the code does) when the code before the edit already says something other than a current firm requirement. It is stored under `.kb/code-contradictions/`, apart from the firm-edit receipts.
  - While it is open, `kb_search` leads the requirement's card with the doubt, hooks in every harness label the requirement as contradicted, the firm-edit note shows the recorded note beside the statement, and `keeps` is refused for it.
  - `kibi check --staged` reports `firm_requirement_contradicted` and `kb_check` reports the new `firm-requirement-contradicted` rule, both blocking, until the person decides: supersede or restate the requirement with their words, or record a `holds` verdict with their words in `requestQuote`.
  - The firm-edit note, the commit gate's `firm_edit_unreviewed` suggestion and the `kibi-decisions` skill now separate the two cases: `changes` when the edit makes the statement false, `contradicted` when the code already did.

- ae0494f: A `keeps` firm-edit receipt now attests the requirement's whole current statement, not just the edit:

  - Firm-edit notes in every harness quote the full current statement of each firm requirement they name (up to four), with a short statement version, and say that `keeps` means the code after the edit does everything the statement says. When the edit makes any part false, the verdict is `changes`: name the part to the person and propose superseding the requirement.
  - `kb_review_firm_edit` refuses a `keeps` review unless it carries `statementVersion`, the version of the requirement's current statement. The refusal quotes each such statement with its version, so one retry is enough on any host or from the CLI. A `changes` review needs no version.
  - The commit gate's `firm_edit_unreviewed` and `firm_edit_breaks_rule` findings show the statement's version and ask for it in the review input.

- 41583d4: Fewer wasted round trips when an agent works on code a firm requirement governs:

  - Firm-edit notes in every harness now end with the exact `kb_review_firm_edit` input for the touched symbols (requirement, file, symbol), leaving the verdict and the note for the agent.
  - `kb_review_firm_edit` now returns the commit gate's verdict on the reviewed files with the new receipts (`check`, or `checkError` when the gate cannot run), and every harness's hooks count that call as the impact check of those files, so no separate `kb_check` is asked for.
  - `kb_upsert` and `kb_validate_upsert` now report every schema error of an entity or relationship in one rejection instead of one per call, leaving out errors that only repeat another.

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- e108b93: A firm requirement is now put in doubt only by a commit whose changed code lines (not comments) share a term with its statement, so a change to one field of a shared symbol no longer casts doubt on the requirements about its other fields, and repositories without Conventional Commits no longer see every commit count. The doubt names the changed lines. When a firm requirement under review is in doubt, the firm-edit review on every host and the Vibe pre-edit hold now lead with the doubt and say that the verdict is `contradicted`, not `keeps`, when the code before the edit already says otherwise, even if the edit agrees with the record. A `kb_upsert` that writes a pair review against a requirement in doubt now says so and asks the writer to show the person the doubt before they approve the verdict. The Vibe prompt hook no longer searches the KB for each prompt, as no other host does; it keeps the rule note, and requirements reach the agent next to the code.

  Technical summary: `code-drift` reads each candidate commit's patch (`git log -L` with the patch, or `-p --unified=0`), keeps added and removed code lines that are not comment-only, and counts the commit only when a line shares a term (`termsOf`) with the requirement's statement; `CodeChange.lines` carries the first changed lines. `firmStatementLines` and `firmEditBeforeReason` lead with a requirement in doubt. `pairReviewDoubtWarnings` adds the `pair-review-partner-in-doubt` note to `kb_upsert`. `kibi-prompt-context.mjs` emits only the rule note.

- 664c28b: A firm requirement whose code changed in Git after the change it records is now shown in doubt wherever Kibi shows it: in `kb_search`, in the requirement rows the hooks add when code is read or edited, and in the firm-edit review. Kibi names the newest such commit and any changeset it touched, so an agent checks the code before citing an outdated decision as support. A person's `holds` verdict, recorded after that commit, clears it. In Mistral Vibe, Kibi now holds the first edit of a firm requirement's code before it lands, as the other hosts ask before such an edit. The Vibe prompt hook also shows the in-doubt reason on its search hits.

  Technical summary: `kibi-agent-core` adds `code-drift` (`codeChangedAfterRecord`, `describeCodeChange`), `linkedCodeOf` in the knowledge index and `EntitySummary.codeChanged`. A requirement is anchored on the pull request or commit its origin cites, else on the commit that added it. Commits whose Conventional Commits type is chore, style, refactor, ci, build, docs or test are ignored, and the symbol's line range is followed with `git log -L` when its coordinates are known. `describeEntity`, the firm-edit statement lines and `kb_search` cards and notes show the doubt. `kibi-vibe` adds the `kibi-firm-edit` `pre_tool` hook (`firmEditBeforeReason`): it denies the edit with the requirement, its statement and the review input until a `keeps` receipt recorded after the denial covers the same edit, and it is off with `KIBI_CONFIRM_FIRM_EDITS=0`. The host plugins' hook bundles are rebuilt.

- 5a784c4: Kibi now describes itself everywhere the way the landing page does: a requirements framework for AI coding agents. The documentation's opening page, the README and package READMEs, the npm package descriptions, the MCP server description, and the Codex, Antigravity, Cursor and Mistral Vibe plugin listings no longer call it an "agent-native requirements compiler" or a "queryable knowledge base".

## 0.2.0

### Minor Changes

- d8247ff: Kibi now ships an optional Google Antigravity plugin (`packages/antigravity`, `name: "kibi"`) with bundled Kibi skills, always-on workflow rules, a workspace-gated MCP server that supports both workspace-scoped and global Marketplace installs via MCP `roots/list`, and lifecycle hooks for requirement snippets, firm-edit confirmation, and stop reminders. Users can validate and install it directly with `agy plugin validate --strict` / `agy plugin install` or register it per repository via `.agents/plugins.json`.

  Technical summary: added `packages/antigravity` (`plugin.json`, `hooks.json`, `mcp_config.json`, `rules/AGENTS.md`, `assets/logo.svg`, `bin/run-node.cmd`, `bin/run-node.sh`, `bin/mcp-launcher.cjs`, `src/*.ts`, bundled `bin/hook-runner.mjs`, synced `skills/`, and unit tests), wired `antigravity` target into `scripts/sync-agent-skills.ts`, root `plugin.json` version sync into `scripts/sync-plugin-manifest-versions.ts`, `scripts/package-catalog.ts`, `package.json`, `test/root.test.ts`, `.agents/plugins.json`, README, and docs-site.

- da54a73: The person now decides two changes the agent used to be able to make alone: changing the project's Kibi level, and lowering a requirement's `required_evidence`.

  - **Agent hooks.** An edit of the setting that changes the Kibi level, and an edit or `kb_upsert` call that lowers a requirement's `required_evidence`, are put to the person as far as each host allows:
    - Claude Code and Antigravity show a permission prompt that names the change.
    - Codex, Cursor and ZCode tell the agent to ask the person first, and grant no permission for the call.
    - OpenCode stops the change once per session with that notice, so the agent asks.
    - Vibe, which has no pre-tool hook, tells the agent after the edit or `kb_upsert` to ask the person and undo the change unless they agree. Its post-tool hook now also matches `kb_upsert`.
  - **Signoff.** `kibi signoff` shows the project's Kibi level in the summary and the questions view. The summary lists a change of the level against the base commit, and each changed requirement whose evidence floor is now lower, under "Decisions only you make". The JSON view carries them as `level` and `decisions`.

- 1743450: Reading or searching linked code now shows the requirements of the code in view in every host. When the agent reads a line range, runs a search, or reads files through the shell (`cat`, `sed -n`, `head`, `tail`, `grep -n`, `rg`), the hook adds one compact row per requirement of the symbols in view (id, firmness, title and the symbol that implements it), the focused symbol's requirements first. A shell command that reads several linked files gets rows from each of them. A search gets rows only when its matches fall inside symbols that implement at most 6 requirements, and shows the 3 with the most matching lines; a file-name search (Glob) gets none. A whole-file read of a file with more than 5 requirements names their ids on one line.

  Rows stay small: at most 3 per event (5 for a whole file), at most 10 rows and 2,300 characters per session, and each requirement once per session, counting what Kibi tool results already showed; a firm requirement of the focused symbol is shown once. The one-time search tip is skipped when the first search already shows rows. Codex, ZCode, OpenCode and Vibe, which had no read context before, now add the rows too (ZCode's PreToolUse matcher adds `Read`, `Grep` and `Bash`; Vibe's post_tool hook adds `grep` and `bash`), and Cursor's read snippet after a Read is replaced by the same rows.

  Technical summary: new `kibi-agent-core/read-context` (`readContext`, `hookReadRows`, `resolveReadViews`, `searchToolRead`, `globFilter`) and shell read parsing in `kibi-agent-core/bash-command` (`commandReadViews`, `shellToolReadViews`, `shellToolCommand`); each host hook builds its rows with them.

### Patch Changes

- 71f0537: Agents now get Kibi's change steps where they actually look, and stop asking you about things that are not decisions. The session brief every Kibi surface opens with says when to take each step: record a rule you state in the same turn, without asking, and run the linked tests and `kb_check` with `changed: true` before the final message. `kibi init` now builds the `AGENTS.md` section from those same lines, so agents without a Kibi plugin read the same steps. A rule you state is approved by your own words: `kb_record` no longer asks you to confirm its statement, and the stop reminder skips the signoff view when that is all a session recorded. Run `kibi init` again to refresh the `AGENTS.md` section; `kibi doctor` reports it as outdated until then.

  Technical summary:

  - `kibi-agent-core`: `SESSION_BRIEF_LINES` reworded (record in the same turn, no permission needed; tests and `kb_check` with `changed: true` before the final message); the no-Git variant replaces that step. The firm-edit notices and the signoff stop reminder say a keeps receipt needs no approval from the person and that a rule recorded in their own words needs no signoff view.
  - `kibi-cli`: `agentInstructionsFor` builds the managed `AGENTS.md` section from `sessionBriefFor`, adds whom to ask, firm-code edits, committing and the skill line; `captureFollowUp` no longer lists a statement `signoff` in `approvalsNeeded` (`CaptureApproval.kind` drops `signoff`); `kb_review_firm_edit`'s description says a receipt needs no approval.
  - Skills: `kibi-usage` 3.2.0 (load-trigger description, the ask-only-for-decisions rule, call shapes, `nextActions` sent as returned, tests and changed check before the final message, levels, commit only when committing, new `resources/proof-first.md`); `kibi-decisions` 1.16.0 ("What needs the person, and what does not", level-aware recording, shorter validation list, inline `kb_review_firm_edit` shape); `recording.md` "After kb_record"; `workflows.md` recipes record through `kb_record` and the closeout contract becomes "Finishing a change"; `hook-snippets.md` documents the changed check line and `symbol_semantic_review_needed`.
  - KB: `REQ-kb-upsert-approvals-needed` no longer lists the statement signoff; new `REQ-init-agent-instructions-carry-brief` and `REQ-kibi-skills-ask-only-for-decisions` with scenarios and tests.

- 88904f0: Fixes `Permission denied` errors when Antigravity runs Kibi lifecycle hooks from a fresh checkout or `agy plugin install` by marking `bin/run-node.cmd` and `bin/run-node.sh` executable (`100755`) in git. Also updates the Antigravity install docs to show the GitHub URL install and note that local monorepo installs must exclude `node_modules` so `agy plugin install` does not reject workspace symlinks.

  - Set git mode `100755` on `packages/antigravity/bin/run-node.cmd` and `packages/antigravity/bin/run-node.sh`.
  - Add POSIX executable-bit and direct-execution regression coverage in `packages/antigravity/tests/plugin-contract.test.ts`.
  - Update `docs/install.md` and `packages/antigravity/README.md` with the GitHub install URL and `rsync --exclude node_modules` instructions for local monorepo installs.

- 708d968: Hook notes on every host waste fewer turns on rules that are already recorded.

  - A prompt sentence that only restates a current requirement (every topic word, number and negation already in its title or one sentence of its statement) no longer triggers the rule note or the stop-time capture reminder. A new number, term or negation still reads as a rule.
  - The capture reminder and the rule template say that `kb_record` returns every remaining step and approval at once, and that the approvals go to the person in one question.
  - A busy file's snippet names the requirements it cannot show in full ("Also linked (N more): ...") before it drops them on the tightest budget.

- 8cb077c: Kibi now works in a directory that is not inside a Git repository. Before, `kibi init` there failed with a long diagnostic that led with `KIBI_BRANCH`, and following it left every later command failing again. Now `kibi init` sets up the workspace, and search, query, record, upsert, check and sync work on one knowledge store for the directory, reading every `.kb` file on disk as input.

  Kibi says what is missing instead of failing: `kibi init`, `kibi doctor`, the agent hosts' session start, `kibi status`, `kibi check` and the first MCP result of a session carry a `no_git_repository` advisory that names what is off (the commit gate, Git hooks, impact review and per-branch knowledge) and recommends `git init`, then `kibi init`. The agent instructions and the session brief say to finish each change with `kibi check`. The features that need Git (`kibi check --staged`, `kibi check-generated --staged`, `kibi check-diff`, `kibi hooks install`, `kibi branch ensure` / `migrate`, `kibi gc`, impact review, `kibi signoff`) refuse with the new code `GIT_REQUIRED` and name the Git-free alternative.

  After `git init`, the first Kibi call carries the knowledge over to the new branch (pending-source receipts bind the untracked `.kb` files) and keeps the old store under `.kb/recovery/no-git-adoption/`. A `.git` entry that Git cannot read is still a failure, now coded `GIT_REPOSITORY_UNREADABLE`, so knowledge is never split from the branch it belongs to. The error reference has a "Working without Git" entry, and usage telemetry records whether a workspace has version control (`vcs`, `vcs_reason`), never a path.

  Technical summary: `kibi-agent-core` adds `version-control` (`findRepositoryMarker`, `noGitAdvisory`, `noGitAdoptionNotice`, `NO_GIT_UNAVAILABLE_FEATURES`) and `checkoutSessionNote` / `workspaceTelemetryVcs` in `checkout-hooks`, which every host's session start now uses. The branch resolver attaches the reserved store `kibi-internal/no-git` (refused as a `KIBI_BRANCH` value) when the workspace probe finds no repository. `kibi-cli` adds `vcs/` (workspace probe, source inventory, Git boundary, adoption, advisory) and the `GitRequired` operation error, re-exported through `kibi-runtime`. `NOT_A_GIT_REPO` is replaced by `GIT_REPOSITORY_UNREADABLE`.

- c1fe951: Kibi levels: a project chooses how hard Kibi holds the agent to its requirements.

  - `test` (the default, and what every project ran before): Kibi records requirements, links them to code and catches contradictions, and also asks for the scenarios, linked tests and proofs that show each requirement holds.
  - `remember`: Kibi records requirements, links them to code and catches contradictions, and asks for no scenarios, tests or proofs.

  The level is `kibi.level` in the root `package.json`, or `level` in `.kb/setup.json` when there is no root `package.json`. Only `kibi init` writes it: at a terminal it asks the person (test recommended); without one it records `--level remember|test`, or `test`. No MCP tool or CLI JSON route writes it, and an unknown value is reported by `kibi check` and read as `test`. The `kibi-bootstrap` skill now has the agent ask the person for the level before it runs `kibi init --level`.

  At `remember`:

  - A plain `kibi check` and the commit gate run the knowledge rules and skip the verification rules (`evidence-floor`, `symbol-coverage`, `must-priority-coverage`, `must-positive-scenario`, `proof-contract-claims`, `proof-contract-symbols`). An explicit `--rules` selection still runs what it names.
  - A current requirement with `required_evidence: tested` or `proved` is reported by the new non-blocking rule `required-evidence-above-level`, and `kb_upsert`/`kb_record` refuse a write that raises `required_evidence` to `tested` or `proved` (`LEVEL_DOES_NOT_CHECK_EVIDENCE`) until a person chooses `test`.
  - A requirement write's `nextActions` still list the `kb_model` and pair-review steps, and no scenario, test or proof step.
  - The MCP server does not list `kb_ingest_proof`, and `kb_skills` does not offer `kibi-provable-code` (it still loads by id).

  At `test`, `kibi check --staged` now reports, and does not refuse, an `evidence-floor` finding on a requirement the commit adds; a requirement the commit changes still blocks.

  KB schema 20: `kibi migrate` raises the schema and writes no level, so an existing project stays at `test`. The upgrade notes say how to choose `remember`.

- 15c0170: `kb_search` and `kb_check` give each entity, statement and piece of advice once.

  `kb_search`: a result whose entity the answer already quotes (a governing requirement with its whole statement, a fact with its claim) now carries only its `entity` `id`, `type` and `title`, its `score` and its `reasons`, without the snippet and evidence that repeated the answer. Every other result keeps its summary fields, and `fields: "full"` returns every result whole. On the repository's own questions a search result is 8 to 15 percent smaller.

  `kb_check` with impact diagnostics:

  - A `requirement_statement_unverified` diagnostic quotes the requirement's statement once, in `evidence.statement`; its message points there instead of quoting it again.
  - Advice that diagnostics of one kind share is listed once in the new `impactAdvice` array. Each such diagnostic carries `advice`, its index there, in place of `suggestion`; a diagnostic with advice of its own keeps its `suggestion`. The text output and `kibi check --staged` are unchanged.
  - `extractedSymbols` entries no longer list `linkedEntityIds`; `linkedEntities` lists every link with the symbol it comes from.

  A check scoped to a large file is 18 to 23 percent smaller, and a scoped check that was refused as over the 64,000-character ceiling (for example on `packages/cli/src/search-answer.ts`) now returns.

- df6dbfd: Fixes across setup guard rails, `kb_search`, host integrations, coverage/modeling parity, and release gates ahead of 2026.11.6. Staged commit checks now read the Kibi level from the staged snapshot, shell hooks and non-interactive `kibi init --level` protect recorded Kibi levels and `required_evidence` floors consistently across all hosts, `kb_search` respects branch-store freshness, marks close governing matches as candidates, filters low-similarity meaning noise, and renders readable CLI tables, and `kibi-antigravity` / `kibi-vibe` hooks and MCP launchers work reliably in both workspace and user-global installs.

  Technical summary:

  - Setup & levels: `kibi check --staged` reads `kibi.level` from the captured staged/base Git trees and notes level changes; `kibi init --level` refuses to overwrite a different recorded level non-interactively without `--change-level` and warns instead of crashing on malformed `package.json`; `kibi check` prints unknown-level diagnostics in text and JSON, filters verification quality reviews (`coverage_depth_review`, `logical_coverage_review`) at level `remember`; `kibi doctor` reports the Kibi level and marks Git hooks not applicable outside Git; `kibi migrate` previews managed hook refreshes on schema upgrades and refreshes outdated Kibi-managed blocks in `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`; `kibi signoff` compares against merge-base on clean branches; `kibi-runtime` filters `kibi-provable-code` from `kb_skills list` at `remember`; `kibi-mcp` server instructions omit test-run prompts at `remember`; `evidence-floor` guidance asks the person instead of lowering floors; `result-budget` keeps a truncated prefix and `source` hint for oversized single fields; `kibi init` records fixed telemetry error categories on every refusal.
  - Guard rails & hosts: `kibi-agent-core` parses requirement frontmatter with `yaml` (fail-safe on malformed YAML), resolves requirements by frontmatter `id`, handles Codex `apply_patch` multi-hunk edits, guards `kb_delete`/`kb_apply_plan` and shell `kibi init --level` / file writes, bounds regex execution in read-context matching, fixes shell redirection (`2>file`), destructive command detection, and `sed`/`head`/`tail`/`grep` read parsing, and recognizes `mcp_<server>.<tool>` tool names. `kibi-antigravity` returns `allow` (never spurious `ask` or `auto_approve`) as `PreToolUse` pass-through, hardens Windows `run-node.cmd` and `hooks.json` quoting, scopes `kb-tools.ts` `workspaceRoot` injection to Kibi MCP servers, uses `0700` uid-checked temp state dirs, and adds hook-bundle drift checks in CI/publish workflows. `kibi-vibe` supports deferred MCP `roots/list` + `workspaceRoot` attach for user-scope installs, guards `bash` edits and `mcp_kibi.kb_*` / `kb_record` calls, and secures temp launcher logs/state. `kibi-cursor` delivers held rule-capture notes on any next pre-tool call. `kibi-usage` skill (`3.2.1`) documents read/search hook rows across all host mirrors.
  - Search: `kb_search` cross-checks decision corpus cards and seeds against the attached branch store (never naming un-ingested or corpus-superseded requirements as `Governing`, emitting stale metadata when corpus and store diverge), flags close top governing requirements as `ambiguous` with candidate wording (`REQ-kb-search-close-matches-candidates`), applies a `MIN_MEANING_SCORE` floor (`0.22`), restores `kb_query` title-listing `nextActions` on weak/abstained searches, fixes empty-KB notes, renders card lines and digest headers in CLI tables, places `[retired]`/`[superseded]`/`[closed]` beside card IDs while preserving prohibition clauses on truncation, excludes rationale/context sections from governing coverage, seeds folded decisions by parent card coverage, and rejects whitespace-only queries with `VALIDATION_FAILED`.
  - Modeling, coverage, bootstrap & gates: `kb_coverage` preserves caller `limit` when all rows fit within the result budget so CLI and MCP return identical `repairPlanId` and `legacyMigrationPlan.planId`; `kb_model` preserves existing requirement `title`, `status`, `text_ref` and `tags` when targeting an existing `requirementId` (fixing `kb_record(saidBy: "user")` -> `kb_model` -> `kb_upsert` on firm requirements); bootstrap skips `<!-- BEGIN/END kibi-managed -->` blocks in `AGENTS.md`; `ci-proof-reuse.ts` and `proof.yml` resolve `kibi-requirement-proof` from `derived_from` on member-reused trains and fall back to full proof if the report artifact is missing; merge-train treats newline-containing check lists (including single-entry YAML block scalars) as one check per line; `owner-findings` marks unrecorded extracted declarations as `new`; Playwright narrowing regex-escapes bound spec paths; `plugin-search-hints` and `plugin-treesitter` asset verifiers accept `-dev.` stamped prerelease versions; release docs list all post-`version-packages` refresh steps.

- 79f5a84: An abstained or weak `kb_search` answer now says what to do next in its structured result, not only in the text. When the first page of a search abstains or matches weakly, `nextActions` holds a `kb_query` that lists the requirement titles (of the `type` filter when one is given), with the reason that a weak or abstained search is not evidence that nothing is recorded and that the titles show the words to search with. Weak and abstained searches also carry a `notes` field with the corresponding guidance. A file path written in the question adds a `kb_search` next action that repeats the question with that path as `sourceLocations`, and a question about contradictions adds a `kb_check` next action with the `domain-contradictions` rule; both mirror advice the text already gave.
- 4cddea5: `kb_search` and `kibi search` now answer a question with decisions: five one-line cards for the requirements and ADRs that match it best, and up to seven more decisions related by meaning.

  - Each card is one line of at most 300 characters. The words of the question are ranked over each decision's title, statement, facts and implementing symbols, and decisions scoped to the files you pass rank first. Near-identical decisions share one card, which lists the ones folded into it (`fields: "full"`).
  - When the search-hints plugin is installed, its meaning ranking is fused into every search instead of being asked only for weak answers, and the decisions it finds that are not already a card are listed beside the cards. A decision is credited with the meaning of the scenarios, tests and facts it links. Without the plugin, or when it fails, the words rank alone.
  - A requirement is named as governing only when its card covers at least half of the question. When no card does, the answer is weak: it names no governing requirement, lists the question's words that no decision holds, and never says that nothing governs.
  - Passing `type` (`fact`, `scenario`, `test`, `symbol`) searches those entities as before, ten rows by default.
  - `kibi.search-hints.v1` providers are now asked to score every decision and the entities it links, up to 50,000 entities per call (`SEARCH_HINTS_MAX_LIMIT`), instead of returning at most 20 hints.

- a4019b7: Search hints are now on by default. `kibi-plugin-search-hints` ships with `kibi-cli` and `kibi-runtime` (and so with the MCP server and every agent integration). On every default `kb_search`, its meaning scores are fused into the decision-card ranking and up to seven additional related decisions appear in `queryAnalysis.hints.items`, with no setup. A project that names its own `kibi.search-hints.v1` provider in `kibi.plugins` keeps it, in any mode, and `kb_search` with `hints: false` still skips hints for one call.

  The bundled model package adds about 33 MB to an install. Its model is English-only. To turn the default off, for example because the knowledge base is not written in English, the environment does not allow a bundled model, or another provider is configured instead, list the package in `package.json`:

  ```json
  { "kibi": { "declinedPlugins": ["kibi-plugin-search-hints"] } }
  ```

  The provider stamp of the bundled plugin reads `external: false`, which tells it from a provider the project configured. Bootstrap no longer offers the plugin, and the bootstrap and usage skills say it is on and how to turn it off.
