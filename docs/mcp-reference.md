# MCP Server Reference

The Kibi Model Context Protocol (MCP) server is a peer public interface alongside the CLI's dedicated JSON routes. It serves MCP-capable agents over `stdio` and receives JSON-RPC 2.0 requests; operation schemas and executors are shared with the CLI.

## Public Tools

The public MCP surface is intentionally curated. Agents can call exact lookup, discovery/reporting, mutation, and validation tools through MCP, with equivalent operation access through `kibi <route> --input <file|->`. Every MCP tool also accepts `workspaceRoot`, the directory the call is about; see [Workspace Routing](#workspace-routing).

Every session loads the tool list, so it is kept small: each input field is
described in one line of at most 120 characters, and a choice among string
constants is listed as an `enum`. A field whose rule needs more words keeps
its full description in the operation catalog, which validates input on MCP
and the CLI alike, and in the kibi-usage resource `operation-fields`
(`kb_skills` with `action: "read"`, `id: "kibi-usage"`,
`resource: "resources/operation-fields.md"`).

### Response envelope

Every tool except `kb_job_status` returns `structuredContent` as a protocol 1
envelope: `{ kibiProtocol, operation, status, data, effects, diagnostics,
nextActions }` (plus `error` on failure). The operation's result fields sit
under `data`. Field paths written `structuredContent.<field>` in this
reference (`structuredContent.bindingHints`, `structuredContent.actions`,
`structuredContent.relationshipPlan`, `structuredContent.receipt`,
`structuredContent.warnings`, `structuredContent.violations[]`,
`structuredContent.qualityDiagnostics[]`, ...) are shorthand for
`structuredContent.data.<field>`. The CLI JSON routes print the same envelope.

A tool that rejects its input or fails with a Kibi error code (for example
`VALIDATION_FAILED` for a `clauses` entry that is not a verbatim fragment)
answers with `isError: true` and an error envelope: `status: "error"` and
`error: { code, message, retryable }`, the same `error` the CLI JSON route
prints for that input. The text content reads
`Tool <name> failed: [<code>] <message>`. A failure that carries no Kibi code
is still raised as a tool error with the text `Tool <name> failed: <message>`
and no envelope.

The discovery tools (`kb_query`, `kb_search`, `kb_status`,
`kb_prepare_impact_review`) also put the `data` JSON in front of their text
summary, for hosts that hide `structuredContent` from the agent: Gemini CLI
and Cursor give the model the text content only. Claude Code shows
`structuredContent`, and Codex gives the model the serialized
`structuredContent` in place of the text whenever a result has it, so on
those two hosts the text is the summary alone and each result is sent once. `KIBI_MCP_STRUCTURED_TEXT=omit` or `embed` overrides that
choice for any host (see [Diagnostic usage log](#diagnostic-usage-log-opt-in)).

### Result size budget

Every operation keeps its `data` within 24,000 characters, on MCP and on the
CLI JSON route alike: both fit the result with the same function, so the same
call carries the same data. Each catalog operation declares how it keeps to the
budget:

- **Rows**: `kb_query` (`entities`), `kb_search` (`results`), `kb_find_gaps`
  (`rows`), `kb_graph` (`nodes`, with the edges that leave the kept nodes) and
  `kb_sparql_remote` (`rows`) and `kb_prepare_impact_review` (`files`, with
  the requirements and review obligations of the kept files; `fileCount` and
  the record headers always describe the whole scope) return the rows that
  fit, and always at least one. A single row larger than the budget is cut: its largest parts are left
  out and named in `omittedFields`.
- **Fitted**: `kb_coverage` and `kb_check` fit their own results (below).
- **Bounded**: every other operation's result is bounded by its input, with
  the reason recorded in the declaration.

A cut result says so: `data.truncated: true` and `data.truncation`
(`budgetChars`, `returned`, and when known `total`, `omitted` and
`nextOffset`, plus a `hint`), a `RESULT_TRUNCATED` info diagnostic, a text
sentence such as `Result cut to its 24,000-character budget: 8 of 725 rows
returned. Call again with offset 15 for the next rows.`, and a `nextActions`
entry that repeats the call with that `offset`. A larger `limit` returns the
same page; page with `offset` or narrow the filters.

A list or report read whose data is still larger than 64,000 characters after
its cut is refused with `RESULT_TOO_LARGE` (not retryable). An output that has
no smaller form to ask for, such as `kb_status` or a skill, is sized by what
the call asked about and is returned whole. A write has already committed, so its result is returned as
it is. The `kibi coverage`, `kibi report`,
`kibi signoff`, `kibi migrate` and `kibi query` commands print the whole
report, since they do not hand it to an agent.

### Tool list

The catalog has 20 tools, and a session lists all of them unless the `core`
profile is chosen:

- **full** (the default): all 20.
- **core**: the seven tools of every change, `kb_search`, `kb_query`,
  `kb_record`, `kb_upsert`, `kb_check`, `kb_status` and `kb_skills`, plus
  `kb_review_firm_edit`, which records the firm-edit receipt that a blocking
  `kb_check` finding asks for. While the knowledge base holds no entity yet,
  `kb_plan_bootstrap` and `kb_apply_plan` are listed too. The `initialize`
  instructions name the tools left out; each of them runs through the project
  CLI with the same input (`npx --no-install kibi <command>`, JSON routes with
  `--input -`).

The profile comes from `kibi-mcp --tools <full|core>`, else `KIBI_MCP_TOOLS` in
the server environment, else the project's recorded choice
(`"kibi": { "mcpTools": "core" }` in the root `package.json`, or
`"mcpTools": "core"` in `.kb/setup.json` in a repository without one), else
`full`. Claude Code and Codex load a tool's schema only when the agent first
calls it, so the full list costs a name per tool there. On a host that loads
every schema at the start, `core` saves about 32,000 characters per session,
but an agent there needs the project CLI for the other operations.

`kb_upsert` advertises the 15 fields that capture a requirement or decision
and its reason (`title`, `status`, `priority`, `tags`, `links`, `text_ref`,
`origin`, `semantic_text`, `rationale`, `firmness`, `approved_by`,
`approval_ref`, `required_evidence`, `sourceFile`, `symbol_role`). Fact,
symbol, test, proof and predicate fields stay valid input; the kibi-usage
resource `operation-fields` (`kb_skills` with `action: "read"`) lists each
one in full.

Advertised schemas write a choice among strings as `enum` (in input and
output schemas alike), which validates exactly what the equivalent `anyOf` of
`const` branches would. `kb_check` advertises `rules` as plain strings rather
than its long list of rule names; the server still checks every name and
refuses an unknown one with `VALIDATION_FAILED`, listing the allowed names.

| Area | Tools |
|---|---|
| Discovery and reporting | `kb_query`, `kb_search`, `kb_status`, `kb_find_gaps`, `kb_coverage`, `kb_graph` |
| Skills | `kb_skills` |
| Modeling (read-only) | `kb_model` |
| Mutation and validation | `kb_record`, `kb_upsert` (also the `dryRun: true` preflight), `kb_delete`, `kb_check`, `kb_review_firm_edit`, `kb_supersede`, `kb_ingest_proof` |
| Planning and review | `kb_prepare_impact_review`, `kb_author_impact_review`, `kb_plan_bootstrap`, `kb_compile_intent`, `kb_apply_plan` |

At [Kibi level](cli-reference.md#kibi-level) `remember` neither profile
lists `kb_ingest_proof`, and the server instructions do not offer it through
the CLI: that level asks for no proof. `kb_skills` with `action: list` leaves
out `kibi-provable-code` there too; it still loads by id.

At `remember` the `full` profile also lists only the knowledge tools:
`kb_query`, `kb_search`, `kb_status`, `kb_skills`, `kb_graph`, `kb_model`,
`kb_upsert`, `kb_record`, `kb_delete`, `kb_check`, `kb_review_firm_edit` and
`kb_apply_plan`. It adds `kb_plan_bootstrap` and `kb_compile_intent` while the
knowledge base is empty, and `kb_prepare_impact_review` and
`kb_author_impact_review` while the project has an impact policy
(`.kibi/impact-policy.json`). The server instructions name the other tools
(`kb_find_gaps`, `kb_coverage` and the planning tools) as project CLI
commands. The list is decided by the server, so it is the same in every host
and for any MCP client.

Two more tools are opt-in. Set `KIBI_MCP_OPTIONAL_TOOLS` in the server
environment to a comma-separated list of names, or `all`; a tool named
there is listed in either profile:

- `kb_sparql_remote`: remote SPARQL `SELECT` queries ([below](#kb_sparql_remote)).
- `kb_job_status`: polls `kb_check` and `kb_apply_plan` jobs started with
  `async: true` ([below](#kb_job_status)). Without it, both tools ignore
  `async: true` and run synchronously.

### Catalog operations, MCP calls, and CLI routes

The shared operation catalog is larger than the MCP tool list. Narrow
operations stay in the catalog and on the CLI; MCP reaches them through a
consolidated tool so hosts load fewer tool definitions. Result payloads still
name catalog operations, for example `recommended_tools: ["kb_model_requirement"]`,
`suggested_next_tool`, `suggested_next_tools`, and repair-plan `workflowSteps`.
Translate them with this table:

| Catalog operation | MCP call | CLI route |
|---|---|---|
| `kb_skills_list` | `kb_skills` with `action: "list"` | `kibi skills list` / `skills-list`, or `kibi skill` with `"action":"list"` |
| `kb_skills_load` | `kb_skills` with `action: "load"`, `id` | `kibi skills load` / `skills-load`, or `kibi skill` |
| `kb_skills_read` | `kb_skills` with `action: "read"`, `id`, `resource` | `kibi skills read` / `skills-read`, or `kibi skill` |
| `kb_semantic_advisor` | `kb_model` with `mode: "analyze"` | `kibi semantic-advisor`, or `kibi model` with `"mode":"analyze"` |
| `kb_model_requirement` | `kb_model` with `mode: "requirement"` | `kibi model-requirement`, or `kibi model` |
| `kb_suggest_predicates` | `kb_model` with `mode: "predicates"` | `kibi suggest-predicates`, or `kibi model` |
| `kb_validate_upsert` | `kb_upsert` with `dryRun: true` | `kibi validate-upsert`, or `kibi upsert` with `"dryRun": true` |
| `kb_sparql_remote` | `kb_sparql_remote` (opt-in) | `kibi sparql-remote` |
| `kb_job_status` | `kb_job_status` (opt-in) | none: jobs live in the server process |

Every other operation has an MCP tool and a CLI route of the same name (for
example `kb_check` and `kibi check`). With diagnostic logging on,
`.kb/usage.log` records a `kb_model` call under its routed operation (`mode:
"predicates"` logs as `kb_suggest_predicates`) and a `kb_upsert` dry run as
`kb_validate_upsert`.

### Host-visible tool names

The canonical MCP names in this reference use the `kb_*` form. Some hosts display tools with the configured MCP server name prefixed. In OpenCode, the same tools commonly appear as `kibi_kb_search`, `kibi_kb_query`, `kibi_kb_upsert`, `kibi_kb_check`, and `kibi_kb_plan_bootstrap`. Use the host-visible prefixed name when an agent must reference an exact tool identifier; the semantics are identical to the canonical `kb_*` names documented here.

### Generic-agent onboarding

For a copy-paste discovery snippet, see [generic-agent onboarding](generic-agent-onboarding.md). Bundled skills are the canonical agent-guidance source; do not copy a long operating manual into the agent.

MCP-capable agents should use the standard `tools/list` capability discovery step, then follow Kibi's progressive-disclosure path instead of assuming that a package `skills/` directory is loaded by the host:

1. Call `kb_skills` with `action: "list"` to obtain the bundled skill manifests.
2. Call `kb_skills` with `action: "load"` and a returned `id`, normally `kibi-usage` for general Kibi workflow guidance. Load `kibi-bootstrap`, `kibi-freshness`, `kibi-traceability`, `kibi-decisions` (a stated rule, a firm-requirement edit or a conflict with a recorded rule), `kibi-commit-review` (a blocked commit or an impact review), or `kibi-provable-code` (designing code that implements a requirement, a refused source read, or generated code) when the task matches those workflows.
3. Call `kb_skills` with `action: "read"` only for resource paths declared by that manifest.

These skill operations are local, read-only, and do not require Prolog. They return a human-readable `content` item plus structured data for clients that support structured tool results. The `kb_skills` registration advertises `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, and `openWorldHint: false` as client-facing behavior hints. Clients must treat annotations and skill text as untrusted guidance: authorization, schema validation, approval gates, and mutation sequencing remain enforced by the server and repository workflow.

The CLI is a peer surface with the same skill operations through structured JSON routes (select by what the host exposes):

```bash
printf '%s\n' '{}' | kibi skills-list --input -
printf '%s\n' '{"id":"kibi-usage"}' | kibi skills-load --input -
printf '%s\n' '{"id":"kibi-usage","resource":"resources/workflows.md"}' | kibi skills-read --input -
printf '%s\n' '{"action":"load","id":"kibi-usage"}' | kibi skill --input -
```

If neither a visible Kibi MCP surface nor a trusted local CLI is available, the agent must stop and ask the operator to enable one; it must not infer availability from configuration files or read `.kb/` directly.

Day-0 bootstrap uses the `kibi-bootstrap` bundled skill and `kb_plan_bootstrap`: inspect `kb_status.bootstrap`, follow its typed next action, interview the human about knowledge sources outside the code and pass them with cited `intentClaims` in `bootstrapContext`, review the deterministic `kibi.bootstrap-plan.v1`, ask only further questions returned by a `needs_context` result, get explicit approval for its hash, then pass the unchanged plan to `kb_apply_plan`. Hosts that support it also expose `/kibi-bootstrap`.

### `kb_plan_bootstrap`

Discover existing repository evidence and return a deterministic, snapshot-bound
`kibi.bootstrap-plan.v1`. Use this as the backend for the interactive
`/kibi-bootstrap` onboarding workflow. It never mutates the KB.

**Parameters:**
- `includeGenericMarkdown` (optional): Include generic Markdown content as candidate evidence. Defaults to `true`, or to `false` when `bootstrapContext` declares `intentClaims` (a diagnostic says so); set it explicitly to override.
- `minConfidence` (optional): Minimum confidence threshold for generated candidates.
- `maxCandidates` (optional): Budget for candidates Kibi discovers itself (symbols, tests, repository documents), default 50. Declared `intentClaims` sit outside it: they are never capped and never use its slots, so a long claim list still leaves the full budget for discovered candidates. Candidates with a claim take the budget before provenance stubs (below), so raising it only admits more stubs once every candidate with a claim is planned.
- `entityTypes` (optional): Limit generation to selected entity types.
- `bootstrapContext` (optional): Declared project summary, source-of-truth paths/notes, priority roots, verification anchors, and the outcome of the source interview:
  - `knowledgeSources`: sources outside the code the human confirmed, each with `id`, `kind` (`issue_tracker`, `wiki`, `specification`, `design`, `decision_log`, `support`, `chat`, `repository_docs`, `other`), `title`, `locator`, `authority` (`authoritative`, `supporting`, `stale`), an optional `connector`, and an optional `component` its claims are about.
  - `intentClaims`: statements the agent read in those sources, each with `statement`, `sourceId`, an exact `reference` (ticket key, page URL, section), an `excerpt` (required for `intent` and `observation` claims, optional for `open_question`), an optional `kind`: `intent` (default, intended behavior), `observation` (how things are today, without stating intent) or `open_question` (something the sources leave undecided), an optional `component` that overrides the source's, and an optional `rationale` (the reason the source or the human gave; it becomes the requirement's `rationale` and its body's `## Context`).
  - `conflicts`: contradictions between declared claims that the agent leaves for the human, each with `claimReferences` (two to ten `{ sourceId, reference }` pairs that must match declared claims) and a one-sentence `note`.

  Kibi never contacts the declared sources. All three lists are part of `declaredContext` and so of `planHash`; `kind` is omitted there when it is `intent`. A grounded `intent` claim from an authoritative or supporting source becomes a `req` candidate with `sourceKind: intent_claim`, citation evidence, `text_ref: <sourceId>:<reference>`, `origin: {kind: import, ref: <sourceId>:<reference>}`, `firmness: firm` (normative lines from repository Markdown get the same with `ref: <path>#L<line>`) and a body that persists the claim (statement, then `## Source` with the blockquoted excerpt, source title and reference). Generated subject keys follow `component.aspect[.sub]`: the declared `component` (claim, then source; for repository Markdown, the file or directory name) is the first segment and the claim's subject the aspect; a one-word subject, or one equal to the component, makes the constrained property the aspect; an already dotted subject is kept. An aspect longer than four words or 40 characters is shortened deterministically to a noun phrase (the words before the first clause boundary such as `when`, `while`, `for`, `and`, without stop words; if still too long, its first and last content words), and a `subject-key-shortened:` diagnostic names the original and the chosen key so the operator can rename it. When shortening gives two different subjects the same key, the later one gets a third segment from its own wording (or a short digest) and a `subject-key-disambiguated:` diagnostic; claims about the same subject keep sharing one key, and the plan writes one subject fact for that key: every requirement about the subject links to it through `constrains`, the later sources' provenance is added to its tags and body, and a `subject-key-shared:` diagnostic names the key and its sources. A claim with no component and a multi-word subject is reported in `diagnostics` and becomes an authoring follow-up rather than a requirement with a malformed subject key. A claim the strict modeler cannot ground becomes an authoring follow-up. An `observation` or `open_question` claim never becomes a requirement: it becomes a `fact_kind: observation` candidate with the same citation evidence and `text_ref`, and open questions are tagged `review:open-question`. Each conflict becomes a `fact_kind: observation` candidate tagged `review:conflict` that cites every referenced claim; a conflict citing an undeclared claim is reported in `diagnostics` and not planned. These facts pass the same write validation as every other candidate. Stale sources produce no candidates, and claims citing an undeclared source are reported in `diagnostics`. When no sources were declared, a `needs_context` plan asks for them.

  On a repository that already has a seeded knowledge base (`activationState: root_active_seeded`, `activationMode: attached_seeded_handoff`), Kibi does not generate discovered candidates (repository documents, symbols, tests), but it still plans the declared claims. A claim whose entity is already in the KB is suppressed as `entity_exists` and counted as already in the KB; the rest become candidates exactly as on an unseeded KB. When the plan holds only claim-derived candidates, `applyBlocked` is `false`, the plan can be `ready` and `kb_apply_plan` applies it after approval; `handoffMessage` and `recommendedActions` say so. Without declared claims, or when none can be planned, a seeded KB stays a `handoff` plan whose `handoffMessage` points at `kb_search`/`kb_query` for existing knowledge and at `kb_compile_intent` for each remaining claim. A mode that plans no declared claims at all (`vendored_blocked`) keeps one `suppressed_by_activation` row per claim in `suppressedCandidates`.

  On any KB, an `intent` claim that restates a current requirement (status `open`, `in_progress` or `closed`, or legacy `active`/`approved`, and not superseded) is also suppressed as `entity_exists` and counted as already in the KB, even though its own derived `REQ-AUTO-…` id is new. A restatement is a normalized exact match: the claim's `statement` or `excerpt`, lowercased with punctuation and whitespace runs removed, equals the requirement's `title`, its `semantic_text`, or one sentence of it. The row adds `matchedId` (the requirement), `matchedBy: "restatement"` and `matchedField` (`title` or `semantic_text`). A claim that only comes close (normalized token-set Jaccard of 0.8 or more against the title, the semantic text or one of its sentences, the same threshold the entity-context check uses for a restatement) is still planned: its evidence gains `possible_restatement:<id>` and a diagnostic names the requirement and the overlap, so the reviewer can drop the claim or link the two with `restates` or `supersedes`. Requirements are compared in id order, so the same KB and context give the same plan.

  A planned `intent` claim is checked for contradictions only against current requirements with a logical representation. For each planned claim, the plan names up to five current requirements on the same topic (intent-search score at least 0.1) that have none: the claim's `evidence` gains `review_against:<id>` for each, and a `conflict-review:` diagnostic names the claim's citation and the requirements. Compare them before approval; on a contradiction show both to the human, then drop the claim or keep it and supersede the requirement after apply, and record a conflict the human has not decided as a `review:conflict` observation fact. An intent claim the plan cannot model ("Intent claim needs authoring …") is ranked the same way: its `conflict-review:` diagnostic names the prose-only requirements to compare it with when it is compiled with `kb_compile_intent`, which takes the verdicts through `conflictReviews`, and the knowledge-source summary and `recommendedActions` count the authoring claims that need such a review.

  Each `Knowledge source …` diagnostic counts a source's claims as planned, already in the KB, filtered out (`filtered_by_entity_type`, `below_min_confidence`) and not planned, and splits the not-planned count by its reason so the numbers add up: suppressed by the activation mode (compile them with `kb_compile_intent`), suppressed with a row in `suppressedCandidates` (for example `invalid_write`, `missing_excerpt`, `stale_knowledge_source`), left as a `sourceOnlySignals` authoring follow-up, or, when none of these applies, explained only in `diagnostics`.

**Returns:**
Evidence, bounded context questions, dependency-ordered actions, expected
snapshots/source hashes, payoff summary, diagnostics, and `planHash`. Every
suppressed candidate stays in `suppressedCandidates`; `tldr` and one diagnostic
summarize them as a count per reason (for example `over_limit 290,
duplicate_title 75`). A deterministic provider candidate whose source states
no claim (`source_symbols` "Source module: …", `repo_metadata`, `repo_layout`,
and `test_topology` without a recognized framework) is a **provenance stub**:
it is written as `fact_kind: meta` tagged `bootstrap:provenance-stub` with a
body that says so, not as an observation. A `test_topology` entry that names
its framework states a claim and stays an observation. Stubs stay readable
through `kb_query` (filter by the tag) but `kb_search` ranks them after every
other match and drops them below the default threshold, the answer layer never
lists them as notes, `kb_find_gaps` skips them unless `tags` names the tag
(its `summary.provenanceStubs` counts the stubs that matched the filters either
way), and `kb_coverage` `by: "type"` counts them in `summary.provenanceStubs`
instead of the `fact` row. `discoverySummary.candidatesWithClaims`,
`discoverySummary.provenanceStubs` and
`discoverySummary.suppressedProvenanceStubs` report them apart from candidates
with claims; each `over_limit` row carries `provenanceStub`, and the
`over_limit` diagnostic and `tldr` say how many suppressed candidates are
stubs so nobody raises `maxCandidates` for them. Each candidate's writes are validated before it is
offered, with the same checks and semantic advisor the apply uses, so a
conditional claim ("If microphone access fails, the editor must …") is planned
like any other intent claim; a candidate that fails is suppressed as
`invalid_write`, and one that would write an entity another candidate already
writes with different content is suppressed as `duplicate_entity`. Only a
`ready` plan may be approved. Apply it with `kb_apply_plan`; do not replay raw
`kb_upsert` payloads.

`pluginOffers` lists optional plugins that fit the workspace and that
`package.json` neither activates in `kibi.plugins` nor lists in
`kibi.declinedPlugins`; each has `package`, `capability`, the `mode` to
activate it in, `reason`, `fileCount` and up to five `evidence` paths, and
`recommendedActions` repeats it as a `plugin_offer` action. The fit rules are
listed under [Optional plugin offers](#optional-plugin-offers). Offers are
outside the plan and its hash; the agent asks the person once, together with its
other questions, and Kibi never edits `package.json` itself.

### Optional plugin offers

| Plugin | Offered when |
| --- | --- |
| `@getkibi/plugin-ui` | production `*.tsx`, `*.jsx` or `*.component.ts` files exist |
| `@getkibi/plugin-local-semantic` | at least five Markdown documents exist besides README, changelog, license, community and agent-instruction files, and `@getkibi/plugin-jev` is not activated |
| `@getkibi/plugin-jev` | the same documents exist and `@getkibi/plugin-local-semantic` is neither activated nor declined. It is an alternative to the local plugin, so enable at most one. It calls the TypeSafe service: where `TYPESAFE_API_KEY` is not set, the agent declines it without asking |
| `@getkibi/plugin-onboarding` | the same documents and at least two code or test files exist |
| `@getkibi/plugin-treesitter` | sources in a language it reads exist. Bootstrap planning also offers it while it is listed but not active for sources whose proofs need it |

A plugin that `package.json` activates or declines is never offered, except for
that one bootstrap case. Nothing is offered while `package.json` exists but
cannot be read as configuration (not JSON, such as with conflict markers or a
byte order mark, or a `kibi` block or list of the wrong type): an answer
recorded in it would be missed. `kibi doctor`'s "Capability plugins" row says
when a listed tree-sitter plugin is not active for proofs.
`@getkibi/plugin-search-hints` is never offered: it ships with Kibi and is on
unless the project lists it in `kibi.declinedPlugins`.

A bootstrapped project plans no bootstrap again, so the same offers also reach
it elsewhere:

- `kb_status` (`kibi status`) returns `pluginOffers` as
  `{package, reason, enable, decline}` and repeats the offer in its text;
- `kibi doctor` warns under "Plugin offers", without failing;
- every host's session start and the server's `initialize` instructions carry
  the offer once per workspace for each Kibi release, recorded in Git's own
  directory (`.git/kibi/plugin-offer/`), never in `.kb/`. The release is that of
  the MCP server, or for a hook that of the Kibi installed in the project, a
  member folder or on `PATH`. They name the
  languages the tree-sitter plugin would read; `kibi status` also lists the
  grammar packs to install.

Where a Kibi plugin's session-start hook carries the offer, the plugin starts
the MCP server with `KIBI_OFFER_IN_SESSION_START=1`, and that server leaves the
offer to the hook: a client may cut long server instructions, and a server that
started first would otherwise use the offer up. Pi and DeepSeek Harness add it
to their session brief and start their server the same way. The portable Agent
Plugin's `SessionStart` hook adds it too, but its launcher does not set the
variable, because a client may run no hooks: whichever of the hook and the
server comes first shows it, and the other stays silent. Factory Droid runs the
Claude Code plugin and Kilo Code the OpenCode plugin, so they hear it as those
hosts do. The OpenClaw plugin adds it to
the session brief of each project; the Gateway's Kibi server runs unattached and
carries none. A server configured directly
(`.mcp.json` or any other client) has no such variable and carries the offer in
its instructions, right after the session brief.

## Repository Ignore Policy

During read-only discovery (for example `kb_plan_bootstrap`) and other file-based inference, Kibi will exclude files and directories matched by the repository ignore policy:

- repository root `.gitignore` files and nested `.gitignore` files in subdirectories
- `.git/info/exclude`

In addition to these repository-configured ignores, Kibi hard-denies a set of common tool/runtime directories that are never inspected for candidates:

- `.sisyphus/**`
- `.opencode/**`
- `.kb/**`
- `.git/**`
- `node_modules/**`
- `vendor/**`
- `third_party/**`

Notes and migration limitations:

- Global Git excludes (for example `~/.config/git/ignore`) are not read or honored.
- When MCP tools return a non-null migration warning, run `kibi migrate --dry-run`, then `kibi migrate --yes` before relying on strict checks or automated writes.
- Symbol granularity migration marks existing coarse file/module links as `legacy-link`; new MCP `kb_upsert` calls must target the narrow behavioral symbol when one exists, or provide an explicit `granularity_reason`. Interfaces, type aliases, and enums are `type-shape` symbols and do not by themselves block a coarse behavioral link.

When using discovery tools, agents and operators should assume that ignored paths are not considered as evidence for candidate entities and that any candidates requiring approval will come from non-ignored sources only.

## Semantic Modeling Quick Path

When prose contains a machine-checkable rule, do not store it only in `text_ref` or freeform `links`. Use the concise decision tree in `docs/modeling-cheatsheet.md`.

1. Call `kb_model` with `mode: "analyze"` and the complete body when starting from raw prose, or run `kb_upsert` with `dryRun: true` before the real `kb_upsert` for new or updated normative requirements. Verify the returned atomic clause inventory; supply `clauses` when automatic decomposition is incomplete.
2. For property/value requirements, call `kb_model` with `mode: "requirement"` or create a `fact_kind: subject` fact plus a `fact_kind: property_value` fact. Link the requirement with `constrains` and `requires_property`.
3. Model every assertive proposition: use `kb_model` with `mode: "predicates"` for approved ground ontology claims, strict facts for scalar claims, and `kb_model` with `mode: "requirement"` and a validated `kibi.logic.v1` object for conditions, exceptions, modalities, quantifiers, cardinality, or bounded temporal rules. Preserve `claim_key` and `claim_text` on each ground fact/rule, replace stale manifests with the exact current assertive key set, persist the complete `semantic_inventory` plus its `inventory_contract`, and link with `requires_predicate`, `requires_property`, or `requires_rule`. Ambiguity, ontology gaps, and missing interpretations remain explicitly unresolved.
4. Use snake_case field names exactly as the MCP schema shows. `kb_upsert` reads an exact camelCase spelling of a fact schema field (`subjectKey`, `predicateName`) as that field and says so in `aliasesApplied`; other names, such as a generic `value`, are refused.

Semantic advisor modeling suggestions remain advisory and do not auto-create facts. The proposition ledger is a mutation contract for current requirements: the advisor canonicalizes repeated identical normalized claims to one proposition at the first source occurrence; `kb_upsert` (dry run or real) still rejects source/hash/span drift, duplicate identities in a submitted ledger, omitted assertions, invalid `nonlogical` classifications, and modeled entries whose linked fact claim keys do not match. Review every proposition and still run `kb_check`; successful ingestion proves accounting integrity, not domain truth or contradiction safety.

### `kb_model`

Turn requirement prose into checkable structure without writing the KB. One
tool covers four read-only modes, selected by the required `mode` field; the
other fields are the inputs of the mode's catalog operation, and the result is
that operation's payload plus `mode`. Apply any returned plan with sequential
`kb_upsert` calls.

| `mode` | Catalog operation | CLI route | Use it to |
|---|---|---|---|
| `analyze` | `kb_semantic_advisor` | `semantic-advisor` | Get the clause ledger, grounding, ambiguity, and modeling suggestions for prose. |
| `requirement` | `kb_model_requirement` | `model-requirement` | Turn one claim (or a typed `logic` object) into a strict write set or rule plan. |
| `predicates` | `kb_suggest_predicates` | `suggest-predicates` | Rank ontology predicate schemas and get a predicate-fact plan or ontology-gap observation. |
| `test-plan` | none | `derive-test-plan` | Plan the tests of a requirement or ADR. |

`text` is required in every mode but `test-plan`, which takes `entityId`. A parameter that only another mode
accepts is ignored and named in the result's `warnings` (and text content),
with the equivalent parameter of the chosen mode when there is one
(`subjectKey` in mode `requirement` is `subjectHint` in mode `predicates`).
`kibi model --input -` accepts the same object on the CLI:

```bash
printf '%s\n' '{"mode":"analyze","text":"Sessions expire after at most 30 minutes."}' | kibi model --input -
```

#### `mode: "requirement"` (`kb_model_requirement`)

Model a normative requirement claim into a deterministic strict write-set or a validated `kibi.logic.v1` rule plan for contradiction-ready KB persistence. Accepts an LLM-supplied semantic claim (or a typed `logic` object) and returns a ready-to-apply sequence of `req`, `fact_kind: subject`, `fact_kind: property_value`, `rule_schema`, and `rule` entities with typed relationships. Raw Prolog is rejected.

High-confidence scalar claims (≥ 0.7) produce a strict write-set: one `req`, one `fact_kind: subject`, one `fact_kind: property_value`, and two typed relationships. A valid `logic` input produces a `rule_schema`, a `rule` with canonical JSON/full hash/semantic key, and `requires_rule`. A conditional clause ("X may happen only when C", "X only if C", "X must not happen unless C") without explicit claim fields is modeled the same way: when C is one comparison on one subject property ("the cart total is positive"), Kibi builds a `forbid` rule on the action with C as its exception (confidence 0.8). A conditional it cannot translate (several conditions, pronouns, relations) returns no observation and no strict facts: the plan is empty, or with `requirementId` a requirement update that records the clause as `ontology_gap`, plus an `unresolved_conditional_clause` warning asking for a typed `logic` rule. Other low-confidence claims (< 0.7) produce a single `fact_kind: observation` artifact tagged `review:ontology-gap` that does not enter the contradiction lane and carries no claim key (it does not ground the clause), plus a warning explaining how to retry with explicit claim fields.

**Parameters:**
- `text` (required): One atomic plain-language normative clause to model.
- `source` / `sourceFiles` (optional): Provenance used for stable IDs and references.
- `confidence` (optional): Claim confidence; values below `0.70` produce observation review output.
- `subjectKey`, `propertyKey`, `operator`, and `value` (optional as a complete set): Explicit semantic claim fields. When all are supplied, heuristic extraction is skipped.
- `provenance` (optional): Exact source anchor for the clause.
- `existingLogicClaims` (optional): Existing requirement claim keys. The returned req update merges the new key rather than replacing previously modeled clauses.
- `requirementId` (optional): The requirement the plan updates. The strict write set uses this id for the `req` step and its `constrains`/`requires_property` links instead of minting `REQ-AUTO-<hash>`; fact ids, `subject_key` and the claim key stay derived from the claim. A typed `logic` rule attaches its `requires_rule` link to it, and an untranslatable conditional records its `ontology_gap` on it.
- `logic` (optional): Typed `kibi.logic.v1` IR. Kibi validates range restriction, modalities, units, temporal bounds, closed-world negation, and resource-safe structure before returning a rule plan.

**Returns:**
A `writeSet` discriminated union:
- `isStrict: true` — includes `req`, `subjectFact`, `propertyFact`, `relationships`, and an `applyPlan` ready for sequential `kb_upsert` calls.
- `isStrict: false` — includes a single `observationFact` for non-normative or low-confidence input.

Also returns the stable `claimKey`, merged `logicClaims`, and `migrationWarning` when the workspace KB schema is outdated.

For strict claims, `vocabularyAlignment` reports how the clause subject was resolved against the existing KB vocabulary:
- `subject.decision` is `reuse_existing` or `declare_new`, with `subject.candidates` ranked deterministically (IDF-weighted token overlap over subject keys, subject titles, and titles of requirements already constraining each subject; requirement-derived subjects are never offered). When reusing, the plan links the existing subject fact through `constrains` instead of creating a duplicate subject fact, and `writeSet.subjectFact` names that fact: its `id` and its `source` (`.kb/facts/<id>.md`, the existing fact's own file). A heuristic subject converges onto the chosen existing subject; an explicitly provided `subjectKey` is kept, and a `subject_reuse_review` warning names the better existing subject when there is one. A declared new subject is tagged `vocabulary:new-subject`, and `subject_key_shape_review` fires when it is not dotted `component.aspect[.sub]`.
- `redundancyCandidates` lists existing claims on the same subject whose wording may state the same obligation, and `reviewPlan` holds an optional `review:possible-duplicate` observation step to record that for review. These are candidates, never verdicts; exact duplicates are reported by the deterministic `domain-redundancy` check.
- `stamps`, `fallbackUsed`, and `diagnostics` disclose the provider. The builtin provider is always available; an activated `kibi.vocabulary-alignment.v1` plugin (for example `@getkibi/plugin-jev`) may refine the decision in `replace`, `augment`, or `shadow` mode and falls back to builtin on any failure.

The modeling call is read-only. Applying its plan is a separate mutation and must follow the caller's authorization boundary. The write-set is deterministic and idempotent—the same claim produces the same stable entity IDs. Apply authorized writes through sequential `kb_upsert` calls.


#### `mode: "test-plan"`

Takes `entityId` (a requirement or ADR) instead of `text`, with optional `language` (`typescript`, `python`, `rust`, `prolog`), `limit` (1 to 200, default 12), `offset` and `uncoveredOnly`. It returns the plan described under [`kibi derive-test-plan`](cli-reference.md#kibi-derive-test-plan-entityid-alias-kibi-testgen): obligations, `upsertSpecs` to apply in order with `kb_upsert`, `activationSpecs` to apply once the drafted test passes, the symbols tests must not mock and a failing test template. It writes nothing.

#### `mode: "predicates"` (`kb_suggest_predicates`)

Suggest ontology predicate candidates for a prose requirement before an agent writes freeform ontology notes. Agents should spell out the requirement claim, call this mode, then either apply a returned `fact_kind: predicate` plan linked with `requires_predicate`, supply exact `argumentBindings` when a fitting schema still has unbound arguments, or record the returned `review:ontology-gap` observation when no predicate fits. The gap observation is a review note, not a semantic claim: it quotes the claim in `claim_text` without a `claim_key`, carries `review:ontology-gap` and `needs_schema_extension` in `tags` (a tag is not an entity, so no relationship points at it), explains in `document.body` that no predicate schema fits, and stays queryable by tag without entering the contradiction lane. Apply it with `kb_upsert` exactly as returned.

When a project-local schema declares `argument_constants`, bound values that are aliases are rewritten to their declared constant and any other undeclared value leaves that argument unbound, so the candidate lists the allowed constants instead of producing an applicable plan with a new atom. `kb_upsert` enforces the same vocabulary for predicate facts.

The tool ranks project-local `fact_kind: predicate_schema` facts when available and falls back to Kibi's built-in predicate catalog covering state, transitions, guards, exceptions, mutual exclusion, dependencies, ownership, retry policies, escalation rules, availability SLAs, notification routing, idempotency, data residency, audit logging, consent, lifecycle actions, conflict resolution, fallback behavior, batch operations, consistency rules, build constraints, environment safety rules, schema invariants, coding standards, migration boundaries, absence/removal requirements, offline behavior, release gates, platform consistency, preservation rules, abstraction boundaries, security configuration, ordered strategies, refresh policies, scoped authorization, documentation standards, warmup policies, visual layout rules, enforcement-location rules, reconciliation rules, throttling policies, persistence/save/discard behavior, accessibility, retention, resource constraints, feature gates, events, permissions, defaults, uniqueness, state memberships, temporal ordering, conditional behavior, rate limits, acceptance outcomes, reusable launcher contracts (`dependency_resolution_policy`, `ordered_resolution_strategy`, `resolution_failure_policy`, `process_delegation_contract`, and `failure_behavior`), plus consumer-escalated families for fail-closed authorization, deployment preconditions, data-migration sequencing, diagnostic visibility, mutation authority, request deduplication, async boundaries, canonical identifiers, responsive breakpoints, and operational pauses. Built-in candidates include usage hints (`use_when` / `do_not_use_when`) so agents can choose precise predicates instead of matching keywords blindly.

Candidate diagnostics are additive: each candidate may report `eligibility` (`eligible` or `rejected`), `rejection_reasons`, a conservative aggregate `binding_provenance` (the least-reviewable provenance across arguments), per-argument `binding_provenance_by_argument` (`explicit`, `extracted`, `inferred`, or `placeholder`), `applicability_score`, and deterministic score components. Retrieval and argument binding do not by themselves make a candidate applicable; negative evidence and margin-based abstention can reject weak or near-tied candidates. When no schema is genuinely eligible, the response uses `record_ontology_gap` and includes a non-null `recommendedPredicateSchema` draft with proposed name, ordered arguments, extracted bindings, unresolved bindings, rationale, and reuse scope for review. Draft schemas are never applied automatically.

**Parameters:**
- `text` (required): Prose requirement or claim to classify into ontology predicates.
- `requirementId` (optional): Existing requirement ID. When present, the response includes a `relationshipPlan` describing the `requires_predicate` link to attach after preserving existing requirement metadata.
- `source` (optional): Provenance/text reference for generated predicate facts or ontology-gap observations.
- `subjectHint` (optional): Canonical subject key the predicate is about. It binds the argument the schema names `subject`, wherever that argument sits; for a schema without a `subject` argument it becomes the planned fact's `subject_key`. Without it, a `requirementId` whose requirement `constrains` exactly one subject fact binds that fact's `subject_key` the same way (provenance `requirement`); with several subject facts their keys are listed first in the subject's `bindingHints[].examples`. A requirement without a subject fact leaves `subject` unbound; only free text without `requirementId` falls back to keyword guesses. For a requirement that is not written yet or constrains nothing, an explicit `subjectHint` is the planned subject: the candidate's `subject_key` is set from it and `subject_pairing` is computed against it, so the planned fact pairs with the subject fact once the requirement `constrains` it. The parameter is `subjectHint`, not `subjectKey` (a `mode: "requirement"` parameter): a parameter that belongs to another `kb_model` mode is ignored and named in `warnings` (`subjectKey is a mode: requirement argument; mode: predicates ignored it. Use subjectHint in mode: predicates.`).
- `maxCandidates` (optional): Maximum ranked predicate candidates to return.
- `minScore` (optional): Minimum candidate score; higher values make ontology-gap fallback more likely.
- `includeExistingSchemas` (optional): Include project-local predicate schema facts alongside built-ins.
- `schemaId` (optional): Select an exact reviewed built-in or project-local schema ID instead of accepting lexical rank order. An unavailable ID returns `resolve_schema_reference` with no write or ontology-gap plan.
- `argumentBindings` (optional): Exact values keyed by the candidate schema's ordered `argument_names`, taken from the claim text. Use this to resolve an incomplete candidate; unbound values are never emitted as an applicable predicate fact. A value that only repeats its own or another argument name (after snake-case normalization, for example `before_event: "before_event"`) unless the claim itself names it, or a bare stop word or trivial verb (`be`, `is`, `do`, `have`, `the`, `a`, ...), counts as a placeholder and leaves the argument unbound. `true`, `false` and the schema's declared `argument_constants` are always accepted.
- `polarityHint` (optional): Reviewed `assert` or `deny` override for negation-scope false positives. Use only after reviewing the complete claim and selected schema.
- `existingLogicClaims` (optional): Existing requirement claim keys. Returned relationship guidance merges the new key rather than replacing earlier clauses.

**Returns:**
- `candidates`: Ranked predicate suggestions with schema signature, usage hints, ordered `predicate_args`, `binding_status`, `unbound_arguments`, `canonical_key`, score, and rationale. With a `requirementId` that constrains subject facts (or, when nothing is constrained yet, an explicit `subjectHint`), `subject_key` is the subject the predicate is about (the value of its `subject` argument, or for a schema without one such as `permission_rule(actor, action, resource, decision)` the requirement's subject) and `subject_pairing` says whether that is one of the constrained subjects (`paired`, `unpaired`, or `not_required` when the requirement constrains none). An `unpaired` candidate is incomplete: its `unbound_arguments` include `subject` (or `subject_key` for a schema without a `subject` argument), because `kb_check` would keep reporting `strict-req-fact-pairing` after the link. The planned predicate fact records `subject_key` whenever it is known, so the strict lane pairs it with the subject fact whatever argument holds the subject. A value for an entity-, actor- or resource-like argument taken from the claim text that is longer than three words (a clause such as everything before the modal verb) is not a binding: it stays unbound with a `bindingHints` reason; short nouns still bind.
- `recommendedAction`: names the predicate state whether or not the claim is already grounded. `apply_requires_predicate` when the top or explicitly selected candidate fits, every argument is bound, the predicate pairs with the requirement's subject (see `subject_pairing`) and the claim is not yet grounded; `replace_grounding` when such a candidate fits but `requirementId` already grounds this claim (same `claim_key`) through `requires_property`, `requires_predicate` or `requires_rule`; `keep_existing_grounding` when `requirementId` already links a predicate fact with the recommended candidate's `canonical_key` (the same predicate tuple stated in other words, or the same claim again; the candidate's decision may still be inferred): nothing is written or swapped, and `existingGrounding[].matchedBy` says whether the fact matched by `claim_key` or `canonical_key`; `extend_requirement` when such a candidate fits and the claim is not grounded, but the stored requirement's proposition ledger (`semantic_inventory`) has no entry for this text: a requirement grounds only the propositions its prose states, so no fact is planned (it would stay unlinked) and the prose has to be extended with the clause (kb_model `mode: "requirement"`, or `kb_upsert` with the extended `semantic_text` and the ledger `mode: "analyze"` returns) before `mode: "predicates"` is called again; `provide_argument_bindings` when its schema fits but exact values are missing or the predicate is not about a subject the requirement constrains (the summary, `candidates[].unbound_arguments` and `bindingHints` list them, and a warning says when the schema does not name the requirement's subject); `resolve_schema_reference` when an explicitly selected schema is unavailable; `review_nonlogical` when the semantic advisor classifies the input as nonlogical (rationale, example, or subjective context); otherwise `record_ontology_gap`. `record_ontology_gap` is also returned when the top candidate is incomplete solely because the claim names no participant for its `actor`, `actor_scope`, `role` or `owner` argument (the value is empty, the requirement's subject key or a clause of the claim that opens with a gerund such as "Discarding a draft while …", and none of the argument's declared constants or schema example values occurs in the claim text): such a schema does not fit the claim, so the `review:ontology-gap` observation is planned in `applyPlan`, while the candidate stays in `candidates` as `incomplete` and `bindingHints` still explains the unbound argument. A claim that names a participant in other words, or an argument unbound for another reason (a value outside `allowedValues`, a value the claim does not contain), keeps `provide_argument_bindings`. A non-empty `existingGrounding` is the "already grounded" signal and lists the links found (`matchedBy`, the fact's stored `claimKey` and `canonicalKey`). When no hash-bound `plan` was compiled (the ledger lacks the claim, the requirement is not stored, or the call passed no `requirementId`), `decisionConflicts` lists the stored decision facts of current requirements that agree with the complete candidate on its key arguments and decide the opposite (`requirementId`, `factId`, `effect`, `proposedEffect`, `canonicalKey`), and a warning names each one; with a `plan`, its `contradictionAnalysis` carries the same information and `decisionConflicts` is empty. An already grounded claim never gets a predicate `applyPlan` or `relationshipPlan`, because a modeled claim takes exactly one grounding relationship and a second link fails the proposition-complete rule; on `replace_grounding`, `replacementPlan` gives the ordered swap (upsert the predicate fact, `kb_delete` the old grounding relationship, then upsert the requirement with the `requires_predicate` link) and `relationshipTarget` names the planned fact. Each step's `input` is a complete payload to apply unchanged: the requirement step restates the stored `title`, `status`, `priority` and `tags` (kb_upsert keeps the stored proposition ledger). The order is forced and the steps must run back to back: linking `requires_predicate` before the retraction is rejected because the claim would have two groundings, and between the retraction and the link the claim is ungrounded, so a `kb_check` in between reports `logic-coverage` for the requirement. If the last step fails, apply `replacementPlan.rollback`, which restores the retracted link. On `record_ontology_gap` the `review:ontology-gap` observation plan and `recommendedPredicateSchema` are returned even for a grounded claim, since the observation is not a grounding relationship.
- `structuredContent.actions`: A ready-to-apply `kb_upsert` payload for a completely bound top predicate fact, an empty list for an incomplete binding, or an explicit `fact_kind: observation` tagged `review:ontology-gap` and `needs_schema_extension`, with `claim_text`, `value_string`, `text_ref` (when `source` is given), a `document.body` and no relationships.
- `structuredContent.bindingHints`: On `provide_argument_bindings`, one entry per unbound argument of the recommended candidate: `argument`, `position`, `type` (from `argument_types`), `description` when the schema has one, `allowedValues` (the declared `argument_constants`) when the vocabulary is closed, `examples` (for `subject`, and for an `entity` argument of a schema without one, the requirement's constrained subject keys first; then constants, then the values at that position in the schema's `examples`; a `subject_key` hint, `position` -1, lists the constrained subject keys to pass as `subjectHint`), the rejected `currentValue` with its `provenance`, and a `reason`. A participant argument (`actor`, `actor_scope`, `role`, `owner`) is never offered the subject keys: the subject is what the claim is about, not who acts on it, and the planned fact already carries it as `subject_key`. An explicit binding of such an argument to a constrained subject key stays unbound (`placeholder`) with a reason, so the candidate cannot become `complete` through a vacuous actor; when the claim names no participant, the hint says so and points to `record_ontology_gap`, because a schema whose actor the claim never names does not fit the claim. Bind from the claim text using these instead of copying field names. Also returned on a `record_ontology_gap` that was decided for a matched but unfitting candidate; empty for every other action. Built-in schemas close the arguments with a natural vocabulary: `trigger` of `commit_action`, `discard_action` and `transition` (`escape`, `cancel`, `submit`, `navigation`, `click`, `timeout`), `decision` of `permission_rule` and `scoped_authorization_rule` (`allow`, `deny`), `policy` of `refresh_policy_rule` (`automatic`, `manual`, `on_demand`), `decision` of `environment_safety_rule` (`allowed`, `forbidden`, `read-only`), `operator` of `resource_constraint`, `unit` of `retention_policy` (`days`, `months`, `years`), `action` of `coding_standard_rule` (`use`, `avoid`) and of `lifecycle_rule` (`archived`, `deleted`, `expired`). A claim that names a constant in other words (`times out`, `must be denied`) binds it, and aliases such as `navigate` converge onto the constant.
- `structuredContent.replacementPlan`: On `replace_grounding`, the ordered `steps` (write the predicate fact, `kb_delete` the old grounding link, upsert the requirement with `requires_predicate`), a `rollback` upsert that restores the old link, `instructions`, and `expected`: `kbCheckAfterStep` lists the `kb_check` findings for the requirement after each step by rule name (`[[], ["logic-coverage", "strict-req-fact-pairing"], []]`: between the retraction and the link the claim is ungrounded and its subject fact unpaired, so both rules fire), `kbCheckAfterLastStep` is `[]`, and `rollbackWhen` is "kb_check after the last step is not clean". Violations carry the rule as `rule`, quality diagnostics as `rule.<name>`.
- `structuredContent.relationshipPlan`: When `requirementId` is supplied and a predicate fits, the req -> fact `requires_predicate` link plus the merged `logicClaims` manifest to apply after querying/preserving the existing requirement entity. This is separate from `applyPlan` so the tool never emits a foreign-source relationship that `kb_upsert` would reject. `structuredContent.relationshipTarget` names the planned predicate fact id (`FACT-PRED-…`) that the `requires_predicate` link must target; `candidates[].id` (`SUGGEST-…`) values are never relationship targets.
- `structuredContent.plan`: When `requirementId` is supplied, the candidate is complete and the claim is not yet grounded, the hash-bound `kibi.compile-plan.v1` behind `applyPlan` and `relationshipPlan`: step 1 writes the predicate fact, step 2 upserts the requirement with its stored title, status, priority, owner and tags, the merged `logic_claims` manifest and the `requires_predicate` link. Apply it with `kb_apply_plan` (`approvedPlanHash: plan.planHash`): both steps are validated together and committed in one transaction, and the requirement's authored body is kept. `plan.contradictionAnalysis` is the what-if over the current KB plus these steps, so a decision conflict with a permission fact that is already stored (an allow and a deny on the same key) is reported here before any write; the plan is then `blocked`, a warning names the witnesses, and `applyPlan` still shows the fact. `null` when no plan applies (incomplete binding, already grounded, no `requirementId`, or the requirement is not stored; a warning says why) and for ontology-gap observations, which `kb_upsert` applies as before.

**Example:**
```json
{
  "mode": "predicates",
  "text": "When the user navigates away with unsaved annotation edits, the editor must auto-save the draft and return to idle mode.",
  "requirementId": "REQ-EDITOR-004",
  "source": "requirements/editor.md#L12",
  "subjectHint": "editor.annotation"
}
```


#### `mode: "analyze"` (`kb_semantic_advisor`)

Analyze requirement prose without mutating the KB. Use this before constructing a `kb_upsert` payload when you have raw requirement text and want modeling suggestions.

**Parameters:**
- `text` (required): Requirement prose to inspect.
- `type` (optional): Entity type context. Currently `req` is supported.
- `id` (optional): Requirement ID used for draft relationship guidance.
- `title` (optional): Requirement title for draft apply plans.
- `source` (optional): Provenance for draft suggestions.
- `status` (optional): Requirement status for draft suggestions.
- `clauses` (optional): Caller-reviewed atomic proposition split. Use it when a sentence contains multiple obligations, conditions, exceptions, definitions, or qualifiers. Each clause must be a verbatim fragment of `text` (whitespace layout, a leading list marker and closing punctuation may differ); a clause that does not occur in `text`, such as a paraphrase, fails the call with `VALIDATION_FAILED` naming the clause.
- `interpretations` (optional, maximum 3): Typed `kibi.logic.v1` alternatives with `claim_key`, `claim_text`, and `ir`. Kibi canonicalizes and structurally compares them; materially different valid alternatives remain unresolved and confidence never selects one.

**Returns:**
- `structuredContent.receipt`: Semantic advisor receipt with detected signals, a proposition ledger (`propositions[]`), a versioned `inventory_contract` containing the semantic source field and SHA-256 hash, typed interpretation results, deterministic shadow cues, modeling suggestions, candidate lane, payload hash, and suggested next tools.
- `structuredContent.warnings`: Non-blocking warning strings explaining why the prose is not yet contradiction-checkable.

The receipt returns stable provenance `claim_key` values, `claim_text`, exact UTF-8 byte spans, per-clause suggestion indexes, and a `logic_coverage` manifest comparison. Proposition statuses are `modeled`, `ambiguous`, `ontology_gap`, `nonlogical`, or `missing`; an assertive span is never silently dropped. Observation apply plans carry their review category in `tags` (for example `review:ambiguity` or `review:ontology-gap`; a tag is not an entity, so no relationship points at it) and a `document.body` that quotes the prose, so `kb_upsert` accepts them as returned; they remain outside contradiction checks. Suggestion kinds include `strict_property`, `predicate`, `rule`, `ambiguity_observation`, and `ontology_gap`. Supported deterministic suggestions include multi-claim prose, cardinality, thresholds with units, retention/expiry durations, booleans, enum sets, permissions and prohibitions, defaults, uniqueness constraints, state memberships, state transitions, exception rules, mutual exclusion, dependency rules, ownership, retry policies, escalation, availability SLAs, notification routing, idempotency, data residency, audit logging, consent, lifecycle, conflict-resolution, fallback/degradation, batch constraints, cross-entity consistency, conditional behavior, temporal ordering, comparative numeric constraints, rate limits, and ambiguity observations.

For exact predicate suggestions, the receipt `candidate_lane` and `suggested_next_tools` follow the generated suggestion rather than the weaker signal heuristic. For example, a lifecycle rule containing a number still routes to `kb_suggest_predicates` (`kb_model` mode `predicates`), not `kb_model_requirement` (mode `requirement`), when the advisor can ground it as a predicate fact. These receipt fields name catalog operations; see [the mapping table](#catalog-operations-mcp-calls-and-cli-routes).

### `kb_query`

Retrieve entities by `type`, `id`, `tags`, or `sourceFile`, or ask typed questions about modeled facts. Supports limit and offset pagination.

**Entity filters:**
- `type` (optional): Entity type (`req`, `scenario`, `test`, `adr`, `flag`, `event`, `symbol`, `fact`)
- `id` (optional): Entity ID (exact match)
- `tags` (optional): Tag list for filtering
- `sourceFile` (optional): Source-file substring filter
- `limit` (optional): Maximum number of results
- `offset` (optional): Number of results to skip
- `fields` (optional, default `summary`): without `id`, rows carry the summary fields (id, type, title, status, source and the like, plus `firmness`); `full` returns every front matter field. A query with `id` always returns the full entity.
- `includeBody` (optional, default `false`): with `id` only, also return the entity's authored Markdown body

When the page shows one to five firm current requirements, the result also carries `otherRules`: up to five other current requirements linked to the same code path, each with `id`, `firmness`, a one-line `statement`, its `reason` (the purpose sentence of its recorded reason; absent when none is recorded) and `via` (`same_file`, `call` or `setting`, with the symbol and file). The same code path is the file the firm requirement's symbols are in, plus the symbols its code calls and the settings it reads. The listing stays within 1,500 characters, is ranked as the read hooks rank their rows, and is left out when there are no others. `nextActions` then holds one `ask_person` entry: ask the person one question that names every requirement in the list the change touches. `kb_search` adds the same `otherRules` and `ask_person` entry when its first result is a firm requirement (there the entry's `reason` points to `requirementIds`, firm requirement first, for the other rules' ids instead of repeating them), and `kb_review_firm_edit` when it records a review of one.

**Returns:**
Array of matching entities (`entities`) with deterministic ordering and the total `count`, cut to the [result size budget](#result-size-budget).

Entity rows carry front matter only. With `includeBody: true` the answer adds `body: { id, path, text }`: the prose after the front matter of the entity's authored document, so an agent can see and correct a statement the body makes that the fields do not; `kb_upsert` `document.body` replaces it. `text` is `null` when the entity has no authored Markdown document inside the workspace (a symbol, for example), and a body longer than 32 000 characters is cut with `truncated: true`. `includeBody` without `id` is refused. An `id` lookup that finds the entity without `includeBody: true` ends its text with a one-line hint to pass it.

**Example:**
```json
{
  "type": "req",
  "sourceFile": "src/auth/login.ts",
  "limit": 20
}
```

**Typed fact questions:** instead of searching prose, ask the KB about the facts it models. These filters apply to `fact` entities only and cannot be combined with `id`, `tags` or `sourceFile`.

- `factKind`: list facts of one kind (`subject`, `property_value`, `predicate`, `predicate_schema`, `observation`, `meta`, `rule`, `rule_schema`) with their typed fields. `factKind: "predicate_schema"` is the catalog of askable predicates: each row names the predicate, its argument names and types, declared `argumentConstants`, key arguments, examples and how many facts use it. Every row carries `id`, `builtin` and `stored`: a project schema is a stored entity (`builtin: false`, `stored: true`, its `id` answers `kb_query({ "id": ... })`); a built-in decision predicate such as `permission_rule(actor, action, resource, decision)` appears with `builtin: true`, `stored: false` and the catalog `id` that `kb_model` accepts as `schemaId` (`FACT-SCHEMA-PERMISSION-RULE`), which no stored entity carries, so a `kb_query` by that id returns nothing.
- `predicate` (+ optional `namespace`): every stored fact of that predicate. Narrow it with `where`, an order-free object of argument name to value resolved through the schema (`{"actor": "admin", "decision": "allow"}`), or with positional `args` where `null` matches anything. `polarity` keeps `assert` or `deny` facts, `scope: "current_requirements"` keeps only facts a current requirement requires, and `distinct` names an argument whose distinct values are counted. Rows carry `arguments` (named), `polarity`, the effective `effect` (`allow`/`deny`) for decision predicates, the `canonicalKey`, `claimText` and the requirements that require the fact with their current/superseded status.
- `subjectKey` (+ optional `propertyKey`): the strict property facts stated about a subject, each with `operator`, `valueType`, `value`, `unit` and the requirements that require it; `subjectFacts` names the subject fact itself.

`where`, `args`, `polarity`, `distinct`, `namespace` and `propertyKey` refine one of those three questions and are refused with a message when sent without one or with the wrong one, and `kb_query` rejects positional `args` that do not cover the predicate's full arity. Every typed answer returns the rows in `entities` plus `factQuery`: the `mode`, the question as understood, the `schema` used, `distinct` counts, `suggestions` (when nothing matched a `where`, the values that do exist per bound argument), `warnings` (an argument name the schema does not declare, with the declared names) and `next`, the exact follow-up `kb_query` calls that make sense, so the agent never has to guess the next step.

```json
{ "predicate": "has_role", "where": { "user": "alice" }, "distinct": "role" }
```
answers "how many roles does alice have?" with the facts and `factQuery.distinct.values`;
```json
{ "predicate": "permission_rule", "where": { "actor": "admin" } }
```
answers "what may an admin do?" with each rule's `effect`;
```json
{ "subjectKey": "user.role_assignment", "propertyKey": "max_roles" }
```
answers "what is the role limit?" with the operator and value. Start from `{ "factKind": "predicate_schema" }` when you do not know the predicate names. `kb_search` answers already point here: each linked fact in the answer layer carries its typed `claim` (`has_role(alice, admin)`, `user.role_assignment max_roles lte 2`) and, when the search sets `fields: "full"`, the `ask` call that reproduces the fact's own tuple: `{ "subjectKey", "propertyKey" }` for a property fact, `{ "subjectKey" }` for a subject, and for a predicate fact the predicate (with its `namespace` when it is not `default`) plus `where` over its key arguments when a project `predicate_schema` or the built-in signature declares them (the schema's `key_arguments`, else the argument named `subject`, else the first argument: `{ "predicate": "has_role", "where": { "user": "alice" } }`, `{ "predicate": "permission_rule", "where": { "actor": "admin", "action": "read", "resource": "analysis_request" } }`), otherwise its full positional `args`. Pasted, the call returns that fact and only the facts sharing those key arguments.

### `kb_search`

Ask the KB a question or search it. The default `intent-v1` ranking accepts natural-language questions ("what governs checkout rounding?"), deterministic host-agent facets, and changed-code source locations. Without a `type`, or with `type` `req` or `adr`, it ranks decisions (requirements and ADRs): each decision is credited with the words of the facts it links and of the symbols that implement it, scored with BM25 over its title, statement and those words, and given a scope first: **in** this workspace when it is linked to a file that exists here or comes from a knowledge source with at least two decisions linked here, **in another scope** when it is linked only to files that do not exist here (counted in `queryAnalysis.otherScopes`, never shown as a card), **distant** when it comes from a knowledge source of at least three decisions none of which is linked here (half its score) and **unscoped** otherwise (85% of its score). Superseded and deprecated decisions rank at half their score and closed ones at three quarters, below a current decision that matches as well. A superseded decision is folded into the current end of its chain, and a decision whose title shares at least 80% of its words with a higher-ranked one is folded into it unless either is firm or only one is negated; a folded decision stays listed on its card. With a scenario, test, fact or symbol `type`, the same mode ranks rows of that type with facets, source evidence, graph boosts and abstention below `minScore`. Set `rankingMode: "legacy"` for the older lexical ranking.

**Parameters:**
- `query` (required): Free-text query. `question` is accepted in its place when `query` is absent; it is not listed in the advertised schema.
- `type` (optional): Entity type filter
- `limit` (optional, default `5` decision cards, or `10` rows of another type): Maximum number of ranked results per page; `count` and `truncated` say when to page with `offset` or raise it
- `offset` (optional): Number of results to skip
- `rankingMode` (optional): `intent-v1` (default) or `legacy`
- `answer` (optional, default `true`): Intent mode, first page only. Adds the answer layer described below.
- `hints` (optional, default `true`): Intent mode over decisions. Fuses the meaning ranking of a `kibi.search-hints.v1` provider (the bundled search hints plugin is on by default) and, on the first page, lists decisions related by meaning in `queryAnalysis.hints`, described below. `false` ranks by words alone.
- `semanticFacets` (optional): Host-provided `actors`, `actions`, `objects`, `constraints`, or `aliases` arrays
- `sourceLocations` (optional): Workspace-relative `{path, line?, column?, symbol?}` locations for changed code. The symbols at those locations match, and so do the requirements they `implements`, even when the question shares no word with them (their `sourceMatches` name the implementing symbol with `distance: 3` and the reason `implemented at the source location`).
- `minScore` (optional): Intent acceptance threshold between `0` and `1` for scenario, test, fact or symbol rows; defaults to `0.18`
- `fields` (optional): `summary` (default) or `full`

**Returns:**
Ranked results. `count` is the number of matches in the whole ranking, before `limit` and `offset`; `returned` is the number of rows on this page; `truncated` says whether more pages remain.

A decision search returns decision cards. Each row carries its `entity` (`id`, `type` and `status`, and, without `fields: "full"`, `title` and `firmness: "firm"` only when the `line` does not spell them out: the line starts `<id> [firm] [<status>]: <title>`, and the entity keeps the title when the line is clipped or the title contains ` — `, ` (` or a line break; `status` is left out when the line tags it, as it does for closed and superseded decisions), `score`, `reasons` (the card's evidence, such as `linked to <file>` or `owns <symbol>`), `line` (the card as one line of at most 300 characters: id, firmness, title, statement and strongest evidence, plus `+N similar` for folded decisions), `scope` (`in`, `unscoped` or `distant`) and, when decisions were folded into it, `folded`. The text answer is the card lines. A card whose statement the `answer` already quotes carries only its `entity` `id`, `type` and `title`, its `score` and its `reasons`; `fields: "full"` returns every card with its whole entity. `queryAnalysis` has `rankingMode`, `unit: "decision"`, `decisionCount`, `fused` (whether a meaning ranking was fused in), `weak`, `abstained` (no decision shares a word of the question), `coverage` (the share of the question's weight the best card covers), `uncoveredTerms` (the question's words no returned card contains) and `otherScopes` (`count` and the leading `ids`).

An answer none of whose cards covers at least half of the question's weight is weak: it names no governing requirement, keeps the cards as the nearest decisions, and carries `notes` saying the missing match is not evidence that nothing governs the question. A decision folded into a card governs only when its own words cover half the question too.

Rows of another type carry identifying metadata only, `id`, `type`, `title`, `status`, `priority`, `tags`, `source`, and `updated_at`, alongside their `score`, `reasons`, `snippet` and `evidence` for matched facets, source locations, and normalized score; with `fields: "full"` it also lists `graphPaths`. Their `queryAnalysis` has candidate/accepted counts, top score, `topTwoMargin`, `topRivalMargin`, ranking mode, `abstained` and `ambiguous`. `ambiguous` reads `topRivalMargin`: the margin between the top match and the best match it is not linked to in the traceability graph. A **negative-path fact** (a fact that a scenario expecting `rejection` or `error` assumes and on which no requirement grounds a claim) describes a situation that must not happen; its row carries `negativePath` (`polarity: "forbidden"` and `guards`), the text names it as a forbidden situation, and it ranks directly below a requirement it guards that matched as well. An abstention's text says to ask again in the words and language the KB is written in. In both modes a code identifier in the question is read word by word (`canExport` as `can export`), and a path the call also passes in `sourceLocations` is dropped from the question's words. A question about contradictions or conflicts also gets a text pointer to `kb_check` with `domain-contradictions` (stored requirements) and to `kb_model` mode `predicates` or a `kb_upsert` dryRun (a proposed rule).

Every response carries `branch`, the Kibi branch whose store was searched (`null` when the runtime attached none), whatever the result count. When that store was never compiled for the branch (a new branch created without the `post-checkout` hook) while `.kb/` holds authored sources, the response also carries `branchStore` (`state: "not_compiled"`, `code: "branch_store_not_compiled"`, `path`, `detail`, `remediation.command_argv: ["kibi", "sync"]`) and the text says to run `kibi sync` before relying on the results: an empty result from that store says nothing about the authored requirements. When a compiled store is confirmed stale for the query (with auto-sync off or after uncompiled `.kb/` or requested-path drift), `kb_search` and `kb_query` carry `meta` (`syncState: "stale"`, `dirty: true`, `staleReasonCount`, `staleReasons`), a `branch_store_stale` warning diagnostic in the envelope, and a stale-store warning note in `content[0].text` (kept even when `kb_query` results are budget-truncated).

On the first intent-mode page, `data.answer` (`kibi.search-answer.v1`), the first key of the result, ahead of the ranked cards and `queryAnalysis`, with `governing` first inside it and each requirement opening with its `id`, `title`, `statement` and `why`, turns the matches into what an agent asking "what governs this?" needs:

- `governing`: current requirements matched by the query or linked to a matched entity, a closed requirement after a current one reached as well (its score carries the same three-quarter factor). A superseded requirement's replacement is added with `via: "supersedes <id>"` only when the superseded requirement scored at least 0.8 of the best candidate's score, so a weak match on an old requirement does not fill a slot with its replacement. Each has its `id`, its `title` (left out, without `fields: "full"`, when the `statement` begins with it, whitespace runs collapsed: the title is then that opening), `score`, `via` (how it was reached), `statement` (what it says: its `semantic_text`, else the statement its body derives, at most 300 characters; absent when neither holds prose), and its linked `facts` (with `factKind`, and for typed facts the `claim` they state; with `fields: "full"` also the `kb_query` call in `ask` that selects the fact by its own key arguments, as described under `kb_query`), `scenarios`, `tests`, and `adrs`. Facts list a fact the query matched first, then the facts grounding a clause (`requires_*`), then the constrained subject, at most eight per requirement; when more are linked, or the byte bound cut some, `moreFacts` gives the `count` left out and the `ask` (`kb_query` by the requirement's `id`) that lists every link. Tests include those that verify the requirement's scenarios; each test's `via` is `direct` or the scenario it was reached through. Each requirement also carries:
  - `why`: its recorded reason. `{ "recorded": true, "text", "from" }` takes the first that holds prose: the `rationale` field (`from: "rationale"`), a Why, Rationale or Context section (`section`; one that says "Reason not stated" holds none), a "Why this changed" section (`why_this_changed`), then the decision of a linked current ADR (`adr`). A line or list item that only notes a split or supersede ("Split from REQ-…", "Superseded by …", "Supersedes …", "Replaces …", "Replaced by …") is not a reason. `text` is shown whole up to 1,200 characters; a longer reason keeps its opening and closing sentences and `cut` (directly after `text`) names the sentences left out and the `kb_query` call that shows it whole. `text` is left out only when the answer was cut to its byte bound, and `cut` then says so. A reason from the requirement itself also carries `said`: `by`, the person who approved it (`origin.approved_by`) or else the origin's kind (`human`, `agent` or `import`), and `on`, the date the origin was recorded; a migration origin names neither. `{ "recorded": false }` means none of them records a reason; an agent asked why says so instead of supplying one. `{ "recorded": false, "gaveNone": true }` means the person's answer, that they gave none, is on record ("Reason not stated"); the "Reason not stated" an import writes as a placeholder is no answer unless the requirement cites the person's words as `approval_ref`, so it reads as `{ "recorded": false }` and `kb_check` warns about it.
  - `restsOn`: what it rests on (`rests_on`), in the words of whoever stated it, when it records any. A cut reason keeps its closing sentence after an ellipsis, since a reason often ends on what it rests on.
  - `earlierReasons`: for a requirement that supersedes others (up to four), `{ "id", "reason" }` for each, with the reason it recorded; an entry without `reason` records none and reads "reason not recorded" wherever it is shown. `kb_query` of the requirement carries the same list, and says it in its text.
  - `verdict`: what the existing checks report about it. `status` is `contradiction` (a domain-contradiction witness names it), `infeasible` (a scenario-feasibility witness: a success scenario it specifies assumes a value a current requirement forbids, or it forbids another requirement's scenario), `unknown` (only `unknowns` below), or `none`. `witnesses` lists each blocking finding with its `check`, `status`, the other requirement (`with`), the `scenario`, the `facts` involved and a `detail`. `none` means no check named the requirement, not that it is proven; proof-ladder status stays in `kb_coverage`.
  - `exceptions`: requirements that `exempts` it, each with `approvedBy` when a human approved the exception.
  - `unknowns`: what the checks could not decide, each with a `kind` and `detail`: `contradiction_unresolved` (a rule overlap the checks could not classify), `feasibility_unknown` (a success scenario whose assumptions no current requirement constrains), `unresolved_proposition` (a clause still `ambiguous` or an `ontology_gap`), `analysis_incomplete` (no complete clause ledger), or `verdict_unavailable` (the checks could not run).
- `rationale`: ADRs that explain the decisions, each with its `source` path and an `excerpt`: the opening sentences of its Decision section (falling back to Rationale, then the first paragraph) and, when cut, its closing sentence after an ellipsis, at most 280 characters.
- `notGoverning`: superseded or deprecated requirements, with `supersededBy` when known and their recorded `reason` (`reason not recorded` when they record none). They are listed so they are never read as current policy.
- `observations`: observation/meta facts, labelled as notes rather than rules.
- `ungoverned`: matched facts, scenarios, symbols and tests that no requirement owns (a fact that a requirement's scenario assumes, such as its failure side, is lifted to that requirement instead), each with its `type`, its 1-based `rank` in the results and, for typed facts, the `claim` (and with `fields: "full"` the `ask`) above. An unlinked predicate fact that states the same predicate and key arguments as a governing requirement's fact, with another value or polarity, carries `overriddenBy` (`fact`, `requirement`, `claim`) naming the fact that holds, and the `note` names the pair. A negative-path fact listed here (no current requirement specifies the scenarios that assume it) carries `negativePath` and a title prefixed `Forbidden: `. When the top-ranked match is one of them, the `note` says so first: the `governing` list, if any, was reached through lower-ranked matches and is not the top match's requirement.
- `scope`: the KB the answer was computed from: `branch`, `snapshotId`, `syncedAt`, `syncState` (`"fresh"`, `"stale"`, or `"unknown"`), and, when stale, `staleReasonCount`.
- `truncated`: `true` only when a governing requirement's `statement` or reason was shortened, or a governing requirement was left out. Evidence left out is counted in `droppedEvidence` and does not set it. The whole answer stays under 16 KB. When it must shrink, Kibi removes in this order: look-alike (`ungoverned`) and superseded (`notGoverning`) rows, `observations`, ADR excerpts, then each governing requirement's `tests`, `scenarios`, `exceptions` and extra `facts` (last requirement first), then its other evidence; a verdict keeps its `status` when its witnesses are dropped. A requirement's `id`, `title`, `statement` and reason go last, and only when they alone exceed the budget. A reason longer than 1,200 characters carries `cut` directly after its `text`, naming the `kb_query` call that returns it whole.
- `droppedEvidence`: the number of evidence entries (matches beyond the first ten, look-alike or superseded rows, observations, linked facts, scenarios, tests, exceptions and witnesses over a limit or cut to fit) the answer left out.
- `note`: how to read the layer. An empty `governing` list is not evidence that nothing governs the change.

The answer layer is graph traversal plus the existing checks scoped to the governing requirements: discovery, not proof. Use `kb_check` and `kb_coverage` for full consistency and proof status. Pass `answer: false` to skip it.

When a `kibi.search-hints.v1` provider is active (the bundled `@getkibi/plugin-search-hints` unless the project configured another provider or listed it in `kibi.declinedPlugins`), every decision search asks it to score each decision and each scenario, test and fact a decision links (`specified_by`, `verified_by`, `constrains`, `requires_*`, and the facts its scenarios assume), up to 50,000 entities. Each decision's credited similarity, the mean of its two best scores among its own text and its linked entities, is fused with the word ranking by reciprocal rank at weight 0.5. On the first page `queryAnalysis.hints` has the `provider` stamp (with its `model`) and `items`: up to seven decisions related by meaning that are not a card or folded into one, each with `id`, `title` and `score`, the mean of its two best scores among its own text and its linked entities, highest first. A decision scoring below 0.27 is not listed. Superseded decisions and decisions in another scope are never listed, and the text names the items in one sentence. Shadow providers appear under `shadow` only, and `diagnostics` names a provider that failed, timed out, returned an invalid result or could not load; the search then ranks by words alone. Read a listed decision with `kb_query` before relying on it. Pass `hints: false` to rank by words alone.

When the meaning ranking was fused and a `kibi.search-rerank.v1` provider is ready (the bundled `@getkibi/plugin-search-rerank` once its ONNX runtime and model are downloaded), the ten leading cards are reordered by a cross-encoder before the page is cut. `queryAnalysis.rerank` then has the `provider` stamp, `applied`, an advisory `confidence` (`governing`, `weak` or `low confidence`) on the first page, and `diagnostics` when the provider failed. A label hides no card. See [plugin development](plugin-development.md#search-rerank-plugin).

When the first page of an intent answer abstained or is weak and lists no decision related by meaning (hints are off, declined, failed or empty), the envelope's top-level `nextActions` (not repeated in `data`) holds a `kb_query` of the requirement titles (of the `type` filter when one is given), `required: false`: a missing match is not evidence that nothing is recorded, and the titles show the words to search with. A weak decision answer and an abstained typed answer also carry `notes` with that sentence, so the advice does not depend on the text digest. A file path written in the question adds a `kb_search` action that repeats the question with that path as `sourceLocations`, and a question about contradictions adds a `kb_check` action with `rules: ["domain-contradictions"]`. These mirror the advice in the text and do not change when it is given.

**Example:**
```json
{
  "query": "what governs the login flow?",
  "type": "req",
  "limit": 10
}
```

### `kb_compile_intent`

Compile complete post-change intent into a deterministic, snapshot-bound plan without mutating the KB. The compiler reuses intent-aware discovery and the semantic advisor, accounts for every proposition, checks current contradiction witnesses, proposes canonical traceability links, and emits dependency-ordered `kb_upsert`-style steps only for resolved typed claims. A conditional clause ("only when", "only if", "must not ... unless") on one subject property compiles to a `forbid` rule linked by `requires_rule`; one the advisor cannot translate stays an `ontology_gap` proposition and the plan `needs_resolution`.

**Parameters:**
- `intent` (required): Complete desired behavior, not a patch fragment.
- `context` (required when the plan creates a new requirement, otherwise optional): Why the requirement exists, who asked and constraints, in the requester's words. Rendered as the `## Context` section of the requirement body; on update the statement is replaced and every existing context section is kept byte for byte unless `context` (or the source) is supplied, which replaces that section; a missing value is a validation error naming the field. Write "Reason not stated" rather than inventing one.
- `sourceExcerpt`, `sourceReference` (optional): A verbatim quote and where it came from, rendered as a blockquoted `## Source` section.
- `mode` (required): `create` or `update`.
- `requirementId` (optional): Exact update target; automatic update selection is gated by score and runner-up margin.
- `title`, `clauses`, `semanticFacets`, `sourceLocations`, `interpretations` (optional): Context for title, proposition decomposition, host-agent facets, changed-code evidence, and typed rule IR.
  Each `clauses` entry must be a verbatim fragment of `intent` (whitespace may differ); a clause that does not occur in `intent` fails the call with `VALIDATION_FAILED` naming it, instead of producing a proposition over unrelated text.
- `scenarioDrafts`, `testDrafts` (optional): Draft traceability artifacts. Each draft's `body` is carried as the step's `document.body`, not as an entity property. Tests are linked through scenarios with `verified_by` (the scenario step carries the link, and tests are ordered before the scenarios that link to them; the requirement step carries `specified_by`); when multiple scenarios are supplied, each test must declare stable `scenarioIds` (a single scenario remains backward-compatible). Draft tests default to ancillary `integration`/`internal` evidence; explicitly declare `end_to_end`/`consumer` when that is the intended proof-bearing scope.
- `proposalDecisions` (optional): Explicit `accept`/`reject` decisions for returned traceability proposals; pending proposals are excluded from executable steps.
- `conflictReviews` (optional): Your verdict on each `contradictionAnalysis.reviewCandidates` entry of an earlier compile, as `{requirementId, verdict: "conflict" | "no_conflict", note?}`. A `conflict` verdict makes the outcome `conflict` and the plan `blocked`; a `no_conflict` verdict clears that candidate. A verdict may name a current requirement discovery did not rank; one that names no current requirement is ignored with a diagnostic.

**Returns:**
`kibi.compile-plan.v1` with `planHash`, status (`ready`, `needs_resolution`, or `blocked`), branch/KB/workspace snapshot bindings, discovery candidates, proposition ledger, contradiction analysis, traceability proposals, dependency-ordered steps, source before-hashes, and diagnostics. The plan is a review artifact; it is not a mutation request.

Every non-symbol step of a `ready` plan carries `document.path`, the authored document `kb_apply_plan` writes that entity to (the same canonical path `kb_upsert` would pick). The requirement's document is the first `sourceLocations` entry when it is a `.md`/`.mdx` file outside `.kb/`, otherwise its existing document or `.kb/requirements/<id>.md`; its `document.body` is the intent, then `## Context` with `context`, then `## Source` when `sourceExcerpt` or `sourceReference` is given, and `semantic_text` is written explicitly so the context never changes the checked meaning. Code `sourceLocations` are evidence only and are never write targets. `sourceWrites` is empty for compile plans. A step that cannot be applied as written (it fails entity validation or its document path cannot be resolved) makes the plan `needs_resolution` with the diagnostic `A plan step cannot be applied as written: …`.

`contradictionAnalysis` stages the plan in a rolled-back transaction and compares it with the current KB: `introduced`, `removed` and `unchanged` list full contradiction and scenario-infeasibility witnesses (kind `property`, `predicate`, `rule` or `scenario_feasibility`; a scenario witness carries `scenario`, `requirements`, `assumedFacts` and `requirementFacts`). Any introduced contradiction or infeasible scenario makes the plan `blocked`, whichever requirements it names; a pre-existing one blocks only when it names the target requirement. `witnesses` lists the ones that decided `outcome`.

`outcome` is `no_conflict` only when the check could decide. The checker compares only requirements with a logical representation (`constrains`, `requires_property`, `requires_predicate` or `requires_rule` links), so no witness does not mean no conflict. `reasons` lists what it could not check, each with the ids involved: `unmodeled_target` (claim keys of target propositions that are `ontology_gap` or `ambiguous`), `unmodeled_related` (related current requirements from discovery that have no logic, when the target is modeled) and `analysis_unavailable` (the staged check could not run). Any reason makes the outcome `unresolved`. `reviewCandidates` lists up to five related current requirements (discovery score at least 0.1; any related requirement when the target is unmodeled, only prose-only ones otherwise), each with `requirementId`, `title`, the `sentence` sharing the most terms with the intent, its `statement`, `score`, `modeled` and `review` (`pending`, `conflict` or `no_conflict`). `nextAction` tells the agent what to do while the outcome is not decided: compare the pending candidates and compile again with `conflictReviews`, resolve a conflict it reported (ask the human which rule holds, then supersede or change the requirement, or change the intent), or model the unmodeled claims. Pending reviews do not change the plan status: a plan with a modeled target stays `ready` with the outcome `unresolved` and the diagnostic `Contradiction check incomplete: …`, and becomes `no_conflict` once every candidate is reviewed `no_conflict`. A plan with an unmodeled target is already `needs_resolution`, and its outcome stays `unresolved` after review, because a review is not a logical check.

**Example:**
```json
{
  "intent": "Customer data must be retained for 7 years.",
  "mode": "create",
  "sourceLocations": [{"path": "src/retention/policy.ts", "symbol": "retentionYears"}]
}
```

### `kb_apply_plan`

Apply an approved `kibi.compile-plan.v1` after revalidating its canonical hash, branch/KB/workspace snapshots, source before-hashes, and entity/relationship shapes. Every step runs through the same validation chain as `kb_upsert` (schema, proof receipts, relationship sources and targets, strict-lane pairing, supersedes direction, proposition-complete ingestion, grounding claim keys, predicate argument vocabulary), with entities and relationships created by earlier steps treated as present, and the whole plan is staged in a rolled-back transaction before the first write; a plan whose staged state introduces a contradiction or an infeasible success scenario is refused with nothing written.

A compile plan then applies all-or-nothing:

1. Before the first write, Kibi writes a durable journal (`plan-apply-<hash>`) next to the branch store (under `.kb/recovery/plan-apply/` until the store exists). The journal records the plan hash, the exact before and after bytes and hashes of every workspace file the plan changes (its `sourceWrites`, each step's entity document, and the relationship shards its steps append), every store upsert, and a fingerprint of the store entities the plan touches. Plans without source writes get a journal too.
2. Files are published with temp-file + rename, fsynced where the host supports it.
3. All steps commit in one store transaction. That transaction is the only commit point. Each entity is committed with its authored document as its source, so `kibi sync --rebuild` keeps every entity and relationship the plan applied.

Any failure before the commit restores every file from the journal and leaves the store untouched; the error says `no change was applied` and the plan can be applied again. If the process dies mid-application, the next `kb_apply_plan`, `kb_upsert` or `kb_delete` call (or `kb_apply_plan` with that `recoveryJournalId`) finishes the journal before doing anything else. A journal interrupted before the store commit was submitted is rolled back. One interrupted during the commit is decided by the store fingerprint: unchanged means roll back, changed means complete. One whose commit was accepted is completed. Recovery is idempotent, and it refuses (`PARTIAL_COMMIT_REPAIR_REQUIRED`), changing nothing, when a journaled file holds neither its journaled before nor after bytes. Mutating calls on that branch then fail until an operator resolves it. `kibi sync` does not yet settle pending plan journals; run a mutating call or the explicit recovery first.

A bootstrap plan (`kibi.bootstrap-plan.v1`) applies its actions one at a time, checkpointing each in a `bootstrap-<hash>` journal under `.kb/recovery/`. Large bootstrap plans take a while (a few hundred actions can run past a minute), so:

- A synchronous apply sends MCP `notifications/progress` after each action when the request carries a `progressToken`. Clients that reset their request timeout on progress (the MCP SDK's `resetTimeoutOnProgress`) keep waiting, and the server's own `KIBI_MCP_TOOL_TIMEOUT_MS` then bounds the time between progress reports rather than the whole apply.
- `async: true` returns a `kibi.job.v1` receipt immediately and runs the apply as a background job; poll [`kb_job_status`](#kb_job_status) for the result. This needs `KIBI_MCP_OPTIONAL_TOOLS=kb_job_status`; without it the apply runs synchronously.
- The plan is checked before any action runs. An invalid plan, or a missing or wrong `approvedPlanHash`, fails the call itself (also with `async: true`) instead of surfacing later in the job, and approval stays bound to the exact KB snapshot, including the journal generation and revision. A deterministic failure after application began (`BOOTSTRAP_PLAN_REJECTED`) is terminal and needs a corrected plan.
- If the server dies mid-apply, call `kb_apply_plan` with the journal's `recoveryJournalId`. A journal still `applying` whose active action has no checkpoint is resumed without edits: the drift since the last checkpoint is attributed to that action, which is re-applied, and the result notes it. A source lock left by the dead process is reclaimed and recorded in the journal (`lockReclaims`); a lock whose holder is still alive keeps blocking. Any other drift since the last checkpoint is still refused. Never edit the journal by hand.

**Parameters:**
- `plan` (required): Complete plan returned by `kb_compile_intent`.
- `approvedPlanHash` (required): Exact reviewed `planHash`.
- `recoveryJournalId` (instead of `plan`): A `plan-apply-*` journal to complete or roll back, or another typed recovery journal returned by a `committed_with_repairs` result. Recovery never replays the original plan request.
- `async` (optional, default `false`): Start the apply as a background job and return a `kibi.job.v1` receipt; see above. The CLI ignores it.

**Returns:**
`kibi.plan-apply-result.v1` with entity/relationship counts, final snapshots, validation counts, changed paths (every source write and entity document the plan wrote), `recoveryJournalId`, and notes. `outcome` is `applied` when this call committed the plan, or `replayed` / `rolled_back` when a recovery completed or rolled back an interrupted application. Recoveries a call performed before its own work are listed in `validationSummary.recoveredJournals` and in the text content. If the call then fails, its error text ends with `[settled before this failure: ...]`. A store that reports a failure but shows the batch committed yields `committed_with_repairs` with `STORE_COMMIT_REPORTED_FAILURE`. A pending-source receipt failure after the commit yields `committed_with_repairs` with `PENDING_SOURCE_RECEIPT_FAILED` and a `kb_apply_plan` recovery next action; further writes fail with `PLAN_APPLY_RECOVERY_REQUIRED` until that journal is recovered. Re-applying a committed plan fails with `MUTATION_ALREADY_COMMITTED`. It also accepts `kibi.migration-plan.v2`; migration application requires `approvedActionIds`, an exact `approvedPlanHash`, and rejects blocked actions and review actions Kibi cannot execute. A review action with a `cli` invocation that Kibi can execute (`semantic_inventory_rederive_drop_grounding`, `req_status_vocabulary_map`, and a `semantic_inventory_rederive` that waits on a status mapping) runs only when its id is in `approvedActionIds`; `kibi migrate --apply-safe` without `--approved-action` selects automatic actions alone. The `integrationPlan` from `kibi proof inspect --json` is such a plan: its `proof_integration_configure` action writes `.kb/proof/integrations.json`, refusing a create once the file exists and any plan whose source files (`package.json`, lockfiles, runner configs) changed since planning. Migration results (`kibi.migration-apply-result.v1`) report per-action outcomes (`applied`, `failed`, `skipped`, each with a `detail`) and an overall `outcome`:

- `applied`: every approved action applied (`closeout.taskOutcome: complete`).
- `partially_applied`: some actions applied before one failed; the rest were skipped (`closeout.taskOutcome: interim`).
- `refused`: nothing was applied and every failure was a refusal, a precondition that failed before the action changed anything (for example a proof-integration create plan whose file already exists, a source that changed since planning, or an action with no automatic executor). The workspace is unchanged, so there is nothing to reconcile: obtain a new plan. The envelope is an error (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `MIGRATION_PLAN_REFUSED` whose message carries the refused action's `detail`; `closeout.taskOutcome` is `blocked`.
- `reconciliation_required`: nothing was applied but an action failed without being refused, so its partial effect must be inspected before retrying (`closeout.taskOutcome: blocked`).

After an applied migration on a healthy store, `remainingPlan` (`kibi.migration-plan-digest.v2`) reports what is left without repeating the whole plan: the merged plan's `planHash`, `status`, `expected`, `scope`, `summary` and `diagnostics`, the first 20 automatic actions as `{ id, code, state, autoApplicable, dependsOn }` (`automaticActions`), counts of all automatic actions (`automaticSummary`: `total`, `ready`, `blocked`, and `omitted` for those past the first 20), and every other action counted by `code`, `safety` and `state` (`actionGroups`). A digest cannot be applied; `kb_status`, `kb_check` and `kb_coverage` (or `kibi migrate`) return the full plan with each action's details. When an automatic action in the digest is `blocked`, its `next` text says so: the action waits for the actions in its `dependsOn` and needs no approval until a later plan shows it ready.

**Engine daemon after a session.** MCP calls that use the branch store (for example `kb_apply_plan`, `kb_upsert`, `kb_check`) run in the workspace's engine daemon, a detached `engine-daemon` process with its own SWI-Prolog child that holds the branch store's `rdf/lock`. It is shared: later MCP sessions and CLI calls for the same workspace and branch reuse it. After the MCP server exits, the daemon and its lock stay until the daemon has been idle for 10 minutes (`KIBI_ENGINE_IDLE_TIMEOUT_MS` overrides this), then it exits and releases the lock (idle time is measured on the wall clock, so time the host spent suspended counts). A stopping daemon saves the store and detaches it, which removes `rdf/lock` and the ownership journal, before its SWI-Prolog child exits. A lock held by a live daemon is expected, not a stale lock: `kibi engine status` shows it and `kibi engine stop` ends it early. A lock whose process is gone is reclaimed automatically when the next engine starts, and `kb_status` reports the takeover in `notices` (`store_lock_taken_over`). A client only uses a daemon started with the same Kibi package versions (`@getkibi/cli@…,@getkibi/core@…`), Prolog core (a digest of its sources) and SWI-Prolog as its own, so two installs of one release share a daemon: the daemon reports both in its handshake and refuses other requests from a client that differs, and the client stops such a daemon (for example one an older install started from a git hook) and starts its own. `kibi doctor` reports the package versions of the daemon that is running.

### `kb_ingest_proof`

Ingest a producer-emitted `kibi.proof-run.v1` artifact and evaluate it against each selected test's `kibi.proof-contract.v1` proof obligations. Kibi rechecks the live workspace snapshot, integration command binding, run-level outcome, attempt history, success policy, and proof history ordering, then derives and appends idempotent `kibi.proof-receipt.v1` receipts and compacts each history to the receipts that can still decide proof (`kibi.proof-receipt-compaction.v1`; kept receipts are never edited or reordered). Producers report what happened; Kibi evaluates proof. Caller-authored receipts and trusted outcomes are rejected.

**Parameters:**
- `snapshot` (required): Workspace snapshot captured immediately before execution.
- `artifact` (required): Producer artifact containing `version`, `producer`, `integration`, `command_argv`, `code_snapshot`, typed `environment`, run-level `run` outcome, and `proof_results` (each with `symbol_id`, `target`, `outcome`, `binding`, and factual `attempts`).
- `testIds` (optional): Existing test entities with `kibi.proof-contract.v1`. Omit to evaluate every test contracted to the artifact's integration.

**Returns:**
Per-test outcomes, receipt ids, applied/duplicate flags, receipt counts, the number of superseded receipts compacted away (`compacted`), expected-versus-received gap reports, the contract's proof `kind`, the `evidenceLevel` the receipt supports (`proved` only when its certificate re-checked), `certificateRejection` when it did not, and `claimBindings`, plus the artifact digest and Kibi-derived environment hash. A changed snapshot, unknown integration, command drift, run-level failure, failed success policy, or append-only violation fails before mutation.

### `kb_status`

Return branch, snapshot, and freshness metadata for the attached KB, plus the deterministic workspace snapshot used to validate execution receipts.

**Returns:**
Branch name, KB snapshot ID, sync state, dirty flag, KB path metadata, and `proofSnapshot` evidence (`available`, `dirty`, file count, and `kibi.workspace-snapshot.v2` version). An unavailable workspace snapshot is reported as `unknown` and cannot prove the proof stage. Receipt-only frontmatter edits do not change the v2 hash.

`sessionBrief` is the Kibi session brief: search for the recorded intent before changing behaviour, record the person's decisions with their reason, run the commit check before finishing, and ask before a change that would make a recorded rule false or defeat its why. The host plugins add the same text at session start and the server returns it in its `initialize` instructions, so an agent on a host without hooks reads it too.

`pluginOffers` is present when an optional plugin fits the project and `package.json` neither activates nor declines it: `package`, `reason`, how to `enable` it and how to `decline` it. See [Optional plugin offers](#optional-plugin-offers).

The response also includes exact `branchAttachment` metadata, bounded sorted
`staleReasons` (with affected entity IDs and truncation totals), and
`proofSnapshotChanges`. Editor/config paths are reported as ordinary
workspace changes; they are not silently ignored.

When migration is needed, the response includes `schemaStatus` and a typed
`migrationPlan` (`kibi.migration-plan.v2`) with canonical hash, scope
completeness, dependencies, safety classes, exact invocations, evidence, and
postconditions. Status never mutates and remains available without Prolog for
missing or damaged stores. The `schema-config-upgrade` action runs
`kibi migrate --yes` and lists every file that run writes, `.gitignore`
included; on the canonical `.kb/` layout the source rewrites it performs
(such as `symbol-legacy-link-mark` on `.kb/symbols.yaml`, origin backfill and
lifecycle repairs) are separate actions it depends on, so they must be
approved with it. `kb_apply_plan` reports the upgrade's `detail` from the
migration audit record (schema versions, legacy-link marks, origin backfill,
lifecycle repairs, whether `.gitignore` changed).

`kb_status` remains diagnostic when the branch store is missing, incomplete,
or unreadable: it reports `branchStore` and a structured stale reason instead
of initialising or repairing storage. Status itself never creates a store,
but a call that attaches the engine does (`kb_check` and other tools that
need the engine over MCP, `kibi check` on the CLI, and `kibi branch ensure`),
and that store stays empty until `kibi sync` compiles it. An incomplete or unreadable exact store is rebuilt only through the
previewed `kibi branch recover --apply` workflow. A store that is missing or
empty (journal sequence 0) while `.kb/` holds authored sources, the state of
a new branch created without the `post-checkout` hook, is one blocking stale
reason, `branch_store_not_compiled` (`blocking: true`, `authoredSources`,
remediation `kibi sync`), and the `migrationPlan` adds the automatic
`branch-store-compile` action (`kibi sync`) after `branch-store-ensure`;
`syncState` is then `"stale"`, whether the store is missing or empty. A
missing store with no authored sources, and an incomplete or unreadable one,
report `syncState: "unknown"`. `kb_check` over MCP and `kibi check` alike then
return the single `branch-store-not-compiled` violation (MCP uses the
runtime's branch attachment, including a `KIBI_BRANCH` override), and
`kb_apply_plan`'s `closeout.kbState` reads `stale` (not `not_evaluated`)
while the store stays uncompiled.

An authored `.kb/` file that the last `kibi sync` could not extract (an
invalid front matter field, such as a legacy requirement `status:
implemented`) is a blocking stale reason, `source_extraction_failed` (`path`,
`detail` with the extraction error, `remediation`), for as long as the file
still has the bytes that failed; `syncState` is then `"stale"` and `dirty` is
`true`, because what the file declares is missing from the KB. `kb_check`
reports the same file as a blocking `source-quarantined` violation,
and the `migrationPlan` lists it as a review action. Editing the file and
running `kibi sync` clears it. A requirement quarantined for its proposition
inventory (`INVENTORY_INGESTION_FAILED`) and a pending source that drifted or
is missing (`PENDING_SOURCE_HASH_DRIFT`, `PENDING_SOURCE_MISSING`), and a test
whose committed proof receipt history was rewritten
(`PROOF_RECEIPT_HISTORY_REWRITTEN`), are the same
kind of blocking stale reason, `source_quarantined` (`path`, `errorCode`,
`detail`, `remediation`); `kibi sync` quarantines each of them and compiles
every other source.

The Prolog freshness check compares file modification times with the
compiled snapshot. A fresh clone or a checkout rewrites every mtime without
changing content, so before reporting `indexed_source_newer`,
`knowledge_source_newer` or `documentation_source_newer`, `kb_status`
compares the file's sha256 with the hashes the last compilation recorded (the
store's `sync-cache.json`, a symbol manifest's composite hash of the sources
it references, or the per-symbol `sourceHash` in
`.kb/symbol-coordinates.yaml`). The coordinate artifact counts as evidence on
its own, so code files referenced only by symbols that `kb_upsert` wrote into
an untracked `.kb/symbols.yaml` are confirmed even though sync never hashed
that manifest. A file whose content matches is dropped, and when nothing else
remains the branch is `fresh`. A file with no recorded evidence keeps its
reason. Sources whose content did change become one automatic
`freshness-resync` action (`kibi sync`) in the `migrationPlan`, which
`kb_apply_plan` runs. The same action covers `compiler_changed`, which a
branch store compiled by a Kibi CLI with a different entity schema reports
once after an upgrade: the sync re-imports every source and stamps the
current schema, so that reason clears without a review action. When an
untracked `.kb/symbols.yaml` has no pending-source receipt (as older Kibi
versions left it) but declares symbols the branch store already holds,
`kibi sync` writes the receipt `kb_upsert` would have written, compiles the
manifest and records its content hash.

`notices` lists informational, non-blocking observations that never make the
KB stale. `store_lock_taken_over` (with `brokenPid`, `reason` and `at`)
reports that Kibi broke a branch-store lock whose holder was no longer
running and reattached: a crashed or killed engine or `kibi prove` run held
the store. A lock and ownership journal copied in with the `.kb` directory
(for example by `cp -a` while another workspace's engine held its own store)
is taken over the same way, with `reason` `journal belongs to another
workspace <path>`, because a copied file never carries its advisory lock.
It is recorded in `<store>/.kibi-lock-takeover.json`, shown for 24 hours
(and by `kibi doctor`'s branch-store check), replaced by the next takeover,
and deleted by `kibi engine janitor --apply` once it is older than that.
`branch_store_repaired` (with the record's `path`) reports that an engine
removed duplicate triple copies an earlier release saved in the branch store
snapshot, and printed `kibi: repaired branch store ...` on stderr. It is
recorded in `<store>/.kibi-store-repair.json` and shown for seven days (and
by `kibi doctor`'s branch-store check as a warning), so answers given before
the repair can be rechecked. See
[Troubleshooting](troubleshooting.md#kibi-repaired-branch-store-on-stderr).

**Example:**
```json
{}
```

### Engine cancellation limits

MCP tool timeouts abort the operation `AbortSignal`, which `adaptProlog` forwards
to `EngineClient` (`query`, `queryEntities`, `searchEntities`, `queryStatusJson`,
`save`). The client rejects pending RPCs and sends a best-effort `cancel`
frame. **Queued** daemon requests on that connection are skipped before
`handle()`. Cancel marks are **per-connection** (request ids are not global).
SWI-Prolog cannot cancel a running interactive goal, so when the cancelled
request is the one running, or its client disconnects while it runs, the
daemon stops its Prolog session; the next request restarts the session and
reattaches the branch store, and requests queued behind it run there. The
engine's own 120 s query timeout stops the session the same way. Read-tool
timeouts still must **not** call `resetProlog` / `terminate()` on the client,
so siblings do not fail with `Kibi engine connection closed`.

To keep one read from holding the queue, set `KIBI_ENGINE_READ_TIME_LIMIT_MS`
and/or `KIBI_ENGINE_READ_INFERENCE_LIMIT` in the MCP server's environment (see
[engine read limits](cli-reference.md#engine-read-limits)). A bounded read runs
under SWI-Prolog `call_with_time_limit/2` and `call_with_inference_limit/3`, so
the engine stops it itself and serves the next queued request. A tool whose
read hit its limit returns an error envelope with `error.code`
`QUERY_LIMIT_EXCEEDED` and `error.details.limitExceeded`
(`{ "kind": "time" | "inferences", "limit": <n> }`); it never returns a partial
answer. Write requests are never bounded, but the read-only queries a write
tool such as `kb_upsert` runs before it writes are reads: under a limit they can
stop it with `QUERY_LIMIT_EXCEEDED` before anything is written.

On a detached HEAD that no single local branch points at, read tools answer
from a read-only snapshot of the checkout and add a `detached_head_read_only`
warning diagnostic (commit, branches at HEAD, store path, `writes:
"refused"`); write tools fail with instructions to check out a branch or set
`KIBI_BRANCH`. See [`kibi branch`](cli-reference.md#kibi-branch).

Discovery tools (`kb_query`, `kb_search`, `kb_status`) may opt into
`agentVisibleStructuredData` so envelope `data` is also embedded in `content`
text for hosts that hide `structuredContent`.

### `kb_skills`

Read bundled Kibi agent skills for progressive disclosure. Read-only; does not mutate the KB or require Prolog. The CLI peer is `kibi skill --input -`; the narrower `skills-list`, `skills-load`, and `skills-read` routes remain.

**Parameters:**
- `action` (required): `list`, `load`, or `read`.
- `id` (required for `load` and `read`): Bundled skill ID. Example: `'kibi-usage'`.
- `resource` (required for `read`): Manifest-declared resource path. Example: `'resources/fact-lanes.md'`. Arbitrary file paths are not exposed.

**Returns:**
The payload of the routed operation plus `action`:
- `list`: skill manifests with `id`, `name`, `version`, `description`, and declared `resources`.
- `load`: the skill bundle with `manifest`, `body`, `resources`, `hash`, and `sourceType`. The visible text lists the declared resources so agents can discover follow-up `read` calls without guessing paths.
- `read`: the resource contents as text.

**Example:**
```json
{
  "action": "read",
  "id": "kibi-usage",
  "resource": "resources/fact-lanes.md"
}
```

### `kb_find_gaps`

Run curated missing/present relationship analysis over KB entities.

**Parameters:**
- `type` (optional): Entity type filter
- `missingRelationships` (optional): Required-to-be-absent relationship types
- `presentRelationships` (optional): Required-to-be-present relationship types. In both lists a relationship counts in either direction, and `verified_by` and `validates` (its documented inverse for req/scenario ↔ test links) satisfy each other: a requirement whose test `validates` it is not a `verified_by` gap. `relationshipCounts` still counts each relationship name separately.
- `tags` (optional): Tag filter
- `sourceFile` (optional): Source-file substring filter
- `limit` / `offset` (optional): Pagination controls

**Returns:**
`rows` (the requested page, each with its relationship counts, cut to the [result size budget](#result-size-budget)), `count` (matching rows before pagination), `summary` (`total`, the same number, and `provenanceStubs`: the bootstrap facts tagged `bootstrap:provenance-stub` that match the filters but are counted apart from knowledge and left out of `rows` unless `tags` names that tag), and `meta` (status metadata).

**Example:**
```json
{
  "type": "req",
  "missingRelationships": ["specified_by", "verified_by"],
  "sourceFile": "src/auth"
}
```

### `kb_coverage`

Generate curated structural coverage and conservative end-to-end requirement proof reports.

**Parameters:**
- `by` (optional): `req`, `symbol`, or `type`
- `tags` (optional): Tag filter
- `includePassing` (optional): Include requirements with a tested or not-applicable proof outcome in addition to rows that still require repair
- `statuses` (optional, req mode): Requirement proof-status filter (`tested`, `missing`, `unresolved`, `not_applicable`); selecting statuses implies include-passing and returns only rows whose `proofStatus` is listed. `not_applicable` rows carry their typed applicability reason in `proofStages.applicability.reason`. The summary always reflects the whole KB.
- `includeTransitive` (optional): Include transitive symbol coverage
- `includeMigrationPreview` (optional): Add a deterministic read-only legacy proposition migration preview
- `migrationLimit` / `migrationOffset` (optional): Page ready semantic-inventory requirement batches; the default limit is one and the maximum is ten
- `migrationPredicateLimit` / `migrationPredicateMinScore` (optional): Bound exact predicate-schema candidates retained per proposition
- `fields` (optional, default `summary`): summary rows leave out `testResolutions` and reduce each proof stage to its status, and the plans come as `repairPlanSummary`, `symbolRepairPlanSummary` and `migrationPlanSummary`; `full` returns full rows and the plans with their batches and actions. Use `full` with a narrow filter or a small `limit`.
- `limit` / `offset` (optional): Pagination controls

**Returns:**
Coverage summary rows, `matched` (the rows the filters select before paging), status metadata, and—when `by: "req"`—a deterministic `kibi.repair-plan.v1` read-only migration plan (its summary unless `fields: "full"`).

The result keeps to the [result size budget](#result-size-budget): it returns the rows that fit with their plans, at least one, and marks a cut with `truncated`, `truncation` (with `total: matched` and `nextOffset`) and the next call. One row still past the budget has its largest parts left out and named in `omittedFields`. A repeated call on an unchanged store reuses the computed report: the check time it is computed for is rounded down to a 15-minute window.

For requirement coverage, summaries distinguish evaluated must-priority requirements from rows marked `notApplicable`. Requirement rows retain compatibility-oriented `coverageStatus` and add a separate `kibi.requirement-proof.v5` result with `evidenceLevel` (`proved`, `tested`, `asserted` or `unverified`, with the `evidence[]` entries that earned it; the summary counts them under `evidenceLevels`), per-claim `claimEvidence[]` with `claimSummary` and `unprovedClaims` (proved needs a derived certificate binding for every applicable claim; the summary totals them under `proofClaims`), `evidenceFloor` (`required`, `source`, `status`; the summary counts current requirements with a floor under `evidenceFloors` as `met`, `below` and `pendingReproof`), `proofStatus` (`tested`, named `proven` before v4, `unresolved`, `missing`, or `not_applicable` for a non-current requirement), inspectable `proofStages`, blocking `proofGaps`, non-blocking `proofAdvisories`, and ranked `proofRepairs`. A row is proven only when semantic inventory and grounding, contradiction analysis, every linked scenario's qualifying fresh passing E2E receipt evidence, executable test symbols, production ownership/coverage, and exact source coordinates all pass. Every linked E2E proof-bearing test is mandatory: missing, stale, failed, invalid, snapshot-unavailable, or contract-mismatched evidence remains a blocking `proofGap`, with per-scenario diagnostics in `proofStages.passingE2e.scenarioObligations`. Unit/integration-only ancillary evidence remains nonblocking when the scenario has qualifying E2E evidence. A proven row never includes blocking `proofGaps`.

`repairPlan` turns those row-local gaps into dependency-ordered batches across the returned requirement scope. Each batch identifies one requirement and phase, groups same-phase repairs, declares `state: ready|blocked`, lists prior `dependsOn` batches, and carries `workflowSteps`, targeted `validationRules`, and a conservative write policy. Plans are always `readOnly: true`; batches are always `autoApplicable: false`, so callers must query current endpoints, review semantic choices, validate payloads, and execute upserts sequentially. `scope.complete: false` and `status: partial` mean pagination omitted actionable requirements; read the following pages with `offset` before treating the result as a project migration plan. `planId` remains stable for the same snapshot, filters, proof evidence, and gaps while volatile receipt age/check-time fields are ignored.

With `includeMigrationPreview: true`, `legacyMigrationPlan` adds the versioned `kibi.legacy-migration-plan.v1` review surface. It selects only ready semantic-inventory repair batches, defaults to one requirement, binds normalized authored Markdown to an exact SHA-256 hash and UTF-8 spans, and gives every proposition one recommended lane or explicit unresolved disposition. Ranked candidates preserve exact schema identity, signature, origin, polarity, binding status, and unbound arguments, but never produce an applicable write. Authored prose is previewed in requirement-only `semantic_text`, while an independent `text_ref` remains unchanged; a differing pre-existing `semantic_text` blocks the batch as semantic source drift.

The passing-E2E stage evaluates append-only proof-receipt history. New evidence is produced by `kibi prove` as `kibi.proof-receipt.v1`. A current receipt must bind the test and its typed scope, integration command argv, contract hash, execution fingerprint, deterministic current code snapshot, canonical environment hash, timestamps, outcome, artifact digest, and observed proof results. The newest receipt for the live snapshot, current contract hash, and current fingerprint must be passing and no older than seven days. Missing, wrong-snapshot, stale, failed, malformed, mismatched, future-dated, or snapshot-unavailable evidence cannot prove the requirement; durable test status remains structural metadata.

Symbol rows distinguish production symbols from executable test symbols. Executable-only symbols are not applicable to production coverage; mixed-role symbols are uncovered and carry an explicit role error.

**Example:**
```json
{
  "by": "req",
  "includePassing": false,
  "includeTransitive": true
}
```

### `kb_graph`

Run bounded graph traversal from one or more seed IDs.

**Parameters:**
- `seedIds` (required): Starting IDs
- `relationships` (optional): Relationship filter
- `direction` (optional): `outgoing`, `incoming`, or `both`
- `depth` (optional): Maximum traversal depth
- `entityTypes` (optional): Filter returned nodes by type
- `maxNodes` / `maxEdges` (optional): Traversal bounds (1 to 2,000 nodes, 1 to 5,000 edges)
- `offset` (optional): The first reached node to return; nodes are sorted by id

**Returns:**
Nodes, the edges that leave the returned nodes, `nodeCount` (the nodes reached), truncation flag, and status metadata, cut to the [result size budget](#result-size-budget).

**Example:**
```json
{
  "seedIds": ["REQ-cli-gc"],
  "direction": "both",
  "depth": 2,
  "maxNodes": 100,
  "maxEdges": 200
}
```

### `kb_sparql_remote`

Registered only when `KIBI_MCP_OPTIONAL_TOOLS` names it (or is `all`); the `kibi sparql-remote` CLI route is always available.

Run an opt-in SPARQL `SELECT` query against an external HTTP(S) SPARQL endpoint. This tool is remote-only: it does not query Kibi's local RDF store directly, does not start a local SPARQL endpoint, and does not store credentials.

**Parameters:**
- `endpoint` (required): Remote SPARQL endpoint URL. Must start with `http://` or `https://`; local file paths are rejected.
- `query` (required): SPARQL `SELECT` query text.
- `timeoutMs` (optional): Positive timeout in milliseconds for the remote request.

**Returns:**
Rows returned by the remote endpoint, serialized as structured MCP content. Network availability, endpoint rate limits, and remote endpoint authentication requirements are outside Kibi's control.

**Example:**
```json
{
  "endpoint": "https://query.wikidata.org/sparql",
  "query": "SELECT ?item WHERE { ?item wdt:P31 wd:Q146 . } LIMIT 5",
  "timeoutMs": 15000
}
```

## Internal Prolog Implementation Notes

Kibi's Prolog core may use maintained SWI-Prolog libraries such as `library(aggregate)` for count/reporting helpers and `library(chr)` for isolated derived-fact pilots. These are internal implementation details and do not change public KB semantics, MCP response shapes, or the canonical validation rules unless a future release explicitly documents such a change.

### `kb_upsert`

Create or update a single entity and optional relationships in one call. When
the caller has a filesystem-capable context, the mutation is source-first: the
tracked entity document and relationship shard are authored transactionally,
then the compiled branch store is updated. Kibi never stages or commits those
working-tree files for Git.

**Parameters:**
- `type`: Entity type enum
- `id`: Entity ID
- `properties`: Entity fields, including required `title` and `status` (status values depend on entity type; legacy values may still be accepted for compatibility). For `symbol` entities this may include `sourceFile`, `symbol_role`, and `granularity_reason`; for `fact` entities this includes typed fact fields such as `fact_kind`, `subject_key`, `property_key`, `operator`, `value_type`, and one matching `value_*` field.
- `relationships` (optional): Relationship rows with enum-backed `type`, `from`, and `to`
- `dryRun` (optional, default `false`): Validate the payload and write nothing. See [Dry run](#dry-run-validation).
- `implementedBy` (optional, `req` only): `[{ sourceFile, symbol, coveredBy? }]`, the code that implements the requirement and, in `coveredBy`, the tests that cover it. See [Linking code while writing a requirement](#linking-code-while-writing-a-requirement).
- `why` (optional, `req` only): why the requirement exists, in the words of the person who asked (`Reason not stated` when they gave none). On a stored firm requirement, `Reason not stated` records the person's answer that they gave none, so the write must cite their words as `properties.approval_ref` (or a new `origin.ref`); without them it is refused (`VALIDATION_FAILED`, rule `requirement_why_invalid`) and the message says to ask the person. See [Recording a rule with its reason](#recording-a-rule-with-its-reason).
- `dropsReason` (optional, `req` only): the person's words, also quoted in `origin.ref`, that end the reason of a requirement this one supersedes; without them `why` must carry that reason. See [Carrying a reason through a replacement](#carrying-a-reason-through-a-replacement).
- `document` (optional): `{ path?, body? }` for an explicit tracked source
  target. Existing entities preserve their current body when `body` is omitted;
  new requirements default the body to `semantic_text`. New entities without a
  unique configured target must provide `document.path`. Updating an existing
  Markdown document rewrites only the frontmatter keys whose value changes
  (new keys are appended); every other key keeps its authored bytes, including
  quoting, unquoted timestamps, flow lists and indentation.

`symbol_role` values are `behavioral`, `structural`, `type-shape`, `config`, `module`, and `unknown`. Use `behavioral` for manual anchors when behavior is hidden inside factory/expression composition and the extractor cannot create a narrower symbol.

`properties.origin` (optional, every type) records provenance: `{kind: human|agent|migration|import, ref?, approved_by?, recorded_at?}`. A new entity written without it is recorded as `{kind: agent, recorded_at: <write time>}` (a dry run validates a supplied origin but does not add the default to `normalizedPreview`). An update without it never changes the stored origin, and an entity that has none keeps none. A supplied origin is written as given; a missing `recorded_at` gets the write time. See `docs/entity-schema.md#entity-origin`.

`properties.firmness` (optional, `req` and `adr` only) is `firm`, `default` or `exploratory`; absent reads as `default` when the entity's `origin.kind` is `agent` (a new entity written without `origin` is recorded as `agent`) and as `firm` otherwise. A `firm` write needs `origin.ref` (or `approval_ref` on a requirement) pointing at the human words that state the rule, or it is rejected. A write that changes the title, stated meaning, ADR body or firmness of a current firm decision is rejected unless it cites new human words (a changed `origin.ref`, or `approval_ref` on a requirement); supersede the decision instead when the person agreed to a replacement. See `docs/entity-schema.md#decision-firmness`.

Kibi computes what follows from the entity itself and never refuses a write for it. A requirement write's `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash` and `logic_claims` are derived from its prose: left out they are filled in, and a value sent that differs (a stale hash, a wrong source field) is replaced by the derived one; a malformed value is replaced the same way. An update that leaves out `title` or `status` keeps the stored ones (a new entity still needs both). The result's `derivedFields` lists each such value as `{field, action}` with `action` `filled`, `replaced` or `ignored` (sent for a requirement that needs none). What records a judgment or a person's words is never derived: a claim's `status` in `semantic_inventory`, `why`, `origin`, `firmness` and `approval_ref`; the coherence checks (missing propositions, a firm decision, unresolved symbols, pair reviews) still refuse.

A `semantic_inventory` entry that gives `claim_text` and no `span` gets the UTF-8 span of that text in the prose the inventory describes (the write's, else the stored one) when the prose states it exactly once; it is listed in `derivedFields` (`semantic_inventory[0].span`, `filled`) and judged like a sent span. Text stated never or several times is refused, saying how often and, for two to four times, where. This holds for both types that carry an inventory, `req` and `adr`.

A fact update that sends one typed value (`value_string`, `value_int`, `value_number`, `value_bool` or `value_set`) of another type than the stored one replaces it: the stored value is removed, and `value_type` is filled in when the write names none. Two typed values in one write are still refused, as are the contradiction, claim and firmness checks.

A relationship written the way the `.kb` manifests write it, `{type, target}`, is read as `{from, to, type}` with the upserted entity as `from` when that entity can start that type (`implements` from a `symbol`, `verified_by` from a `req` or `scenario`); the result's `aliasesApplied` says so, one line per rewrite. A row that also gives `from` or `to` is read once when `from` is the upserted entity and `to` equals `target`, the copy listed; one that says otherwise is refused, naming both. When it cannot (a `symbol` with `verified_by`), the write is refused with a `retry` whose input carries `{from, to, type}`: the target as `from` and the entity as `to` when the type can only end at the entity's type, otherwise a `<placeholder>` naming the source to give. `dryRun` lists the same input as its next action.

**Other spellings `kb_upsert` reads.** These are read as the canonical input, record exactly what it records, and are listed in `aliasesApplied` (`kb_validate_upsert` and `dryRun` read them too):

- every field of the `properties` schema sent beside `properties` instead of in it, as that field under `properties`, and `pair_reviews` likewise. `type`, `id` and `why` keep their own meaning at the top level, and `why` inside `properties` stays refused. A value read this way is judged exactly as the same value under `properties`;
- prose as a top-level `body`, as `properties.body` or `properties.document` (a string or `{body}`), or as a `document` that is a string, as `document.body`, with `document.path` kept as sent (a string that may name a file is refused: one word holding a path separator or ending in a file extension, or up to four words ending in a file extension that hold a separator or do not start with a capital letter, such as `my folder/rules.md`, `my rules.md` or `see rules.md`; `Follow the rules in README.md` and `See rules.md` are read as prose);
- on a `req`, `statement`, the name `kb_record` and `kb_supersede` take it under, as `properties.semantic_text` (the body of an update is kept);
- `drops_reason`, the spelling `kb_record` also reads, as `dropsReason`;
- `saidBy` (`user`, `maintainer` or `agent`) and `quote`, as `kb_record` takes them, as `properties.origin.kind` and `properties.origin.ref`, never as an approval;
- `code`, as `kb_record` takes it, as `implementedBy`, and on a `symbol`, `file` or `path` as `properties.sourceFile`;
- `restsOn` as `properties.rests_on`, and on a `fact`, a field of the fact schema written in camelCase (`subjectKey`) as its snake_case name;
- in a `pair_reviews` entry, `partner`, `requirementId` or `requirement` as `with`, and `separatedBy` as `separated_by`;
- in `implementedBy`, `file` or `path` as `sourceFile`, the other operations' name for it;
- each `plannedFacts` entry by the same rules as the input itself (an entry holds `type`, `id`, `properties`, `relationships` and `document` once read, and any other key is refused by name), and `relationships`, `removeRelationships` and a planned fact's `relationships` rows by the `{type, target}` rule above.

Other operations: `kb_record` reads a code entry's `sourceFile` or `path` as `file`, `semantic_text` as `statement`, `drops_reason` as `dropsReason`, `rationale` as `why`, `testId` as `test` and `implementedBy` as `code`; `kb_review_firm_edit` reads `test` as `testId`; `kb_review_firm_edit` also reads `file` or `path` in a review as `sourceFile`, reads one review written without the `reviews` list as `reviews: [..]`, and reads flat fields beside a single review in `reviews` as that review's fields (a value the review lacks is read into it, an equal one is read once and a differing one is refused, naming both; flat fields beside several reviews are refused, with a retry that keeps `reviews`); `kb_supersede` reads `restsOn` as `rests_on`, `rationale` as `why`, `drops_reason` as `dropsReason`, `semantic_text` as `statement`, `saidBy` (`user`, `maintainer` or `agent`) as `origin.kind` and `quote` as `origin.ref`, as `kb_record` records them, and reads its `plannedFacts` as `kb_upsert` does; `kb_delete` reads an empty `ids` or `relationships` list beside a filled one as absent. `kb_delete` rows and `kb_supersede` `keep` rows name what to remove or keep, so no end is filled in: a `{type, from, target}` row has `target` read as `to`, and one without a `from` is refused. Not read, because they are not one field: a name for an approval (`approvedBy`), `planHash` for `approvedPlanHash`, `id` for `kb_delete`'s `ids`, `quote` for a review's `requestQuote`, and `supersedes` for `kb_supersede`'s `from` and `to`. `kb_apply_plan`, `kb_ingest_proof` and `kb_author_impact_review` take their input exactly as produced. When a field is given in several forms with one value (whatever the order of its keys), it is read once and `aliasesApplied` lists each dropped copy (`restsOn dropped: properties.rests_on says it`). Forms whose values differ are refused (rule `input_given_twice`), naming each. When the readings listed in `aliasesApplied` would put a result over 24,000 characters they are grouped by row (`relationships[*]: ... (600 rows: 0-599)`), and a long value in a refusal is shown by its start and length. The tool schemas keep listing only the canonical names. A value a successful write does not record is listed in `aliasesApplied` as ignored: a `dropsReason` that drops no earlier reason, a `document.body` sent with a symbol, the properties an authored file does not keep (`source`, `updated_at`, and `links` except on a symbol), a `logic_claims` or `semantic_*` value Kibi derives differently, and a review's `note`, `requestQuote`, `conflictQuestion`, `statementVersion` or `testId` where its verdict records none. A relationship row that names both `from` and `to` may be sent back as Kibi returned it: its `created_at`, `created_by`, `source` and `id` are listed as ignored (`kb_upsert` does so for a row that carries the `id`; a row without one keeps its `created_at`, `created_by` and `source` as before), and so are they in `kb_delete` rows and `kb_supersede` `keep` rows. A row with a `source` and no `from` or `target` is still refused: the source never stands in for an end. `staged` written inside every review of `kb_review_firm_edit` is the call's `staged`; reviews that disagree, or a call that says otherwise, are refused.

For current requirement writes with assertive prose, mutation fails closed unless the requirement carries the complete advisor ledger and source contract. Kibi derives the mechanical part of the ledger, and the writer supplies only its judgment. When the check below would refuse a requirement write that sends none of `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash` and `logic_claims`, Kibi records the ledger the advisor derives from the prose: a claim is `modeled` only when one of the write's `requires_property`, `requires_predicate` or `requires_rule` links targets a fact with its `claim_key`; otherwise it keeps the `status` and `subjects` the write's own `semantic_inventory` entry gives that `claim_key` (send `{claim_key, status, subjects}` for the claims you classify), else those the stored ledger gives it, else `missing`, which records that nobody classified it (context sentences stay `nonlogical`). An entry whose `claim_key` the prose does not state is refused, since it was written for other prose. Every check then judges the derived write as if it had been sent, so a `modeled` entry without its link, or a link that grounds no claim, is still refused. The result's `inventoryApplied` lists each recorded claim (`claim_key`, `role`, `status`, `claim_text`, and `advisor_status` when the advisor reads a `missing` claim as `ambiguous` or `ontology_gap`); `kb_validate_upsert` and `dryRun` report the same. A write that sends any of the four scalar fields has its value replaced by the one derived from the prose (the result's `derivedFields` says so), and a write the check accepts is never changed. A relationship-only update of an existing requirement does not need to resend the ledger: when the payload carries no `semantic_*` or `logic_claims` field and any `title` or `text_ref` it sends equals the stored value, Kibi merges the stored ledger (`semantic_text`, `semantic_clauses`, `semantic_inventory`, `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `logic_claims`) and the stored `text_ref` when the payload omits it under the payload, then runs the proposition-complete check on the merged requirement. For example, `{"type":"req","id":"REQ-x","properties":{"title":"<stored title>","status":"open"},"relationships":[{"type":"specified_by","from":"REQ-x","to":"SCEN-x"}]}` links a scenario and keeps the ledger. A payload that supplies `semantic_text`, `semantic_clauses` or `semantic_inventory` entries, or changes `title` or `text_ref`, is checked exactly as sent. An update of a stored requirement is also checked as its authored file will read after the write: the stored status, prose and ledger with the payload's fields on top. When that requirement is current (`open`, `in_progress`, `closed`, `active`, `approved`) and lacks a complete ledger, the update fails with `Proposition-complete ingestion failed: <id> would be written as a current requirement without a complete proposition inventory (...)`, the error `kibi sync` would otherwise report later; for example `{"status":"closed"}` on a `draft` requirement that never had an inventory. Supply the inventory contract that `kb_model` mode `analyze` returns for the requirement's id and complete `semantic_text` in the same write, or retire the requirement through a superseding one. A requirement that was already current with the same prose keeps accepting updates that change neither. When the store does not hold the entity but the file the write would merge into exists and declares it (a file `kibi sync` could not extract, or one written since the last sync), that file's front matter is the stored state for these checks, so the write is judged as an update of what the file says; a write that would leave the file uncompilable is refused with `Upsert of <id> refused: <id> exists in <file> but is not compiled (...)`, naming the extraction error, and a successful one returns a warning that it updated that file. The `Proposition-complete ingestion failed` error ends with that contract as JSON (`semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `semantic_inventory`, `logic_claims`), keeping any inventory status the payload set for the same `claim_key`, so merging it into `properties` and resending needs no separate `kb_model` call. Every assertive claim key must appear exactly once in `logic_claims`; every `modeled` entry must have exactly one logical relationship whose target fact carries that same key. Explicit unresolved statuses are accepted as honest inventory states but do not make the requirement proof-complete.

**Returns:**
Confirmation of entity creation/update and relationship creation counts. Successful responses may also include `structuredContent.semanticAdvisor` (requirements only) and `structuredContent.warnings`. Modeling suggestions remain reviewable, while proposition accounting and source/grounding integrity are blocking for applicable requirement writes. A `symbol` payload with an `implements` edge but neither `covered_by` nor `executable_for` (and no `covered_by` edge already stored for that symbol) returns a warning, on `dryRun` and on the write, that `kb_check` will report `symbol-coverage` until the symbol gets `covered_by` to a test that covers the requirement.

#### Linking code while writing a requirement

`implementedBy` records the requirement and the `implements` links to it in one call, so a requirement written from finished work does not need a separate symbol upsert per function. Each entry names a workspace-relative `sourceFile` and one declaration in it: a function, a method as `Class.method` (or its bare name when only one class declares it), or an exported constant. Kibi parses the file and resolves the entry to exactly one declaration that the granularity check accepts:

- a name the file does not declare is refused with up to ten candidate names;
- a bare method name that several classes declare is refused, naming each `Class.method`;
- a class whose behavior lives in its methods is refused as a coarse link, naming its methods;
- an empty `symbol` is refused, because a whole file is never an `implements` link;
- a file outside the workspace, or one that cannot be read, is refused.

For a `.sql` migration of a `package.json#kibi.schemas` entry, `symbol` names an object of that schema, such as `policy documents.tenant_isolation`, read through `@getkibi/plugin-sql`; see [Linking a requirement to a schema object](plugin-development.md#linking-a-requirement-to-a-schema-object).

The resolved declaration's symbol entity gets an `implements` link to the requirement. When the KB already has a symbol with that title and `sourceFile`, Kibi adds the link to it and keeps its status; otherwise it creates one (`status: active`, the inferred `symbol_role`) under the first free id of `SYM-<file>-<symbol>`, `SYM-<dir>-<file>-<symbol>` and `SYM-<path>-<symbol>`. The requirement and every symbol write are validated before anything is written, and a refusal (`VALIDATION_FAILED`, rule `implemented_by_unresolved`) writes nothing. On `dryRun` the result previews the links without writing them. The result's `implementedBy` lists each entry's `sourceFile`, `symbol`, `symbolId` and `created`. If a symbol write fails after the requirement was written, the error names what was written and gives the remaining symbol payloads to upsert. An entry's optional `coveredBy` lists test ids; each becomes a `covered_by` link from the same symbol, so one call records both links a production symbol needs. Without it, a new symbol still needs `covered_by` to a test (see the `symbol-coverage` warning below).

#### Recording a rule with its reason

`why` gives the reason one home on the way in and writes it to every place that reads it: the requirement's `rationale` and the reason section of its body. That is its `## Context` section, or an existing `## Why` or `## Rationale` section, which keeps its heading; a body with none gets a `## Context` section after the statement. When the body has no `## Source` section and `origin.ref` is set, the `origin.ref` text becomes one, as a blockquote. An update without `document.body` revises the stored file the same way and keeps its statement and other sections. A `why` that is not text, or one that disagrees with a `rationale` sent beside it, is refused (`VALIDATION_FAILED`, rule `requirement_why_invalid`); `why` on another entity type is refused too. The reason section counts toward `entity-context-missing` like any other: it needs 12 words or more with the Source.

A requirement write that sends `document.body` without `semantic_text`, for a requirement with no stored `semantic_text`, records the body's statement (the body without its context sections) as `semantic_text`, so the proposition inventory Kibi fills in is derived from the statement the file holds, not from the title.

#### Carrying a reason through a replacement

A requirement's reason outlives the requirement that first stated it: a rule is often replaced for one reason while the reason it was first made still applies, and a later session reads only the current record. So a requirement write that adds a `supersedes` link to a requirement that records a reason (its `rationale`, or its Why, Rationale, Context or "Why this changed" section; "Reason not stated" is none) must carry it or drop it. It carries it when its `why` holds every sentence of that reason, compared without case, punctuation or spacing. It drops it only when `dropsReason` holds at least two words that `origin.ref` also cites, the person's words saying it no longer applies; the write then notes which reason it left out and on which words. A write that does neither is refused (`VALIDATION_FAILED`, rule `supersede_reason_dropped`): the message quotes each earlier reason, and the refusal's retry is the same call with `why` carrying them after the one sent, so one retry completes it. A link that is already stored is not asked again, and one added later to an existing requirement is judged against the reason it already records. `kb_record` takes the same fields (`supersedes`, `dropsReason`) and returns the same refusal with a `kb_record` retry; a dry run refuses as the write does.

A committed requirement write then returns what `kb_check` would still block it on and the call could not finish, as `nextActions` entries (`operation`, `code` naming the check rule, a ready `input`, `reason`, `required`), and leaves those warnings out of `warnings`:

- `entity-context-missing`: a `kb_upsert` that sends `why`;
- `claim-subject-missing`: a `kb_upsert` that sends the stored `semantic_inventory` back with, on each claim without subjects, the closest existing subject by its words (the reason names the other candidates; `<subject_key>` when none matches);
- `evidence-floor` and `symbol-coverage`, for a requirement that has no test: a scenario and the `specified_by` link when it has none, a test that validates its scenarios, a `covered_by` link for each implementing symbol without coverage, and, when the requirement's floor is `tested` or `proved` (a firm one), a `kibi prove` step that names the proof contract and steps the test needs.

A requirement write also returns what it carried over, what it left out and what its reason leaves unrecorded about `rests_on` as `nextActions` entries (`operation: "kb_upsert"`, the note as `reason`, `required: false`), beside the same notes in `warnings`, so a client that keeps only `status` and `nextActions` still reads them. A write that supersedes requirements and sets `rests_on` leaving out one of their `rests_on` entries or stopgap reason sentences is stored with that item kept in `rests_on` and a note naming it, unless `origin.ref` quotes the person saying it no longer holds; the dry run shows the same list. `kb_record` returns the same `nextActions`. `kb_upsert` and `kb_record` carry them once, in `data.nextActions`; the envelope's own `nextActions` is empty for these two.

A value only the agent can supply (a reason, the case a scenario decides) is a `<placeholder>` in the input. The result's `relatedRequirements` lists up to five other current requirements whose title and statement share at least two of the written requirement's topic words and at least half of the smaller set, as `{id, statement}`; numbers are not topic words, so a floor of 9 and a new floor of 10 match. If the write replaces one of them, add a `supersedes` link to it and close it.

### Dry run validation

A committed fact write that carries `claim_text` returns the stored `claimKey` (derived from `claim_text` when the payload did not supply `claim_key`), so the writer can link `requires_predicate` or `requires_property` and read the key back without a `kb_query`; a dry run shows the same key in `normalizedPreview.claim_key`.

Proof-receipt history is append-only: an update of a test that sends `proof_receipts` must keep every stored receipt unchanged and in order. An update that omits `proof_receipts` keeps the stored history (and the stored `verification_scope` and `verification_perspective` when it omits those too), so a test's title or links can change without resending its receipts.

Call `kb_upsert` with `dryRun: true` to validate a payload without mutating the KB (catalog operation `kb_validate_upsert`; CLI `kibi upsert` with `"dryRun": true`, or `kibi validate-upsert`). This read-only preflight returns `valid`, `errors`, `warnings`, `semanticAdvisor`, and `normalizedPreview`, plus `dryRun: true` and `skippedEffects: ["kb-write", "workspace-write"]`. With a store attached it runs exactly the validation a real `kb_upsert` runs before its first write: schema, append-only proof receipts, relationship sources and live targets, symbol granularity, strict-lane pairing, supersedes direction, proposition completeness, grounding claim keys and predicate argument vocabulary. It then previews the commit-time contradiction check: the entity and its relationships are staged in a transaction that is always rolled back and the check runs against that staged store, so a payload the commit would refuse with `Contradiction detected … (stage=contradiction_check)` is reported `valid: false` with the same message (`_skipContradictionCheck` skips the preview as it skips the commit check). For a `req` the check is `check_req_contradiction`; for a `fact` it refuses a write that makes two current requirements grounded on the fact contradict where they did not before (see `docs/inference-rules.md`, Writes the contradiction check refuses). A value fact payload that changes the fact's value, or creates it, also returns `siblings` and `nextActions`, as the write does. A dry run therefore rejects what the write would reject as far as the store can tell. It writes nothing, so it cannot report what only a write reveals: `DOCUMENT_PATH_REQUIRED`, filesystem, lock and pending-receipt failures, a concurrent writer, or findings of `kb_check`-only rules such as `logic-coverage` and `scenario-feasibility`. Without a store it runs only the store-independent checks. A payload the dry run finds invalid makes the envelope an error (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `UPSERT_DRY_RUN_INVALID`, whose message carries the validation errors; `data` still reports `valid: false`, `errors` and `dryRun: true`, and both write effects are `not_applicable`. The symbol granularity check judges the symbol as it will be stored: a payload that only adds `implements` or `covered_by` links to an existing symbol is checked against the stored `sourceFile` and `granularity_reason`, and a class-level symbol whose public members are behavioral symbols is refused as coarse, as the staged hook and `kibi check` (`symbol-granularity`) refuse it.

`semanticAdvisor` describes requirement prose, or the prose of an ADR that carries a proposition ledger, so it is `null` on the preflight of any other entity (and absent from its write result): analysing a fact's title would report claim keys nothing declares, while the fact's own `claim_key` is in `normalizedPreview`. A committed `kb_upsert` reports only its verdict (version, payload hash, inventory contract, logic readiness, candidate lane, logic coverage, suggested next tools and summary). On a preflight it includes a version, payload hash, source-bound inventory contract, proposition ledger, logic readiness, candidate lane, detected signals, ambiguity witnesses, modeling suggestions, and suggested next tools. A valid preflight proves source accounting at the ingestion boundary; contradiction checks and proof evidence are still separate proof stages.

`plannedFacts` stages fact writes that have not happened yet: pass the `applyPlan` entries `kb_model` returned (`type`, `id`, `properties`, optional `relationships`). The planned facts are validated in order, each against the KB plus the facts before it, exactly as `kb_apply_plan` validates a plan's steps, so the payload's `requires_predicate` or `requires_property` target resolves and its `claim_key` is read from the plan instead of failing with `logical grounding target … must declare a claim_key`. The contradiction preview then stages the planned facts and the payload together in one rolled-back transaction and compares the witnesses with the current KB's: a contradiction or infeasible scenario the batch would introduce is refused with `Contradiction detected for requirement … (stage=contradiction_check, plannedFacts staged)` and the witness reason (for example `Decision conflict on default:permission_rule(coach,read,unassigned_analysis_request)`); otherwise the result adds `stagedFacts` (the planned ids in order) and `whatIf` (`introduced`, `removed`, `unchanged` witnesses). A planned entry that is not a `fact`, reuses the payload's id or fails its own validation is reported as `planned fact <id> is invalid: …`.

Without `dryRun`, `plannedFacts` makes the write an atomic batch: the facts are validated in order, each against the KB and the facts before it, one rolled-back contradiction preview runs over every fact and the payload together (the way `kb_apply_plan` checks once after every step), and only then are the facts' documents, the payload's document, the relationship shards and one store transaction written. Any refusal, in validation, in the preview or at the store commit, restores every file and leaves the store unchanged: no file, no entity and no pending-source receipt is left behind. The result adds `stagedFacts` and counts the facts in `created` and `updated`. A symbol payload is refused (a symbol write refreshes generated coordinates on its own).

`removeRelationships` (`[{type, from, to}]`, with or without `plannedFacts`) removes existing relationships in the same atomic write: from the compiled store (in the batch's transaction, so the contradiction preview stages the removal), from the relationship shards under `.kb/relationships` and from the authored documents or `.kb/symbols.yaml` that declare the edge, so the next sync cannot bring it back. A relationship that does not exist, a duplicate, or one the same call adds is refused with every cause listed and nothing written; a dry run previews the removal and returns `removedRelationships`. The result lists the changed files in `sourceWrites` and the relationships in `removedRelationships`.

When invoked through MCP, the dry run also attaches to Prolog and validates live relationship endpoint types before mutation. Invalid tuples such as `verified_by fact -> test` are rejected in preflight with the same relationship guidance `kb_upsert` would return.

### `kb_record`

Record a rule the way it was stated, in one call. `kb_record` takes the rule
and turns it into exactly one `kb_upsert` payload, which goes through the same
schema validation, semantic advisor, firmness and approval checks and write
path as a hand-written `kb_upsert` call; nothing is relaxed or defaulted past a
check. It then runs `kb_check` with `changed: true` for the files the code
names and returns that verdict. CLI: `kibi record --input -`.

**Parameters:**
- `statement`: the rule as one testable sentence. It becomes the body and
  `semantic_text`; its first sentence, cut to 100 characters, is the title.
- `why`: why the rule exists, in the words of whoever stated it
  (`Reason not stated` when they gave none). Sent as `kb_upsert`'s `why`.
- `restsOn` (optional): what the rule rests on, one entry per assumption in
  their words, such as a stopgap ("one organization per user, for now").
  Recorded as `rests_on`, which search and the hooks show with the rule and a
  requirement that replaces it keeps.
- `supersedes` (optional): the ids of the requirements the rule replaces,
  recorded as `supersedes` links. `why` must carry the reason each of them
  records (see [Carrying a reason through a replacement](#carrying-a-reason-through-a-replacement)).
- `dropsReason` (optional): instead of carrying a replaced reason, the
  person's words that end it. They must also be in `quote`.
- `saidBy`: `user` or `maintainer` (a `firm` requirement of `human` origin)
  or `agent` (a `default` requirement of `agent` origin).
- `quote` (optional): their words, recorded as `origin.ref`. A firm rule needs
  one, so a `user` or `maintainer` rule without it is refused by `kb_upsert`'s
  firmness check.
- `code`: `[{ file, symbol }]`, the declarations that implement the rule,
  sent as `implementedBy`. An entry that names only a file is refused, never
  linked to a declaration Kibi picked: the refusal lists the file's
  declarations and its retry carries a placeholder naming them, even when the
  file has one. A documentation page with no declaration cannot be `code`:
  the refusal gives the `kb_upsert` that records a rule about a page as a
  requirement that names the page.
- `test` (optional): an existing test id, recorded as the requirement's
  `verified_by` link and as each symbol's `coveredBy`.
- `dryRun` (optional): return the payload and `kb_upsert`'s dry run; write
  nothing and run no check.

The requirement is always new and `open`: its id is `REQ-` and the first six
words of the statement that are not filler, numbered from `-2` when that id is
taken. `kb_record` never writes `origin.approved_by`. Any other field
(facts, relationships, proof contracts, an update of an existing entity) is
refused with `VALIDATION_FAILED` (rule `record_field_unsupported`), naming
`kb_upsert` as the call that records it. A payload `kb_upsert`'s schema
refuses is refused before anything is written, with its errors.

**Accepted spellings.** Input is read in its canonical form first; a few
unambiguous variants are rewritten to it before validation, and the result
shows what was recorded and what was rewritten: `normalizedInput` (the
canonical input) and `aliasesApplied` (one line per rewrite). The stored
requirement is the one the canonical input would store.

- `code` as one `{ file, symbol }` object, or an entry given as a string:
  `"file#symbol"` or `"file:symbol"` (a `:42`, `:10-20` or `#L42` line suffix
  is not a symbol); a bare path is read as a file with no symbol, which is
  refused as above.
- a code entry's `sourceFile` or `path` for `file`. Given beside `file`, or
  beside each other, with one value they are read once and the copies listed;
  different values are refused, naming each.
- `origin.ref` for `quote`, and `rationale` or `properties.why` for `why`.
  `origin.kind: "human"` reads as `saidBy: "user"` and `agent` as `agent`; a
  `firmness` that agrees with `saidBy` is dropped. Given beside the canonical
  field with one value they are read once; a different value, or a kind that
  disagrees with `saidBy`, is refused, naming each.
- `type: "requirement"`, `title` and `tags` are ignored; Kibi derives them.

An alias that disagrees with the canonical field it maps to is refused as
before. Kibi never supplies a value only the caller knows: the person's words,
the reason, who said it.

**Already recorded.** A statement equal to a current requirement's, ignoring
case, repeated whitespace and a trailing period, writes nothing: the call
returns that requirement's `id`, `status: "already_recorded"` and `preview`
(`{ id, title, statement }`). To change or extend it, use `kb_upsert`.
What the call carried that the requirement does not record (who said it and
their quote, the reason, `restsOn`, code not linked to it, a test) is listed
in `notRecorded`; a `kb_upsert` that records the code, test and reason is the
next action, and a firm change the person must settle is in `approvalsNeeded`.

**Returns:** `id`; `upsert`, the payload sent; `written`, `kb_upsert`'s
result; `verdict`, the `kb_check` `changed: true` result (`commitAllowed`, each
finding with `blocks`); `commitAllowed`; `status` when the write needed repair;
and `nextActions` (in `data` only), the steps `kb_upsert` returned (a scenario, a test, a
claim subject, `kibi prove`). On `dryRun` it returns `id`, `upsert`,
`preview`, `valid`, `errors` and `dryRun: true`. If the check fails after the
write (in a workspace without git, for example), the call still succeeds with
the write and no `verdict`: `verdictError` says the requirement was written,
not to record it again, and which `kb_check` call gives the verdict. A derived
id whose requirement file already exists, compiled or not, gets the next
`-2`, `-3` suffix.

The result is the same as `kb_upsert` of `upsert` followed by `kb_check` with
`changed: true` for the same files: the same entities, relationships and
verdict.

### `kb_review_firm_edit`

Record the agent's verdict on its change to code that implements a current
firm requirement. `kibi check --staged` and `kb_check` with `changed: true`
block such a change (`firm_edit_unreviewed`) until every edited symbol has a
current `keeps` receipt, and the finding names this tool with the exact input
to send. Listed in every tool profile. CLI: `kibi review-firm-edit --input -`.

**Parameters:**
- `reviews`: `[{ requirementId, sourceFile, symbol, verdict, note, requestQuote?, conflictQuestion?, testId? }]`.
  `verdict` is `keeps` (the change still does what the rule says) or `changes`
  (it does not); `note` says why in one line. `sibling_holds` (with `testId`,
  a test the symbol is `covered_by`) and `sibling_not_applicable` (a `note` of
  at least 6 words) answer the commit gate's `sibling_rule_unreviewed`
  finding for new code: `requirementId` is a sibling requirement on the same
  subject, and each verdict is written to `.kb/sibling-reviews/<REQ-id>/`.
- `dryRun` (optional): validate every entry and write nothing.
- `staged` (optional): read the code and the requirement from the Git index,
  as the commit gate does.

`statementVersion` is the version shown beside the statement; a longer prefix
of the current statement's hash, up to the full hash, is accepted too. A
`holds` review with no open contradiction is refused with the `contradicted`
call to send first and the `holds` call to send after it. A review refused over
its verdict or a missing `conflictQuestion` carries the review to send instead,
with a `<placeholder>` for each value only the caller can supply. A verdict a
refusal offers has passed the check a sent review gets, beside the other reviews
of the call as the retry holds them: no choice among the offered verdicts names
one requirement and symbol twice or keeps a requirement the call contradicts. A
second review of one requirement and symbol is refused, and the retry drops it.
A verdict `kb_check` or the commit gate names is the one Kibi would take for that
symbol sent by itself. A call refused for a sibling-rule verdict has its
firm-edit reviews checked too, and its retry holds every review of the call,
with no verdict to choose where Kibi takes none. Otherwise, where Kibi has no
firm-edit review to send, the refusal leaves it out and says what to do first:
code recorded as `contradicted` that is in no commit yet must be committed
before an `assumption` can name it, and nothing is sent until then. It is the
retry input, or,
when the retry of the whole call would be over 2000 characters, one call listed
beside each refused review. A field that still holds one of Kibi's placeholders
is refused and records nothing. Where no symbol of the file implements the requirement,
the commit gate asks for no review of it.

Each entry writes a receipt under `.kb/firm-edit-reviews/<REQ-id>/`, bound to
the requirement's statement and the symbol's code; stage it with the change.
A `keeps` receipt clears `firm_edit_unreviewed` for that symbol, and a
`changes` receipt turns it into `firm_edit_breaks_rule`, which blocks until
the requirement is superseded with the person's words. A `changes` entry with
`conflictQuestion` (and `side: "make_change"`) also records a `rule_change`
assumption under `.kb/assumptions/`, returned in `assumptions`: the commit
check then warns instead, and no pull request opens until the person answers.
The other person-only decisions (a moved Kibi level, a lowered
`required_evidence`, a firm requirement the agent would supersede or restate)
are recorded as assumptions with `kibi signoff --assume -` (CLI reference). A receipt is the
agent's judgment, never the person's approval, and `kibi signoff` lists it as
such. Input rules, receipt matching and examples are in the CLI reference
under `kibi review-firm-edit`.

### `kb_supersede`

Replace a requirement with a new one in two calls, with every link moved and
every write applied or none. It is an operation of the catalog and a CLI route
(`kibi supersede --input -`); the MCP server does not list it, because the
default tool catalog is a fixed count of 19.

**Parameters:**
- `from`: The current requirement being replaced.
- `to`: The id of the new requirement. It must not exist yet.
- `statement`, `why`: The new rule and why it changed (at least 12 words). The
  earlier reason is carried onto `why`; `dropsReason` holds the person's words
  that end it instead.
- `origin`: `{kind, ref?, approved_by?}`. A firm rule needs `kind: "human"` and
  the person's words in `ref`.
- `firmness` (optional): Defaults to the old requirement's firmness.
- `rests_on` (optional): What the new rule rests on. Left out, the old
  assumptions are carried. One that the list leaves out (`[]` included) is put
  back, with a note, unless `origin.ref` quotes the person saying it no longer
  holds.
- `keep` (optional): Links to the old requirement that stay on it, each
  `{type, from, to}` exactly as the plan lists them.
- `plannedFacts` (optional): Facts for clauses the new statement changes, as in
  `kb_upsert`.
- `approvedPlanHash` (optional): The `planHash` a prior call for the same input
  returned. Not allowed with `dryRun`.
- `dryRun` (optional): Return the plan and write nothing.

**Returns:** `outcome` (`plan_returned`, `dry_run` or `plan_applied`), `from`,
`to`, `planHash`, `status` (`ready` or `blocked`), `plan`, `diagnostics`,
`written` and `nextActions`. Without `approvedPlanHash` nothing is written and
`nextActions[0].input` is the same call with the hash. `plan` is a
`kibi.compile-plan.v1` body whose `supersede` report lists `movedLinks`,
`keptLinks`, `unresolvedReferences` (a link neither moved nor kept blocks the
plan), `reviewRequired` (the moved links and scenarios to confirm against the
new statement), `factsCloned`, `openSlots`, `factsNotCarried`, `testsToReprove`
(their receipts are never changed), `proofSymbolsNamedAfter`, `sourceTags` (each
source line that names the old id, with file and line; source files are never
edited) and `documentMentions`. A stale hash fails with
`SUPERSEDE_PLAN_HASH_MISMATCH`, an approved blocked plan with
`SUPERSEDE_PLAN_BLOCKED`, and `dryRun` with a hash with
`SUPERSEDE_DRY_RUN_WITH_HASH`; each writes nothing.

### `kb_delete`

Delete one or more entities by ID, or retract exact relationship triples. The
two modes are mutually exclusive. Relationship deletion preflights the whole
batch, preserves endpoints and unrelated edges, and handles legacy relationship
shards through Kibi internals.

**Parameters:**
- `ids`: Array of entity IDs to delete
- `relationships`: Array of exact `{type, from, to}` triples to retract
- `dryRun` (optional): Preview the delete and write nothing (see below).
- `approvedPlanHash` (optional, `ids` only): Apply the authored-entity
  deletion plan whose `planHash` this is, in the same call (see below). Not
  allowed with `relationships` or `dryRun: true`.

Provide exactly one non-empty array; `ids` and `relationships` cannot be mixed.

**Returns:**
A direct delete returns `deleted`, `skipped` and `errors` (per-id failures
such as a missing entity or one with dependents); a relationship delete adds
`relationships_deleted`, per-selector `relationship_results`, and
`sourceWrites` when a canonical shard or authored source was patched. Never
edit `.kb/relationships` directly. Any call that is not a direct delete
carries an `outcome`:

| `outcome` | When | What to do next |
| --- | --- | --- |
| `plan_returned` | An id is authored in a Markdown or YAML source. Nothing is written: `deletionPlan` is a hash-bound `kibi.entity-deletion-plan.v1` and `skippedEffects` lists `kb-write` and `workspace-write`. | Review the plan, then run `nextActions[0]`: `{operation: "kb_apply_plan", input: {plan, approvedPlanHash}, required: true}`. Pass `input` unmodified. Or repeat the `kb_delete` call with `approvedPlanHash: deletionPlan.planHash`. |
| `supersession_required` | An id is an authored requirement. Requirements evolve append-only and are never deleted; nothing is written. | `nextActions[0]` is a `kb_upsert` template: upsert a replacement requirement with a `supersedes` relationship to the old one, then upsert the old requirement with `status: closed`. |
| `plan_applied` | `approvedPlanHash` matched the freshly computed plan. | The plan went through `kb_apply_plan`'s validation, journal and recovery path. `deleted`, `planHash`, `sourcePaths` and `recoveryJournalId` report what changed; `status: committed_with_repairs` with a `kb_apply_plan` recovery `nextActions` entry means the compiled retraction needs repair. |
| `dry_run` | `dryRun: true` on a relationship or direct entity delete. | Nothing is written. `wouldDelete` counts what a commit would remove (`entities` and `ids`, or `relationships` and `compiledEdges`), `sourceWrites` lists the shard and authored-source writes with their before and after hashes, and `relationship_results` describe the planned effect per selector. |

`errors` lists only real per-id failures. A returned plan is not an error, and
the call reports `status: "success"`. An id that was resolved but not covered by
the plan (a non-authored id in the same call as authored ones) is listed in
`errors` and must be deleted in a separate call.

`dryRun: true` on authored ids returns the same plan as without it, with
`dryRun: true`, since that path never writes.

`approvedPlanHash` recomputes the plan from the current sources and applies it
only when its hash still equals the approved one. A different or stale hash
fails with `DELETE_PLAN_HASH_MISMATCH` and writes nothing. A plan that requires
supersession fails with `REQUIREMENT_SUPERSESSION_REQUIRED`. Approval also
fails (`VALIDATION_FAILED`) when an id was not resolved into the plan, or when
no id produced an authored plan.

### `kb_check`

Run KB validation rules after mutations. Agents can also opt into read-only changed-file impact diagnostics for source edits while the edit context is still fresh. The MCP tool and CLI JSON route are peer interactive gates; CLI staged checks and git hooks remain the commit-time enforcement gate.

**Parameters:**
- `rules` (optional): Validation rule subset. The allowed names are maintained in `packages/core/schema/rule-registry.json` (single source for the tool schema, the TS rule registry, and the Prolog check dispatch): `must-priority-coverage`, `symbol-coverage`, `symbol-traceability`, `no-dangling-refs`, `source-relationship-parity`, `branch-store-not-compiled`, `source-path-dangling`, `no-cycles`, `required-fields`, `deprecated-adr-no-successor`, `superseded-requirement-open`, `scenario-feasibility`, `scenario-feasibility-unknown`, `exception-claim-keys`, `numeric-string-value`, `rule-key-arguments-missing`, `domain-contradictions`, `logic-coverage`, `rule-safety`, `rule-verifiability`, `query-plan-safety`, `req-status-vocabulary`, `retired-reason-missing`, `retired-owner-only`, `strict-fact-shape`, `strict-req-fact-pairing`, `predicate-verifiability`, `strict-readiness`, `semantic-completeness`, `related-requirement-unmodeled`, `quantity-duplicate`, `proof-contract-symbols`, `entity-id-style`, `domain-redundancy`, `domain-implication`, `subject-key-identity`, `subject-key-shape`, `ontology-quality`, `exception-unapproved`, `exception-approval-self-attested`, `agent-requirement-unapproved`, `requirement-rationale-missing`, `entity-context-missing`, `entity-context-acknowledged`, `decision-firm-unreferenced`, `decision-firm-superseded`, `decision-firm-edited`, `supersedes-reason-missing`, `supersedes-reason-acknowledged`, `symbol-owner-superseded`, `adr-unlinked`, `adr-proposed`, `predicate-schema-conformance`, `policy-ownership`, `policy-markers`. Canonical rules populate blocking `violations[]`. `must-priority-coverage` counts only current must-priority requirements: one that another requirement supersedes, one with a retired status, or one `closed` without the `implemented` tag owes no scenario or test (see `docs/inference-rules.md`). When the current branch's store was never compiled (missing, or empty at journal sequence 0) while `.kb/` holds authored sources, `kb_check` returns only the `branch-store-not-compiled` violation, naming `kibi sync`, plus a `migrationPlan` whose automatic `branch-store-compile` action runs it; every other rule would read an empty KB. The vocabulary-convergence rules (`entity-id-style`, `domain-redundancy`, `subject-key-identity`, `subject-key-shape`, `predicate-schema-conformance` as warnings; `domain-implication`, `ontology-quality` as info) are advisory, run by default, and report non-blocking `qualityDiagnostics` whose `evidence.witnesses` carry exact requirement IDs, fact IDs, and signatures; see `docs/cli-reference.md` for their precise definitions. `kb_check` never imports capability plugins, so these results are deterministic and offline. `policy-ownership` and `policy-markers` are canonical but inert unless a package is activated for `kibi.check-policy.v1` (such as the experimental `@getkibi/plugin-ui`); Kibi then reads that package's policy JSON as data and blocks production symbols in the policy's file set that implement no current requirement grounded in its predicates (`policy-ownership`), and implementing files that lack a marker the KB declares for their requirement's pattern (`policy-markers`). An activated policy that cannot be read blocks under the first selected policy rule. `domain-redundancy` is suppressed for pairs linked by `supersedes` or `restates`. `req-status-vocabulary` rejects requirement statuses outside the canonical+legacy vocabulary (`open`, `in_progress`, `closed`, `retired`; legacy `active`, `approved`) — e.g. ADR vocabulary such as `accepted` compiles but silently falls out of the proof ladder. `retired-reason-missing` blocks a `retired` requirement without `retired_reason`, and `retired-owner-only` blocks a current fact, scenario or test whose every owning requirement is retired (see `docs/entity-schema.md`, Retired requirements). `scenario-feasibility` blocks on a success scenario whose assumed values cannot hold, alone or together, with what the current requirements governing it require through `requires_property` facts or typed `requires_rule` rules, within each constraint's scope and validity window (each witness names a minimal set of requirements, assumption facts and requirement facts), unless an exception requirement with a non-empty `approved_by` exempts the requirement (only the clauses in its `exempts_claims`, when set); `scenario-feasibility-unknown` is advisory and lists success scenarios whose feasibility cannot be decided (no `assumes`, assumptions that contradict each other, an assumed property no governing requirement constrains, a type, unit or operator that cannot be compared, governing requirements with no common value, a governing rule the assumptions neither satisfy nor refute, or a conflict only with constraints whose validity window may not cover the scenario). `exception-claim-keys` blocks on an exception whose `exempts_claims` names a key that is not a claim of a requirement it exempts. `numeric-string-value` is advisory and lists `property_value` facts that store a plain decimal as `value_type: string` where the comparison is numeric, since strings are never coerced and such facts drop out of contradiction and feasibility checks. `exception-unapproved` (an exception that `exempts` a requirement but has no `approved_by`), `exception-approval-self-attested` (an agent-authored exception whose `approved_by` is not corroborated by `origin.approved_by` and `approval_ref`) and `agent-requirement-unapproved` (info; agent-authored current requirements without `origin.approved_by`, at most 25 per check plus one summary) are advisory approval checks. `superseded-requirement-open` blocks a requirement that another requirement `supersedes` unless its status is `closed`, and reports requirements that supersede each other (directly or through a chain) once per cycle, naming every member; `no-cycles` follows only `depends_on`. `source-path-dangling` blocks an authored `source` field that names neither an existing workspace path (a `#anchor` suffix is ignored), an existing entity id, nor an http(s) URL; a missing `source` is allowed. The authored field is dead data (the compiled `source` is always the entity's own file and `kb_upsert` never writes the field), so each finding names its automatic fix: `evidence.rewrite` for a pre-canonical `documentation/<lane>/...` or `<lane>/...` value whose file exists under `.kb/<lane>/` and is not the entity's own file, otherwise `evidence.remove` (`self` for a value naming the entity's own file, `dangling` for one Kibi cannot map), plus `evidence.refused` when the edit is not safe. It also blocks a `text_ref` shaped like one workspace file path that names no file (`evidence.field: text_ref`); such a value is rewritten only to a moved `.kb/` file and is otherwise refused for a person, never removed. The migration plan turns superseded requirements into a `close_superseded_requirements` automatic action plus one `review_supersession_cycle` per cycle, and dangling sources into the automatic `source_path_rewrite` action (whose evidence lists `rewrites` and `removals`); only a value with `evidence.refused` becomes a `review_source_path_dangling` review. `symbol-owner-superseded` (a symbol whose every `implements` target is superseded, deprecated or retired; at most 25 per check plus one summary), `adr-unlinked` (an accepted ADR no requirement or ADR links with, in either direction), `adr-proposed` (info: an ADR still `proposed` and not superseded) and `requirement-rationale-missing` (a current requirement with `origin.kind` `human` or `agent` and no `rationale` field, no `## Rationale`/`## Why` section and no ADR link; at most 25 per check plus one summary) are advisory lifecycle checks. `entity-context-missing` is canonical and blocks a current `req`, `scenario`, `test`, `adr` or observation/meta `fact` with no body context (see `docs/entity-schema.md`, Body contract); `entity-context-acknowledged` (info) counts the entities the schema 8 migration acknowledged (tagged `review:context-missing` and listed in `.kb/manifest.json`); the tag on any other entity is a violation. `kb_upsert` returns the same finding as a warning, including on dryRun. `decision-firm-unreferenced`, `decision-firm-superseded`, `decision-firm-edited` and `supersedes-reason-missing` are canonical (KB schema 9): a current requirement or ADR marked `firmness: firm` must cite the human words it rests on (`origin.ref`, or `approval_ref` on a requirement; `kb_upsert` rejects such a write up front), only a firm decision may supersede a firm one (retired superseders included; from KB schema 10 a decision without `firmness` is firm unless an agent wrote it, and the supersedes of such decisions recorded earlier are acknowledged in `.kb/manifest.json` `firmSupersedeAcknowledged`), a current decision that was firm at `HEAD` must not have its claim (title, stated meaning, recorded reason, `## Source` section, an ADR's body, or its firmness) changed, or be retired or reopened, in the working tree unless the edit cites new human words (`kb_upsert` refuses such a write up front, dryRun included), and a current superseding requirement or ADR needs a `## Why this changed` section of at least 12 words; `supersedes-reason-acknowledged` (info) counts the decisions whose supersede edges the schema 9 migration acknowledged in `.kb/manifest.json`; Kibi cannot verify that a reference points at a real person's words (see `docs/entity-schema.md`, Decision firmness). `subject-key-identity` also reports one subject or claim minted as several active facts (the same `subject_key`, or the same `subject_key`, `property_key`, `operator`, `polarity` (absent means `require`), typed value and `unit`; facts linked only by superseded or deprecated requirements are not counted), and `subject-key-shape` also reports property keys that number a clause (`clause_03_...`). `rule-key-arguments-missing` is advisory and names, for each opposing rule pair that is `unresolved` only because a condition predicate declares no `key_arguments`, the predicate (`namespace:name/arity`) and the key positions that would decide the pair. `strict-fact-shape` is a canonical blocking check as of schema 7. `strict-req-fact-pairing`, `predicate-verifiability`, and `proof-contract-symbols` are advisory modeling checks: they run by default and report as non-blocking `qualityDiagnostics`. A requirement that `constrains` a subject fact is paired either by a `requires_property` fact on the same `subject_key` or by a `requires_predicate` fact about that `subject_key` (the grounding a `replace_grounding` plan leaves): the predicate fact's own `subject_key`, else the argument its project-local `predicate_schema` names `subject` (any position), else its first argument when neither is declared, so `strict-req-fact-pairing` and `strict-readiness` report neither. `proof-contract-symbols` reports unresolved `required_proofs.symbol_id` values, type-shape required proofs, and `proof_bindings.source_file` disagreement with the named symbol `sourceFile`; Kibi does not infer TEST names from filenames. Migration diagnostics (`strict-readiness`, `semantic-completeness`) run only when explicitly selected. `related-requirement-unmodeled` is canonical and blocks a current requirement whose ledger still has `status: missing` propositions while it `relates_to` (either direction) a current requirement modeled with strict property or ground predicate facts; the finding names the modeled keys and asks for those propositions to be modeled against them or for a `supersedes` decision (requirements without a ledger, classified ledgers, unmodeled neighbours and superseded neighbours are not reported). `quantity-duplicate` is canonical from KB schema 19 and blocks two value facts of current requirements that state one quantity under different keys, unless either lists the other under `distinct_from` (see `docs/inference-rules.md`, One quantity under two keys); `kb_upsert` returns the same pairing as a `quantity-duplicate:` warning, including on dryRun, and names the twin a value change leaves stale. `logic-coverage` is enabled by default, validates explicitly declared requirement manifests against linked ground facts, and leaves requirements without a manifest as gradual-backfill debt reported by quality diagnostics. `domain-contradictions` compares strict property constraints and exact opposite predicate polarities over the same namespace, predicate name, and ordered arguments. It does not infer arbitrary equivalence between differently shaped predicates.
- `sourceFiles` (optional): Repo-relative source paths to inspect for changed-file impact diagnostics. Without `rules`, it also scopes the result to those files (see below).
- `includeMigrationPlan` (optional): With `sourceFiles`, return the full `migrationPlan` instead of `migrationPlanSummary`.
- `offset` (optional, default `0`): With `rules` or `changed: true`, the first finding to list; a rule selection or a changed check lists its findings in pages within the [result size budget](#result-size-budget).
- `staged` (optional): Inspect staged source changes when building impact diagnostics.
- `changed` (optional): When `true`, give the commit gate's verdict on every current change before anything is staged: the call runs `kibi check --changed` (the `kibi check --staged` gate over the index plus the working tree, judged on a scratch copy of the index so the real index is never written) and returns `changed: true`, `commitAllowed`, `violations`, `diagnostics`, `qualityDiagnostics`, `messages` and, when the gate printed them, `staged`, `ownerFindings`, `firmEditReviewPlan`, `firmEditReviewVerdicts` and `operationalError`. `firmEditReviewVerdicts` lists, for each symbol of a firm-edit finding, the `allowedVerdicts` `kb_review_firm_edit` accepts now and `why`; a result cut to the size budget drops `why`, and when the list is still large it groups the symbols by their `allowedVerdicts`: each entry then has `allowedVerdicts`, `plan` (the positions, counted from 0, of its symbols in `firmEditReviewPlan.reviews`) and `others` (the `requirementId`, `sourceFile` and `symbol` of each one not in the plan). No symbol is left out. `firmEditReviewPlan` is one `kb_review_firm_edit` input (`reviews`, and `staged: true` when a file has unstaged edits) for every `firm_edit_unreviewed` finding: each review has `verdict: "keeps"` and a blank `note` and `statementVersion` for you to fill after reading the code against the statement (where Kibi would not accept `keeps` it has `verdict: "assumption"` with a blank `side`, `conflictQuestion` and `note`); a requirement whose review recorded `changes` (`firm_edit_breaks_rule`) is never in it, and it is never cut to the size budget. With `sourceFiles`, only those files and `.kb` are added on top of the index. It runs as a child process, so the server's own environment never changes.
- `base` (optional, with `changed: true`): a git ref such as `origin/main`. The gate judges the commits `merge-base(base, HEAD)..HEAD` as one commit onto the merge-base, exactly as `kibi check --staged` would judge that diff, in a scratch repository (the working tree and index are not read), so a pull request is judged where a skipped or missing pre-commit hook cannot bypass it. A ref that names no commit, or no history shared with HEAD, is refused as `VALIDATION_FAILED`; so is `base` with `sourceFiles`, or without `changed`. Accepted but not listed in the tool schema, which is size-budgeted.
- `includeWorkingTreeDiff` (optional): Include unstaged working-tree content/diffs for the supplied `sourceFiles`.
- `includeImpactDiagnostics` (optional): Include changed-file diagnostics such as `symbol_granularity_violation`, `symbol_semantic_review_needed`, `source_file_unowned` and `requirement_statement_unverified` in structured output.
- `maxDiagnostics` (optional): Cap returned impact diagnostics. Graph validation violations are not capped by this value.
- `workspaceRoot` (optional): Workspace root for impact diagnostics. Defaults to the MCP server workspace.
- `async` (optional, default `false`): Start the check as a background job and return a `kibi.job.v1` receipt (`jobId`, `status: "running"`, `pollWith: "kb_job_status"`) immediately instead of holding the request until the tool timeout. Use for full checks on large KBs that would exceed `KIBI_MCP_TOOL_TIMEOUT_MS`. This needs the opt-in `kb_job_status` tool (`KIBI_MCP_OPTIONAL_TOOLS=kb_job_status`); without it, `async: true` is ignored and the check runs synchronously. Poll `kb_job_status` until `status` is `succeeded` (full result under `result`) or `failed` (error under `error`). Jobs are process-local: they are not persisted and are dropped on server restart.

**Returns:**
Validation report with any hard violations found and suggested fixes. `structuredContent.evaluated` says what the run evaluated: `ruleCount`, the number of rules that ran; `rules`, their names, only when some default rule did not run (a `rules` selection, only `branch-store-not-compiled` when the branch store was never compiled, none when `rules: []`); and for `domain-contradictions` `domainContradictions.factPairsExamined`, the number of distinct pairs of requirement facts the rule compared (strict property facts of two current requirements on the same subject and property, predicate facts with the same namespace, name and arguments, and decision facts agreeing on every key argument). The text summary repeats it, so "No violations found" over zero pairs reads as nothing to compare, not as consistency. `structuredContent.violations[]` is the blocking correctness lane: graph, schema, contradiction, query-plan, and staged enforcement failures live there and continue to drive `count` and failure status. `structuredContent.qualityDiagnostics[]` is the additive audit-quality lane for non-blocking modeling, coverage-depth, symbol fanout, duplicate-coordinate, broad-requirement, status, strict-fact, and telemetry-acceptance review signals.

Rule filtering affects the audit-quality lane. When `rules` is omitted, MCP runs the normal full validation profile and also performs the full-KB audit-quality scan that populates `qualityDiagnostics[]`. When `rules` is supplied, MCP preserves the requested scoped validation and skips that full-KB advisory scan so iteration stays fast and predictable. Source impact diagnostics are independent: pass `includeImpactDiagnostics: true` with `sourceFiles` or `staged: true` when you need changed-file review during a filtered check. When `sourceFiles` is supplied, `qualityDiagnostics[]` lists only the advisory findings that concern those files (findings on the files, on their symbols, or on the entities those symbols link to); the KB-wide rest is reduced to one `scoped_check_omitted_quality` info diagnostic with per-rule counts. Run `kb_check` without `sourceFiles` for the full audit.

A check scoped to `sourceFiles` (without `rules`) also scopes its blocking `violations[]`. It lists the violations on an entity a changed symbol links to (or on those symbols), on an entity whose `.kb/` document differs from `HEAD` (staged, unstaged or untracked: the agent's own writes), on a relationship with either end among those, or whose source is a checked file, and every store-level violation (`branch-store-not-compiled`, `kb-consistency`, `source-relationship-parity`, or one without an entity). The rest are counted in `omittedViolations` (`total`, `byRule`); `count` still includes them, the text summary says they still block the unfiltered check, and such a result never reads as a pass. The migration plan is still built from every violation but is returned as `migrationPlanSummary` (hash, status, counts, action counts by code and up to ten blocked action ids) unless `includeMigrationPlan: true`. A scoped result larger than 24,000 characters is cut to that budget and marked `truncated: true` with a `truncation.hint`: advisory `qualityDiagnostics` are reduced to one `check_quality_truncated` count first, then blocking violations past the budget are listed in `violationGroups` by rule, count and up to 20 entity ids. Impact diagnostics are never cut. `kibi check --staged` lists every finding in full.

A `kb_check` with neither `rules` nor `sourceFiles` also returns `symbolDebt` (`total` and `fileCount`): the declarations without a `.kb/symbols.yaml` record in source files that have at least one record, and the files holding them. `includeSymbolDebt: true` adds `files[]` with each `path` and its `unrecorded` titles (CLI: `kibi check --symbol-debt`). It never blocks and adds no violation; the staged gate judges those declarations only when a commit adds or changes them. The text summary adds one "Symbol records (not blocking)" sentence when the total is above zero.

A `kb_check` without `rules`, with or without `sourceFiles`, keeps its structured result within a 24,000-character budget: advisory `qualityDiagnostics` become counts by id first, then a `migrationPlan` becomes `migrationPlanSummary` (unless `includeMigrationPlan: true`), then blocking findings past the budget are listed by rule and entity id in `violationGroups`. `count` keeps the full number, every blocking rule stays named, and `truncated: true` with `truncation.hint` says the result was cut. A `rules` selection lists its findings in pages within the same budget: it lists the findings that fit from `offset` (default 0), and `truncation` gives `total`, `omitted` and `nextOffset` for the next page. `kibi check --format json` lists every finding. The impact lists of a check with `sourceFiles` (`impactDiagnostics`, `linkedEntities`, `extractedSymbols`, `nextActions`, `sourceFiles`) keep to two fifths of the budget, blocking impact diagnostics first, and `truncation.lists` gives the listed and total entries of each list it cut. A `changed: true` check keeps to the same budget: the blocking `violations` come first, from `offset`, and the violations past the page are counted by rule in `truncation.omittedByRule`; `qualityDiagnostics`, `ownerFindings`, `diagnostics` and `staged.files` are cut after their blocking entries (`staged.diagnostics`, which repeats `diagnostics`, is left out of a cut result) and `truncation.lists` names how many entries each left out. `count` keeps the full number of violations. The `symbolDebt` file list, when asked for, lists the files that fit in what the budget leaves and counts the rest in `filesOmitted`.

When diagnostic mode has produced `.kb/usage.log`, the unfiltered scan evaluates `kibi.telemetry-acceptance.v1` over its latest 200 events. It ranks advisor/preflight bypasses, edits of requirement-linked files that no lookup preceded (from host hook rows), source lookup misses, stalled proof-gap recovery, receipt gaps, and repeated mutation failures as `category: telemetry` recommendations. Diagnostic callers may supply opaque `session_id` and `actor_id` metadata; when both evidence records expose an identifier, advisor/preflight correlation requires equality and never borrows evidence across an explicit boundary. Stale or incomplete evidence stays `insufficient_evidence`; absence of observable fields is never interpreted as a pass. A missing log is skipped because MCP diagnostic logging is opt-in. Use the CLI-only `kibi usage-metrics --format json --require-acceptance` route when a hard completion gate is required, and `kibi usage-remediation --format json` for exact read-only repair evidence.

Every finding carries `blocks`, what it stops: `"commit"` (the commit gate refuses a commit over it), `"merge"` (the full check fails over it, so CI refuses the merge) or `"none"` (advice). An unfiltered or rule-filtered check tags `violations` and `violationGroups` `merge`, blocking `qualityDiagnostics` `merge`, blocking `impactDiagnostics` `commit` and every other finding `none`; a `changed: true` check tags every violation `commit` and every other blocking finding `commit`. The envelope's `diagnostics` restate violations and carry no tag.

Quality diagnostics use explicit `severity` and `blocking` fields. `severity: "review"` and `severity: "info"` are advisory and do not fail checks by default; `severity: "warning"` is still non-blocking unless `blocking: true`; `severity: "error"` or `blocking: true` is a hard failure signal. Existing hard violations remain in `violations[]` rather than being downgraded into the advisory lane.

When impact diagnostics are enabled, `structuredContent` also includes `impactDiagnostics`, `sourceFiles`, `extractedSymbols`, `linkedEntities`, and `nextActions`. `extractedSymbols` does not repeat each symbol's links; `linkedEntities` lists them with the symbol they come from. A `requirement_statement_unverified` diagnostic quotes the requirement's statement once, in `evidence.statement`. Advice that diagnostics of one kind share (it names the diagnostic's own ids only through its fields) is listed once in `impactAdvice`, and each such diagnostic carries `advice`, its index there, instead of a `suggestion`; a diagnostic with advice of its own keeps its `suggestion`. Each impact diagnostic is returned once: it is in `impactDiagnostics` and not repeated in `qualityDiagnostics`, the `migrationPlan` review action for it carries `evidence.diagnostic` as `{ id, entityId, listedIn: "impactDiagnostics" }`, and the text content writes a suggestion that several diagnostics share once, above their messages. Impact diagnostics follow the same blocking convention: advisory unless their severity is `error` or `blocking` is true. `symbol_granularity_violation` means a changed behavioral symbol has only coarse ownership when a narrower anchor is available and remains blocking. `symbol_semantic_review_needed` can fire even when graph coverage already exists; it tells the agent to inspect whether linked requirements, scenarios, and tests actually cover the changed behavior or UI copy. On a changed behavioral symbol in a file that no manifest symbol links to a requirement, the same warning says no recorded intent covers it and asks the agent to link it to an existing requirement or record a new requirement with a scenario, unless the change leaves behavior unchanged; recording it is part of finishing the change. `source_file_unowned` (`info`) fires for each file named in `sourceFiles` that no manifest symbol links to a requirement, including files Kibi does not extract symbols from (HTML templates): it says that no link does not mean no rule and lists in `evidence.candidates` the current requirements whose titles share the file's path words (layout words such as `src`, `app` and `pages` and file extensions are ignored), or a `kb_search` call when none does. The match is lexical; candidates are to confirm with `kb_query`, not owners. Kibi reports the linked entities and suggested MCP calls, but it does not prove prose semantics.

Kibi's rules compare links, coverage and facts, never code with a requirement's prose, so a change that contradicts a requirement can pass them all. For every current requirement a changed behavioral symbol implements (by manifest `implements` link), an impact-enabled `kb_check` emits `requirement_statement_unverified` (`warning`, not blocking): it names the changed symbols, quotes the requirement's `semantic_text` and gives its firmness, and the text summary then opens with "No structural violations found" and the requirement ids instead of "No violations found". A requirement whose own document changed in the same change is left to the firmness and supersede checks; closed, superseded and deprecated requirements are skipped. If the changed code no longer does what a quoted requirement says, the request conflicts with a recorded rule: ask the person before keeping the change.

The structured check response also includes `migrationPlan` (`migrationPlanSummary` for a scoped check). Treat its actions
as typed evidence, not prose suggestions; apply only ready automatic actions
with an explicit hash/action approval through `kb_apply_plan`.

**Example:**
```json
{
  "sourceFiles": ["src/app/pages/upload/upload-page.component.ts"],
  "includeImpactDiagnostics": true,
  "includeWorkingTreeDiff": true
}
```

### `kb_job_status`

Registered only when `KIBI_MCP_OPTIONAL_TOOLS` names it (or is `all`).

Poll a background job started by a long-running operation called with
`async: true` (`kb_check` and `kb_apply_plan`). This tool is MCP-server-native: jobs
live in the server process, so there is no CLI counterpart and no persistence
across restarts.

**Parameters:**
- `jobId` (required): The `jobId` from the `kibi.job.v1` receipt returned by the async call.

**Returns:**
A `kibi.job.v1` object: `status` is `running`, `succeeded` (full result
envelope under `result`), `failed` (error message under `error`), or
`unknown` (no such job in this server process).

**Example:**
```json
{ "kb_check": { "async": true } }
{ "kb_job_status": { "jobId": "job-kb_check-1-9f2a" } }
{ "kb_apply_plan": { "plan": { "...": "..." }, "approvedPlanHash": "<64 hex>", "async": true } }
{ "kb_job_status": { "jobId": "job-kb_apply_plan-2-4c1d" } }
```

## Diagnostic usage log (opt-in)

This local log is separate from the anonymous usage statistics described in
[Usage telemetry](telemetry.md), and is never sent. Kibi writes no diagnostic
log by default. Installing a host plugin, enabling it, or running the MCP
server never turns logging on. Until an operator opts in,
`.kb/usage.log` is not created and no row is written.

Opt in per workspace with either signal:

- `--diagnostic-mode` on the MCP command line, when you own that command line.
- `KIBI_DIAGNOSTIC_MODE=1` in the server environment, for hosts where a plugin
  owns the command line. Set it in the host's MCP server `env` block.

`KIBI_DIAGNOSTIC_MODE` is shared by every surface: the MCP server, the CLI JSON
routes (`kibi <route> --input`), and the Claude Code plugin hooks all honor it,
so exporting it once in the environment your agent host inherits covers all of
them. The older CLI-only `KIBI_CLI_DIAGNOSTIC_MODE=1` still works.

Opting out is removing the signal; no other state persists.

While opted in, every row carries `interface`, `host`, `package_version`, and
`workspace_root` so rows stay attributable across worktrees, hosts, and Kibi
versions. Host plugins set `KIBI_MCP_HOST` for attribution only; it is not an
opt-in signal and never enables logging on its own. The same value decides
whether the discovery tools repeat their `data` JSON in the text part:
`claude-code` and `codex` (or a client that calls itself `claude-code` or
`codex-mcp-client` on initialize) get the text summary alone because the host
gives the model `structuredContent`, and every other host keeps the JSON copy. `KIBI_MCP_STRUCTURED_TEXT=omit` or `embed`
overrides that for any host. CLI rows take `host` from
`KIBI_HOST` (or `KIBI_MCP_HOST`) and recognize Claude Code shells; otherwise
they record `unknown`. Rows record business arguments and agent-supplied
telemetry metadata, and the log stays local to the workspace under
`.kb/usage.log`.

The host plugin hooks (Claude Code, Cursor, Codex, ZCode, and OpenCode) add
rows with `interface: "hook"` under the same opt-in. They record the agent
activity around Kibi calls rather than Kibi operations, and every row names its
`host` and the host `session_id`, so one session's lookups and edits can be put
in order. All hosts write two kinds of row:

- `hook_action: "kb_usage"` when a tool call ran a Kibi operation, through MCP
  or a `kibi <route>` shell command, with the canonical name in `kb_operation`
  (`kb_search`, `kb_query`, …);
- `hook_action: "edited"` for each source, test, or `.kb/` file an edit tool
  changed (`path`, `path_kind`), with the requirements the file's symbols
  implement in `requirement_ids`. Docs, config, and generated paths are not
  recorded.

The Claude Code plugin also records whether a requirement snippet was shown or
suppressed and whether the session had used Kibi yet (`kb_used_before`).
Hook rows never enter the bounded window of operation events, so a busy
editing session never pushes operations out of it. The only metric that reads
them is `lookup_before_first_edit`: per host session, did a `kb_search` or
`kb_query` run before the first edit of a file with non-empty
`requirement_ids`? It is `not_applicable` when no hook recorded such an edit.

Counts are only recorded when they can be read. A call whose payload cannot be
parsed records `result_count: null` rather than zero, and acceptance metrics
treat unreadable counts as insufficient evidence instead of a pass.

## Discoverability

- MCP clients discover available tools through `tools/list`.
- MCP clients discover available prompts through `prompts/list` and `prompts/get`.
- Allowed static values are encoded directly in each tool's `inputSchema` enums.
- `kb_upsert` advertises `proof_contract`, `proof_bindings` and `proof_receipts` as one-line stubs, because every session loads the tool list and their full schemas are about 17k characters. Input is still validated against the full contract, and a rejection under one of these fields includes that field's full schema. The `proof` resource of the `kibi-usage` skill (`kb_skills`) explains how to write a proof contract; `kibi upsert --schema` prints the full input schema.
- There are no separate runtime listing tools for entity or relationship types.

## Public Prompts

### `/kibi-bootstrap`

Interactive onboarding workflow for day-0 KB activation. It guides agents to interview the human about knowledge sources outside the code, call `kb_plan_bootstrap` with the declared sources and cited intent claims, ask at most four further bounded questions when requested by the planner, present the complete hash-bound plan for approval, call `kb_apply_plan` once, and finish with `kb_check`/`kb_status`.

## Branch Behavior

- The server attaches to the exact active Git branch name, or `KIBI_BRANCH`
  when set. Git-valid slash, Unicode, `@`, and `#` names are preserved
  verbatim.
- The compiled store lives at `.kb/branches/<sha256(exact-branch)>/` and is
  verified by a versioned `branch.json`. A missing store is compiled from the
  current checkout's tracked sources; Kibi never copies another branch store.
- Git remains the merge and conflict authority. Unresolved authored-file
  conflicts block compilation; Kibi does not select merge winners.
- Branch KBs are revalidated and updated automatically on branch change—no
  server restart is required for normal branch operations.
- You can override the branch selection by setting `KIBI_BRANCH` before
  starting the server; the value is validated without normalization.
- Branch garbage collection is not part of the public MCP interface. Use
  `kibi gc` or automation hooks; deleted stores are quarantined before any
  explicit purge.

### KB Auto-Refresh

For same-branch workflows, MCP validates the attached branch KB against filesystem stat metadata before attach-sensitive operations.
When MCP detects a KB replacement for the same branch, it triggers a controlled re-attach flow.

- The session stores an `attachedBranchStamp` at attachment time.
- MCP recomputes the latest branch stamp with `readBranchKbStamp` and compares it with `sameBranchKbStamp`.
- If stale, MCP runs a full `refreshAttachedBranchKb` attempt.
- For transient refresh failures, MCP retries through `refreshAttachedBranchKbWithRetry`.
- If recovery fails, MCP returns a `KbRefreshError` and the operation fails closed.

This behavior is important after external branch operations such as `kibi sync --rebuild`, where the branch KB snapshot can be replaced while the MCP process stays running.

## Workspace Routing

Hosts start an MCP server once per project and then let the agent work
elsewhere, most often in a git worktree. A server that stayed attached to the
checkout it started in would answer from another branch, and nothing in the
result would say so. Every Kibi tool call is therefore answered from the
workspace the caller is working in, decided per call:

1. An explicit `workspaceRoot` argument (every tool accepts it): the absolute
   path of the directory the call is about. Host plugins with pre-tool hooks
   (Claude Code, Codex, Cursor, ZCode) fill it in from the agent's current
   directory; any agent in any harness can pass its working directory.
2. Otherwise the client's MCP roots, when the client declares the `roots`
   capability: the first root that lies in a Kibi workspace. Roots are cached
   while the client reports `notifications/roots/list_changed` and asked for
   per call otherwise.
3. Otherwise the workspace the server is attached to.

A different workspace is served by a child `@getkibi/mcp` started there: the
workspace's own project-local install when it has one, so the child matches
that branch's code, else this server's entry. Children are pooled (at most
four), reused across calls, and retired after ten idle minutes; the first call
into a workspace pays its start (one to two seconds) and, for a branch store
that was never compiled, the compile that any attach pays. An async `kb_check`
started in a child is polled by `kb_job_status` in the same child. A routed call
is logged, in diagnostic mode, by the child in that workspace's `.kb/usage.log`.

Routing is limited to worktrees of the attached repository (same git common
directory), directories under the client's declared roots, and the
`KIBI_MCP_ROUTABLE_ROOTS` allowlist (path-delimited). Anything else, a directory
no Kibi workspace owns, or a child that fails to start is answered from the
attached workspace with a `workspace_mismatch` diagnostic:

```json
{
  "code": "workspace_mismatch",
  "severity": "warning",
  "message": "Answered from /repo, not from the requested workspace /other: ...",
  "detail": {
    "requested": "/other",
    "resolved": "/other",
    "answeredFrom": "/repo",
    "reason": "not_routable"
  }
}
```

`reason` is one of `pinned`, `not_a_kibi_workspace`, `not_routable`, or
`unavailable`. A tool that writes (`kb_upsert`, `kb_record`,
`kb_review_firm_edit` and the other writes) is not answered from the attached
workspace in these cases: the call fails with an error naming both workspaces
and the reason, so a record or receipt never lands in the wrong knowledge base.
A successful route adds nothing to the result; the tool list is always the
attached server's.

`KIBI_WORKSPACE` (or `KIBI_PROJECT_ROOT`, `KIBI_ROOT`) pins the server to one
workspace and disables routing; `KIBI_MCP_ROUTING=0` disables it without
pinning. Host plugin launchers set `KIBI_MCP_ATTACH_ROOT` to the session's
workspace and start the server there; unlike the pinning variables it leaves
routing enabled. Routed children run with `KIBI_MCP_ROUTED=1` and never route further.
For `kb_check`, a `workspaceRoot` that no Kibi workspace owns keeps its older
meaning: the tree to inspect for impact diagnostics. The CLI JSON routes do not
take `workspaceRoot`; they run in the current directory, which makes them the
fallback when a result reports a mismatch.

## KB Dependencies

A project can read the knowledge bases of other repositories it depends on,
such as a library it calls or the other services that share a user journey,
without mixing them into its own KB. The read tools `kb_search`, `kb_query`,
`kb_status`, `kb_find_gaps`, `kb_coverage` and `kb_graph` accept a `kb`
argument: the name of a dependency declared in `.kb/dependencies.json` and
pinned in `.kb/dependencies.lock.json` (see
[`kibi deps`](cli-reference.md#kibi-deps-lockfetchstatus)).

```json
{ "query": "how are refunds approved", "kb": "billing-service" }
```

The call is answered by that repository's own KB at the pinned commit:

- The pinned commit is fetched once into a shared cache
  (`$KIBI_DEPENDENCY_CACHE`, else `$XDG_CACHE_HOME/kibi/dependencies`, else
  `~/.cache/kibi/dependencies`) as a detached checkout, and compiled into that
  checkout's own read-only snapshot store on first read.
- A child `@getkibi/mcp` started in the checkout (this server's own entry, with
  `KIBI_KB_DEPENDENCY=<name>@<commit>`) answers it, pooled and retired like the
  children of [Workspace Routing](#workspace-routing). This server's engine,
  branch store and sync never see the dependency, so its size never slows this
  project's KB.
- The result carries a `detached_head_read_only` diagnostic naming the
  dependency and its store.
- A dependency is never written. Tools without a `kb` input (`kb_upsert`,
  `kb_delete`, `kb_apply_plan` and the other writes) refuse a call that names
  one with "`<tool>` does not take a kb scope: KB dependency '`<name>`' is
  read-only", instead of dropping `kb` and acting on this project's KB.
- With `workspaceRoot`, the dependencies of that workspace are used.
- `KIBI_WORKSPACE` and `KIBI_MCP_ROUTING=0` do not block a dependency read:
  the caller asked for it by name.

Dependencies must carry KB schema 6 or newer, and no newer than this Kibi
reads. The answer is only as complete as the dependency's committed KB at the
pinned commit: Kibi reads its `.kb/` sources as they are, so a release made
before that repository wrote any requirements answers with nothing. An unknown,
unpinned or stale dependency fails the call with its code
(`DEPENDENCY_UNKNOWN`, `DEPENDENCY_NOT_LOCKED`, `DEPENDENCY_LOCK_STALE`, and
the others in the
[error reference](error-reference.md#kb-dependency-errors-dependency_)) instead
of answering from this project's KB. The CLI read commands take the same scope
as `--kb <name>`, and their JSON routes accept `kb` in the input.

## Recommended Agent Workflow

1. **Interactive Bootstrap**: Start with the `/kibi-bootstrap` workflow, inspect typed status, and let `kb_plan_bootstrap` return any bounded context questions. Always preview candidates for user approval before applying.
2. **Gather Context**: Use `kb_search` for discovery (ask it a direct question or decompose broad tasks into focused probes; read `data.answer` for the governing requirements) and `kb_query` for exact follow-up.
3. **Inspect Freshness**: Use `kb_status` when branch or stale-state confidence matters.
4. **Analyze**: Use `kb_find_gaps`, `kb_coverage`, and `kb_graph` for curated reporting.
5. **Check Source Impact**: After meaningful source edits, run `kb_check` with `changed: true` and the edited `sourceFiles`: it returns the verdict `git commit` will give, and findings with `blocks: "commit"` stop the commit. `includeImpactDiagnostics: true` with `includeWorkingTreeDiff: true` adds the edit's impact diagnostics without the gate's verdict.
6. **Execute Changes**: Model prose with `kb_model`, preflight with `kb_upsert` and `dryRun: true`, then use `kb_upsert` to create/update entities and relationships.
7. **Validate**: Run `kb_check` after structural changes. Use explicit `rules` during iteration for scoped validation; run an unfiltered `kb_check` before completion to include the full-KB `qualityDiagnostics[]` audit scan.
8. **Clean Up**: Use `kb_delete` only for intentional removals after validating dependencies.

**Modeling note:** Use `flag` for runtime/config gates. Bug and workaround notes belong in `fact` entities, usually with `fact_kind: observation` or `meta`. **Strict facts** drive contradiction checks; observation/meta are non-blocking notes.
## Error Handling

The MCP server returns structured errors for:
- Invalid parameters (missing required fields, invalid enum values)
- Referential integrity violations (attempting to delete entities with dependents)
- Branch KB startup/attach failures
- Validation failures

Always check error responses before proceeding with more mutations. For common validation failures and recovery payloads, see `docs/error-reference.md`. In particular, strict fact writes must use `subject_key`, `property_key`, `value_type`, and exactly one typed `value_*` field; do not use `subjectKey`, `propertyKey`, or generic `value` in `kb_upsert.properties`.

## Determinism Guarantees

- Query results are sorted and de-duplicated for consistency
- MCP responses use explicit field names and fixed shapes
- Validation output is stable across repeated runs on unchanged KB state
