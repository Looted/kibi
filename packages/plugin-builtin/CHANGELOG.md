# kibi-plugin-builtin

## 1.0.1

### Patch Changes

- b723cd9: **Editing a plain comment in firm code no longer asks for a review.** In JavaScript and TypeScript, `kibi check --staged` leaves out a plain `// ` prose comment when it decides whether a commit edits code that implements a firm requirement, so renaming a requirement id inside such a comment, or adding, removing or rewording one, needs no receipt. The check lists each file where it did so in a non-blocking `firm_edit_comment_only_skipped` note. A comment is plain only when it is `//` and a space followed by prose with none of `@ # : + ! =` and none of the words `ignore`, `disable`, `enable`, `pragma`, `eslint`, `biome`, `prettier`, `stryker`, `v8`, `c8`, `istanbul`, `vite`, `webpack`, `ts-`, `region`, `fallthrough` and similar tool words. Block and documentation comments, decorators, directive comments (`// @ts-expect-error`, `/* #__PURE__ */`, `// TODO: ...`) and comments above a file's first declaration still count as code. A file that cannot be read reliably (an unclosed string, or JSX) and every other language are compared line by line as before.

  Behaviour changes to know about: a declaration's span now starts at its first decorator or its JSDoc comment instead of at its name, so editing either now counts as editing the declaration, and its stored coordinates move (`kibi sync --refresh-symbol-coordinates` rewrites them). A firm-edit receipt is bound to the code without plain comments, so it survives a later comment edit; a receipt recorded before this release for code that has plain comments asks for one more review.

  Technical summary: the declaration lexer moved from `cli/src/traceability/staged-declaration-change.ts` to `agent-core/src/declaration-text.ts` (`normalizeDeclarationText` is unchanged and re-exported) so the hosts' pre-edit hooks hash code the way the commit gate does. `firmEditCode`, `firmEditFile`, `firmEditOwnCode` and `plainCommentOnlyEdit` in `agent-core/src/firm-edit-review.ts` compute the receipt hash and the comparison, receipts may carry `codeLines` and `stripFrom`, and `cli/src/public/impact/firm-edit-code.ts` is the one place the gate and `kibi review-firm-edit` read code from. `ts-morph-extractor.ts` and `ts-morph-enrichment.ts` start spans with `declarationStart`.

## 1.0.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, the host packages, plugins and grammar packs). The commands (`kibi`, `kibi-mcp`), the MCP Registry server id (`io.github.Looted/kibi-mcp`) and the KB format are unchanged. Move a project by replacing the old packages with the new ones; the install guide's "Moving to @getkibi packages" section has the steps.
  - This release publishes the old unscoped names one last time as forwarding packages that install and run the matching `@getkibi` version (`kibi-cli`, `kibi-mcp`, the host packages and the plugins), so `npm update` moves an old install onto the new code. Running `kibi` or `kibi-mcp` through one prints a one-line notice on stderr; `KIBI_SILENCE_MIGRATION_NOTICE=1` hides it. `kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages have no code to forward and get no new version. Every old name is marked deprecated on npm with a link to the guide.
  - The Claude Code, Codex, Cursor, ZCode, Vibe and Antigravity launchers and the MCP workspace router find `@getkibi/mcp` and still accept a project that installs only `kibi-mcp`.
  - `kibi-plugin-*` and `kibi-lang-*` names in `package.json` `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` are read as the matching `@getkibi` package, and a plugin installed only under its old name loads from the `@getkibi` package it forwards to.
  - The OpenCode plugin reads `@getkibi/opencode` and `kibi-opencode` entries in `opencode.json`, updates the package the entry names, and tells a `kibi-opencode` entry to switch.
  - The Codex and Cursor packages declare `@getkibi/cli` and `@getkibi/mcp` as peer dependencies.

- 8f66efc: Kibi's plugin packages now declare `kibi-plugin-sdk` consistently as a peer dependency rather than a nested runtime dependency, preventing an older `kibi-cli` install from silently pulling a newer plugin version compiled against a newer `0.x` plugin SDK. `kibi-runtime` now declares `kibi-plugin-sdk` directly so consumers installing `kibi-mcp` or `kibi-runtime` always satisfy the peer requirement cleanly.

  Technical summary:
  - Moved `kibi-plugin-sdk` from `dependencies` to `peerDependencies` (and `devDependencies`) in `kibi-plugin-builtin`, `kibi-plugin-jev`, and `kibi-plugin-ui`, matching `kibi-plugin-search-hints` and `kibi-plugin-treesitter`.
  - Added `kibi-plugin-sdk` to `kibi-runtime` `dependencies` to satisfy `kibi-plugin-builtin` and `kibi-plugin-search-hints` peer requirements.
  - Hardened the npm publish workflow (`publish.yml`, `scripts/release-state.ts`, `scripts/run-release-state.ts`) to stage all tarballs under `--tag staging` with brand-new packages uploaded first, and promote `latest` in dependency order only after all uploads succeed (plus `workflow_dispatch` for clean partial reruns on `master`).

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- 3754059: npm package pages now say what each package does and who it is for. `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, the Codex, Cursor and OpenCode plugins, `kibi-plugin-sdk` and `kibi-plugin-builtin` have descriptions that name Kibi as the requirements framework for AI coding agents and gain npm `keywords` (requirements, requirements traceability, AI coding agents, MCP and the agent hosts they serve); the VS Code extension gains the same search keywords. The MCP registry entry for `kibi-mcp` now opens with the same definition.
- Updated dependencies [9b05bd9]
- Updated dependencies [3754059]
- Updated dependencies
  - @getkibi/plugin-sdk@0.10.0

## 0.7.1

### Patch Changes

- Updated dependencies [4cddea5]
  - kibi-plugin-sdk@0.9.0

## 0.7.0

### Minor Changes

- 69b636f: `kibi check --staged` now judges a commit only on the declarations it adds or changes. Onboarding records the code that decides each behavior, not every declaration, so most files keep declarations without a `.kb/symbols.yaml` record. The gate used to demand a record for every declaration in each staged file, so a correct one-function change was refused over neighbours the commit never touched.
  - A declaration is in the change when its title is new or its text differs from the base commit after comments and whitespace are stripped. A line inside a method changes the method, not its class. A renamed file is compared with its old path; a copied or added file has no base, so every declaration in it is judged.
  - `symbols_manifest_stale` and `kibi_impact_evidence_missing` block on a missing record only for a declaration the commit adds or changes or whose record it removes, and on an orphaned record only when the commit removes or renames its declaration or adds or changes that record. Every gap the commit creates still blocks.
  - Untouched unrecorded declarations print one non-blocking `Symbol records:` line per file that says no action is required, and appear in the JSON output as `inheritedSymbolGaps`.
  - An unscoped `kibi check` (and `kb_check`) reports the unrecorded declarations of files that have at least one symbol record, per file and as a total, in the text summary and as `symbolDebt` in JSON. It never blocks; rule- or file-scoped checks do not compute it.
  - `symbol-traceability` and `symbol-coverage` no longer flag a symbol whose `symbol_role` is structural, type-shape, config or module and that has no `implements` link, so a schema constant or a type no longer needs an invented requirement link. The staged link rule accepts such a record for a changed declaration unless its kind is function, class, method, property or accessor, or it is a variable whose value is a function.
  - The TypeScript extractor marks a variable whose value is an arrow or function expression (also through parentheses, `as`, `satisfies` or `!`, or as an inline argument of a plain function call) with `callable: true`; `kibi-plugin-sdk` accepts the new optional `callable` field on source analysis v2 symbols.
  - The `kibi-bootstrap` skill states the staged symbol rule at close-out and reports the repository's unrecorded-declaration total as not blocking, without a bulk backfill unless asked. `kibi-commit-review` describes the change-scoped judgement.

  No configuration and no migration: the check narrows, it does not change what a recorded declaration needs.

### Patch Changes

- 36bca6a: `kibi check`, `kb_check` and `kibi check --staged` are faster and use less memory, with the same findings. On Kibi's own repository `kibi check` went from 64s to 25s and its peak memory from 1.5 GB to 740 MB, `kb_check` over MCP from 63s to 31s on a cold server and from 47s to 15s on a warm one, and a one-function staged commit from 20s to 13s.
  - The checks build their property-fact listing once per knowledge base generation instead of once per scenario, read an entity's type straight from its type triple when they record a relationship, and hash each stored proof contract text once.
  - The builtin TypeScript provider parses each file on its own: it no longer loads TypeScript's library declarations or follows imports, which deciding exported symbols never needed.
  - The symbol granularity and symbol debt steps of one `kibi check` share the branch's source analysis cache. Each step used to save only the analyses it had used, so the second step dropped the first step's analyses and the next run parsed those files again.
  - `kibi check --staged` reads the committed relationship and requirement files it compares against in one batch, and no longer saves its temporary knowledge base after loading the staged overlay.

- Updated dependencies [69b636f]
  - kibi-plugin-sdk@0.8.0

## 0.6.0

### Minor Changes

- 0087d57: Kibi no longer reads `// implements REQ-...` comments in source code as traceability links. The symbol manifest (`.kb/symbols.yaml`) is now the only record of which requirements a symbol implements, so a comment can no longer pass `kibi check --staged` on its own, and a stale comment can no longer hide that the manifest links a symbol to something else. `kibi migrate` lists the comments left in your repository so you can move each link that still holds into the manifest and delete the comment.
  - `kibi check --staged` takes a changed symbol's requirement links only from the manifest. Before, a leading `implements` comment replaced the manifest links of that symbol for the staged gate. The failure message no longer suggests writing a comment.
  - The ts-morph and tree-sitter extractors no longer collect comment text. `SourceSymbolAnalysis.directiveText` in `kibi-plugin-sdk` is deprecated and ignored by every host; extractors that still send it keep validating.
  - OpenCode's risk classifier counts a code file as traced when a manifest symbol of that file has an `implements` link, not when the file contains an `implements` comment. Cursor's post-edit guidance, the bundled skills, `AGENTS.md`-style guidance and the docs no longer recommend comments.
  - `kibi migrate` adds one `review_inline_implements_comment` review action that lists each comment's file, line, the ids it names and `manifestLinked` (ids a manifest symbol of the same file already implements). It never edits source code.

  ## Migration

  This is a hard change: a commit that touches a symbol whose only requirement link was a comment now fails `kibi check --staged` with "fewer than 1 requirement link(s)".
  1. Run `kibi migrate` (or `kibi migrate --format json`) and open the `review_inline_implements_comment` action.
  2. For each listed comment whose `manifestLinked` does not cover every id it names, and whose code still implements that requirement, add the link with `kb_upsert` (CLI: `kibi upsert --input -`): the symbol's `title`, `sourceFile` and `implements -> REQ-...`.
  3. Delete the comments. They have no effect any more.

### Patch Changes

- Updated dependencies [0087d57]
  - kibi-plugin-sdk@0.7.2

## 0.5.6

### Patch Changes

- ac907ed: Simplify the builtin ontology, semantic classifier and vocabulary-alignment helpers by dropping redundant normalization steps and unreachable guards; results are unchanged, and the ontology rule tables, lane selection and subject ranking are now pinned by exact contract tests.
- 85cc4d9: The v2 symbol extractor now reports a failed analysis when walking the members of an exported class throws, instead of silently dropping those members; class expressions already behaved this way. Workspace source paths whose real path is a file or folder inside the root that merely starts with two dots (such as `..config.ts`) are no longer rejected as escaping the workspace.
- Updated dependencies [49c65ea]
  - kibi-plugin-sdk@0.7.1

## 0.5.5

### Patch Changes

- Updated dependencies [1ab386d]
  - kibi-plugin-sdk@0.7.0

## 0.5.4

### Patch Changes

- Updated dependencies [f53950a]
  - kibi-plugin-sdk@0.6.0

## 0.5.3

### Patch Changes

- 25d537e: Symbol coordinate refresh no longer treats `sourceFile` as an unrestricted filesystem path. Absolute paths and `..` escapes are rejected at upsert and refused at read time, so MCP/CLI coordinate refresh cannot probe files outside the workspace.

  Tighten Prolog `sourceFile` typing to `workspace_relpath` in `kibi-core` (and the CLI schema mirror), add `resolveWorkspaceSourceAbsolute` confinement (with realpath checks), and cover the escape oracle with regression tests in CLI and MCP.

## 0.5.2

### Patch Changes

- e9b50db: A clean `kibi check` now means the next commit passes `kibi check --staged`, and the staged gate no longer passes symbol coverage that the full check rejects. `kibi check --staged` runs the full-check `symbol-coverage` rule on the staged knowledge for every changed symbol, so a test that verifies a requirement directly no longer counts once that requirement has a scenario. Full `kibi check` adds the blocking rule `symbol-granularity`, which judges every linked symbol against its source file the way the staged gate does, so coarse links, including symbols whose title the extractor never produces, surface before a later commit trips over them; existing knowledge bases can see new violations (see Migration below). Source analysis for symbol checks no longer builds a TypeScript program over the default library files for every file, so the rule adds a few seconds to a full check, and the staged gate and coordinate refresh get faster too. `kibi sync --refresh-symbol-coordinates` no longer binds coordinates to a private class member that the staged extractor never produces; it lists the symbol as failed and says to re-point it to the public owner or remove it.

  Technical summary: `kb.pl` adds `changed_symbol_no_req_coverage/2`, which restricts `symbol_no_req_coverage/2` to the `changed_symbol/1` overlay facts plus symbols whose staged manifest entry changed, and `checks.pl` adds `check_changed_symbol_coverage/2`, which renders those as `symbol-coverage` violations; the staged flow in `check.ts` calls it through `validateStagedSymbolCoverage` next to `validateStagedSymbols` and creates the temp KB whenever a symbol changed, including manifest-only edits. The rule registry adds the TypeScript rule `symbol-granularity`, evaluated in `executeCheck` by `collectSymbolGranularityViolations`, which reuses `createSymbolGranularityDiagnostics` with every working-tree declaration as a candidate, analyzes only the source files of symbols the rule judges, honours allowed `granularity_reason` values and skips files the analyzers cannot fully analyze; the `kb_check` `rules` enum gains the name. Granularity diagnostics now carry `entityId`, `source` and evidence, and name titles the extractor does not produce. The built-in ts-morph v2 extractor creates its project with `noLib`, `noResolve` and no `types`: it reads only syntactic diagnostics, which are unchanged, and per-file analysis drops from roughly 75 ms to a few milliseconds. The ts-morph coordinate enricher skips private class members and records a transient `coordinateRefreshFailure` that sync prints as the failure reason and never writes to the manifest. The unused `checkSymbolCoverage` helper and its stale "not traceable to any functional requirement" message are removed. kibi-runtime is bumped because it bundles the CLI operations that kibi-mcp serves.

  Migration: `symbol-granularity` is canonical and blocking, so `kibi check`, `kb_check` and CI fail until its violations are fixed. A symbol violates it when it has `implements`, `covered_by` or `executable_for` links, no allowed `granularity_reason`, and its source file has a narrower behavioral declaration: a member of the symbol's title (a class symbol while its methods exist), or any declaration when the title names nothing the extractor produces (a non-exported helper, a private class member, a removed or renamed declaration). Run `kibi check --rules symbol-granularity` to list them, fix them with `kb_upsert`/`kb_delete` (never by editing `.kb/` files), then run `kibi sync --refresh-symbol-coordinates`:
  - Title the extractor does not produce: re-point the symbol to its public owner, the exported function or class that owns the behavior. Change its `title` to the owner, or, when a symbol for the owner already exists, add the links to that symbol and delete the helper symbol.
  - Class symbol while its members exist: move the links to the narrow member symbols, or delete the class symbol when its members already carry the same links.
  - Coarse ownership that is intended: add an allowed `granularity_reason` (`module-level-behavior`, `config-artifact`, `extractor-miss`, `test-suite` or `legacy-link`).

## 0.5.1

### Patch Changes

- 8f3f586: Permission grants written the way product owners write them now model as permission rules. `kb_model` (mode predicates) accepted "may", "can", "is allowed to" and "are permitted to" but rejected "must be able to", "are able to", "have permission to" and "are entitled to" with "required semantic cue absent", so a requirement such as "An admin must be able to read any analysis request" ended as an ontology gap even with complete argument bindings. The semantic advisor now also treats "have permission to" and "are entitled to" as normative clauses, and inferred permission bindings drop the leading article and singularise the resource, so "any analysis request" and "analysis requests" bind the same actor, action and resource key that the allow/deny contradiction check compares.
  - `predicate-applicability.ts`: the permission_rule cue and the normative-intent gate accept `must/shall/should be able to`, `is/are able to`, `is/are entitled to` and `has/have permission to`, including the common-verb form right after the grant.
  - `clauses.ts`: `has/have (no) permission to` and `is/are (not) entitled to` are normative assertions; bare `is/are able to` stays descriptive so stored inventories keep their roles.
  - `predicate-inference-1.ts`: grant and prohibition forms of the new cues bind actor, action, resource and decision; actors and resources lose their determiner and resources are singular.
  - The builtin semantic classifier's permission signal recognises `permitted`, `able to`, `entitled to` and `permission to`.
  - kibi-usage 2.15.1: the deny example shows the singular resource and lists the grant wordings `permission_rule` accepts.

## 0.5.0

### Minor Changes

- ee91b85: Projects with a UI can opt into the experimental `kibi-plugin-ui`, which keeps agents on the agreed design: `kb_check` then requires every React or Angular component to implement a design requirement and blocks a component that loses the class names or test ids marking its agreed pattern, such as a timeline rewritten as cards. `/kibi-bootstrap` offers the plugin when it finds component files, and a declined offer is remembered in `package.json` `kibi.declinedPlugins`. Requirements that only name a UI pattern are now proved by fresh isolated component tests, so pattern rules do not need browser tests. Projects without the plugin see no new blocking findings.
  - Add the `kibi.check-policy.v1` capability to `kibi-plugin-sdk`: a JSON policy with ownership and pattern-marker rules, validated by `validateCheckPolicyDocument`. `kb_check` reads activated policies as data from the package and never imports plugin code; an unreadable policy blocks. The builtin plugin ships an empty policy.
  - Add the canonical `policy-ownership` and `policy-markers` rules (inert without an activated policy) to the rule registry, the `kb_check` schema and the CLI.
  - Add built-in `ui_pattern`, `same_pattern`, `pattern_marker` and `ui_container` predicate schemas with suggestion keywords.
  - Proof ladder: a scenario whose requirements are grounded only in `ui_pattern`, `same_pattern` and `pattern_marker` accepts `unit` and `integration` tests with fresh receipts; each scenario obligation now reports `acceptedScopes`.
  - `kb_plan_bootstrap` returns `pluginOffers` and a `plugin_offer` recommended action; `kibi.declinedPlugins` is validated as a list of bare package names. The `kibi-bootstrap` and `kibi-usage` skills cover the offer and the UI pattern workflow.
  - New package `kibi-plugin-ui` ships the UI design policy. It is optional and not part of the default install.

  Migration: none required. To enable the guard, install `kibi-plugin-ui` as a dev dependency and activate `kibi.check-policy.v1` in `augment` mode under `package.json` `kibi.plugins`; expect `policy-ownership` findings for existing components until they are linked to design requirements or tagged `review:ui-unconstrained`.

### Patch Changes

- Updated dependencies [ee91b85]
  - kibi-plugin-sdk@0.5.0

## 0.4.2

### Patch Changes

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

- Updated dependencies [2a2b2db]
  - kibi-plugin-sdk@0.4.1

## 0.4.1

### Patch Changes

- d25a626: Kibi now answers questions on a CI checkout or any detached commit, compiles a cold knowledge base minutes faster, and can stop a runaway read before it blocks other agents. On a bare SHA, search, query, status, check, coverage and graph read a snapshot of that checkout and say so in every answer, while writes are refused with the command that fixes it. A cold `kibi sync` of the Kibi repository went from about 4 min 23 s to 19 s, and `--refresh-symbol-coordinates` from about 5 min 55 s to 26 s, with byte-identical results.
  - Detached HEAD with zero or several local branches at HEAD: read-only operations (CLI routes, human commands, MCP tools) attach a read-only snapshot store (`kibi-internal/detached-head-snapshot`) compiled incrementally from the checkout's tracked sources, and add a `detached_head_read_only` warning diagnostic with the commit, branches at HEAD, store path and `writes: "refused"`. Write operations and `kibi sync` refuse with an actionable message (`git switch <branch>`, `git switch -c <branch>`, or `KIBI_BRANCH`). One branch at HEAD still attaches that branch exactly; no branch KB is ever guessed or written. `kibi engine stop/status` address the snapshot daemon, and `kibi gc` keeps the snapshot while it is in use.
  - Sync: source-owned entity lookups before retracts run in batches of 200 instead of one engine round trip per path candidate; the Prolog client wakes on the answer frame instead of a 50 ms poll; TypeScript coordinate enrichment adds every source file before the first export check, so the type checker program is built once instead of once per file.
  - Engine read limits: `KIBI_ENGINE_READ_TIME_LIMIT_MS` and `KIBI_ENGINE_READ_INFERENCE_LIMIT` (opt-in, unset by default) bound each read-only engine request with `call_with_time_limit/2` and `call_with_inference_limit/3`. A read that hits its limit fails with `QUERY_LIMIT_EXCEEDED` and `error.details.limitExceeded` (`kind`, `limit`) on the CLI and MCP envelopes, never with a partial answer; write requests, module loads and sync compilation are never bounded, while the read-only queries a write operation such as `kb_upsert` runs before writing count as reads and can stop it before anything is written.
  - A CLI JSON route whose runtime cannot open (a detached HEAD refusing a write, no branch to attach) now prints an `OPERATION_FAILED` error envelope on stdout, not just a message on stderr.

## 0.4.0

### Minor Changes

- db5376c: Kibi can now analyze source in Python, Go, Rust and a broader set of common programming and configuration languages, offline, while JavaScript and TypeScript keep working as before. Staged checks read source and authored knowledge from one immutable Git tree, inspect both sides of every change, and keep incomplete analysis explicit instead of treating it as proof. Large files now return an explicit analysis failure instead of a second validation error.
  - Add the asynchronous `kibi.symbol-extractor.v2` contract with validated UTF-16 ranges, bounded inputs and host-assigned provenance, plus a ts-morph v2 adapter.
  - Add the optional `kibi-plugin-treesitter` package with pinned WASM grammars, queries, licenses and an approved-analyzer closure verified before import.
  - Capture staged and explicit-diff snapshots from Git objects; merge duplicate symbol-manifest records deterministically and fail conflicting authored fields with `SOURCE_DUPLICATE_CONFLICT`.
  - Add opt-in, bounded parser-phase and Prolog round-trip timing observations that never enter result schemas.

### Patch Changes

- 8622782: An impact review prepared on one machine now still validates in CI, and the MCP server and the CLI agree on whether it is current. Checks only block on incomplete source analysis the author can act on: the committed side of a change never blocks, and a known analyzer limitation such as a Rust macro or a Python decorator matters only where it overlaps the changed lines. Syntax, parse, timeout and integrity problems in the staged file still block. Long-running hosts no longer grow memory with every analyzed file, and Tree-sitter analysis reuses warm workers instead of starting one per file.
  - Identify the impact evaluator by its contract version and the canonical JSON of the schemas it consumes, instead of hashing the installed file tree and `process.version`. Identify the builtin analyzer runtime by its package identity rather than its installed tree.
  - `kibi-runtime` bundles the CLI operations again (`kibi-cli` is a build-time dependency only); it no longer installs `kibi-cli`.
  - Add one shared analysis gate (`analysisObligation`) used by staged checks, impact-review preparation and validation, and impact reports.
  - Classify source paths from a single extension table in `source-classification`, with parity tests against the Tree-sitter catalog and the builtin extractor.
  - Remove analyzed files from the ts-morph project after each v1 and v2 analysis.
  - Add an optional `timeoutMs` budget to `SymbolExtractorV2AnalyzeInput`; the host sets it slightly below its own deadline, so providers report their own timeout. Tree-sitter uses a bounded, persistent worker pool with grammars loaded once per worker, and the host analyzes up to four changed files at a time.

- Updated dependencies [db5376c]
- Updated dependencies [8622782]
  - kibi-plugin-sdk@0.4.0

## 0.3.0

### Minor Changes

- 0128b56: Kibi now helps agents keep one shared vocabulary instead of letting every requirement invent its own. `kibi check` warns when two unrelated requirements state the same obligation. Units are compared in canonical form, so "30 min" matches "1800 s", and each warning names the exact facts involved. It also flags subject keys copied from a requirement ID, subject keys that don't follow `component.aspect`, predicates whose arguments read like prose, and entity files whose name doesn't match their ID. All of these are non-blocking warnings or info notes, so existing knowledge bases keep passing.

  When you model a new requirement, Kibi now ranks the subjects that already exist and either reuses one or explicitly declares a new one. It also flags claims that look like possible duplicates. An intentional restatement can be recorded with the new `restates` relationship. Skills and docs now recommend naming entities by the behavior they govern (`REQ-cli-gc`) instead of a sequence number (`REQ-042`). Existing numbered IDs stay valid.

  Predicate schemas can now declare the allowed values for an argument, plus the old spellings that map onto them. New facts must use those values. `kibi check` reports predicate facts that don't match any schema, and `kibi migrate` can fix the mechanical cases after you approve the plan hash. It moves a fact to the only namespace whose schema matches, and rewrites old spellings to the declared value. Everything that needs judgment stays a review item.
  - core: new `semantic_quality.pl` (`entity-id-style`, `domain-redundancy`, `domain-implication`, `subject-key-identity`, `subject-key-shape`, `ontology-quality`) and `units.pl`. Unit canonicalization is used for comparison only, and unknown or ambiguous units such as `KB` are never equated. Adds the `restates` req→req relationship and an optional `diagnosticSeverity` in the rule registry. Adds `:- encoding(utf8)` to modules that contain non-ASCII text.
  - cli/mcp: `restates` is wired through the extractors, schemas, and mutation paths. `entity-id-style` warnings are reported on `kb_upsert` creates and on staged added or renamed entity files. `kb_model_requirement` returns `vocabularyAlignment` (subject decision, candidates, redundancy candidates, stamps, `fallbackUsed`). Ontology-quality thresholds can be set with `KIBI_ONTOLOGY_QUALITY_MAX_SINGLETON_RATIO` / `KIBI_ONTOLOGY_QUALITY_MIN_FACTS`. `kb_compile_intent` create mode now keeps a caller-supplied `requirementId`. `kibi check --staged` now also prints its pass line when metadata-only staged changes have only advisory findings, matching the staged-symbol path.
  - cli/mcp: `predicate_schema` facts accept `argument_constants` and `argument_aliases`, stored like `rule_ir` as JSON. `kb_upsert` / `kb_validate_upsert` reject malformed vocabularies and predicate facts that use undeclared values or aliases. `kb_suggest_predicates` binds aliases to their constant and leaves undeclared values unbound. The new advisory TypeScript rule `predicate-schema-conformance` checks predicate facts against project schemas and the built-in catalog. Its mechanical repairs become automatic `predicate_schema_alignment` migration actions that carry the exact `kb_upsert` input and re-read the fact before writing.
  - core: `ontology-quality` findings name the prose-like arguments.
  - plugin-sdk: new `kibi.vocabulary-alignment.v1` capability (`rankSubjects`, `compareClaims`) with result validators.
  - plugin-builtin: deterministic offline provider (IDF-weighted subject ranking and negation- and quantity-aware claim similarity).
  - plugin-jev: Jev-backed provider. It runs in replace, augment, or shadow mode with builtin fallback, and makes network calls only when it is activated for `kb_model_requirement`. `kb_check` never calls a provider.
  - runtime and agent adapters: regenerated skill mirrors with the naming guidance and `restates` direction docs.

### Patch Changes

- e5ab646: `kibi status` and every CLI command start faster on large knowledge bases. On
  this repository, `kibi status` for a fresh KB drops from about 3 seconds to
  about 1.7, and a command that needs neither schema validation nor symbol
  extraction starts about 0.5 seconds sooner.
  - `kb_status_json` skips the full-entity stale-reason scan when the KB is
    fresh, because a fresh verdict already rules out every stale reason.
  - `kibi-plugin-builtin` loads ts-morph (the TypeScript compiler) on first
    symbol analysis instead of at import time.
  - The CLI compiles its entity and relationship JSON schemas on first use.

- Updated dependencies [0128b56]
  - kibi-plugin-sdk@0.3.0

## 0.2.0

### Minor Changes

- 783cc75: Coordinate enrichment, granularity candidate collection, and private-member helpers now live in `kibi-plugin-builtin`, so the CLI can analyze TypeScript/JavaScript symbols without depending on `ts-morph` directly. Hosts that only install `kibi-cli` still get the same enrichment and staged-symbol behavior through the builtin plugin.
  - Export `enrichSymbolCoordinatesWithTsMorph`, `collectGranularityCandidates`, `onlyCandidate`, and `isPrivateClassMember` from `kibi-plugin-builtin`
  - Thin-wrap those helpers from CLI `symbols-ts`, `symbol-granularity`, and `symbol-extract`
  - Drop `ts-morph` from `kibi-cli` runtime dependencies (kept as a test-only devDependency for AST spies)

- 783cc75: Kibi ships a default capability plugin package so TypeScript symbol extraction, ontology matching, and semantic lane classification live behind the public plugin protocol instead of private CLI paths.
  - Add `kibi-plugin-builtin@0.1.0` with `kibiPlugin` exporting all three capabilities
  - Built-in ts-morph extractor, ontology pack (launcher→core→policy→product→product-tail), and sync semantic classifier
  - CLI depends on this package and thin-wraps the extractor / ontology pack for default parity

### Patch Changes

- b375e8f: This maintenance update brings the affected package code and tests into line with Kibi's Biome checks while preserving runtime behavior. It also replaces MCP non-null assertions with receiver-preserving method calls.
  - Format affected files, sort imports, and remove unnecessary template literals.
  - Preserve EngineClient `this` when forwarding optional Prolog methods.

- e6571b4: External classifiers stay limited to the two allowlisted operations, ontology matches keep their claim keys through host composition, and CLI predicate rule tables now re-export the builtin pack so advisor and modeling cannot drift. Lane selection from the builtin classifier also accepts host snake_case signal shapes, which unblocks typecheck/build for capability-plugin call sites.
  - fix(builtin): chooseLane accepts kind-only LaneSignal (unblocks analysis-receipt typecheck)
  - feat(cli): stamp claimKey on composed ontology match candidates
  - refactor(cli): re-export predicate rule tables from kibi-plugin-builtin
  - chore(builtin): export rule sets + package.json subpath

- Updated dependencies [e6be0cc]
- Updated dependencies [8985874]
- Updated dependencies [783cc75]
  - kibi-plugin-sdk@0.2.0

## Unreleased

### Minor Changes

- Export TypeScript coordinate enrichment, granularity candidate collection,
  and private-member helpers so hosts (including `kibi-cli`) can drop a direct
  `ts-morph` dependency while keeping the same analysis behavior.

## 0.1.0

### Minor Changes

- Initial default capability plugin package: built-in TypeScript/JavaScript
  symbol extractor (`ts-morph`), ontology pack (launcher → core → policy →
  product → product-tail predicate rules), and deterministic semantic
  classifier (signal patterns + lane choice).
