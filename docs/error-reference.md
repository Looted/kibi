# Kibi MCP Error Reference

Use this reference when an MCP mutation fails. Fix the payload instead of falling back to prose-only `links` or `text_ref`.

## `must NOT have additional properties`

**Likely cause:** The payload used fields not accepted by `kb_upsert.properties`, often an invented name such as a generic `value`. An exact camelCase spelling of a fact field (`subjectKey`) is read as that field.

**Common fixes:**

| Invalid | Valid |
| --- | --- |
| `value: true` | `value_type: "bool"` and `value_bool: true` |

If starting from prose, call `kb_model` with `mode: "requirement"` and apply its sequential `applyPlan` instead of guessing field names.

## Invalid `status`, `fact_kind`, `operator`, or `value_type`

Use the enum values shown in the MCP `inputSchema`. For property facts, common values are `fact_kind: "property_value"`, `operator: "eq"`, and `value_type: "bool" | "int" | "number" | "string"`.

A `req-status-vocabulary` finding on a requirement written with a legacy status (`accepted`, `proposed`, `draft`, `deprecated`, `superseded`, `rejected`) gets a `req_status_vocabulary_map` review action in the `kibi migrate` plan, with the suggested status (`accepted` -> `open`) and any semantic-inventory drift the new status would expose. Approve it by id (`--approved-action req-status-vocabulary-map-<REQ>`); a re-derive planned for that drift depends on it.

## Incomplete `property_value` fact

`fact_kind: "property_value"` requires:

- `subject_key`
- `property_key`
- `operator`
- `value_type`
- exactly one of `value_string`, `value_int`, `value_number`, `value_bool`

## Incomplete `predicate` fact

`fact_kind: "predicate"` requires:

- `predicate_name`
- non-empty `predicate_args`
- `canonical_key`

Call `kb_model` with `mode: "predicates"` before hand-writing ontology predicates.

## Incomplete logical claim provenance

`claim_key` is derived from `claim_text`, so a grounding fact (`property_value`, `predicate`, `rule`) only has to send the exact atomic clause as `claim_text`: Kibi fills in the key on `kb_upsert` and on `kibi sync`. A `claim_key` sent with the text must equal the derived key (`kb_model` with `mode: "analyze"` returns it for that clause); a `claim_key` without `claim_text` is rejected. Do not invent or reuse a key for different prose.

An `observation` or `meta` fact is a non-grounding review note, so it quotes the claim it is about in `claim_text` alone and gets no key. The error `/properties must have required property 'claim_key'` came from releases before the key was derived; upgrade, or send the pair `kb_model` returned.

If `kb_check` reports `logic-coverage`, compare the requirement `logic_claims` manifest with its linked `property_value` and `predicate` facts. Ground every missing key, add any omitted linked key to the manifest, and keep ambiguity or ontology gaps explicitly unresolved rather than satisfying the check with an observation.

If `kb_coverage.repairPlan.status` is `partial`, do not execute it as a complete migration. Its `scope.excludedByPagination` count identifies omitted actionable requirements; rerun requirement coverage with `offset: 0` and a large enough `limit`. Apply only `ready` batches, never infer that `blocked` means safe to skip, and rerun coverage after each validated sequential batch because new downstream gaps can become visible as prerequisites are repaired.

## Invalid entity origin

`origin` is an object with a required `kind` (`human`, `agent`, `migration` or `import`) and optional `ref`, `approved_by` and `recorded_at` (ISO 8601). Unknown kinds and unknown fields are rejected by `kb_upsert` and, in Markdown frontmatter, by `kibi sync` (classification `Invalid Entity Origin`). To keep a stored origin, omit `origin` from the upsert instead of copying it.

## Invalid firmness

`firmness` is allowed only on requirements and ADRs and must be `firm`, `default` or `exploratory` (classification `Invalid Firmness` in `kibi sync`). A `kb_upsert` that sets `firmness: firm` without `origin.ref` (or `approval_ref` on a requirement) fails with `Entity validation failed: firmness: firm needs origin.ref ...`: set the ref to the message, review or ticket where a human stated the rule, or use `firmness: default` for a delegated or agent choice. Kibi only checks that a reference is present, so never mark your own choice firm or cite words a person did not say.

## Firm decision edited in place

`kb_upsert` fails with `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its title, statement, body or firmness in place` when a write changes the claim of a current requirement or ADR whose firmness is `firm` (explicit, or read from a non-agent origin) without citing new human words. `kb_check` reports the same edit made directly on disk as `decision-firm-edited` (compared with `HEAD`). Ask the person who stated the rule. If they agree, either repeat the write with `origin.ref` (or `approval_ref` on a requirement) quoting their new words that agree to this change (words already recorded do not), or supersede the decision with a new `firmness: firm` one that cites them; otherwise leave it and propose the change. To undo a direct edit, restore the file from `HEAD`. Context sections, tags, status and relationships can be changed without a reference.

## Supersede without a reason

`supersedes-reason-missing` blocks a current requirement or ADR that supersedes another without a `## Why this changed` section of at least 12 words. Add the section to the new entity's body: name the evidence (a failing test, a measured cost, a constraint the old decision missed, a new requirement) and answer the old decision's reasoning. A preference is not evidence; propose it instead of superseding. `decision-firm-superseded` blocks a replacement of a firm decision that is not firm itself: ask the person who stated the rule, and record their agreement as `firmness: firm` with `origin.ref` to their words.

## Proposition-complete ingestion failed on a relationship update

`kb_upsert` on an existing requirement that only adds relationships (for example `specified_by` to a new scenario) keeps the stored proposition ledger: when the payload has no `semantic_*` or `logic_claims` field and its `title` and `text_ref` (if given) equal the stored values, Kibi merges the stored `semantic_text`, `semantic_inventory`, `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `semantic_clauses` and `logic_claims` (and the stored `text_ref` when the payload omits it) under the payload, and checks the merged requirement. If you still see `semantic_inventory_version must be 'kibi.semantic-inventory.v1' ... received 0`, the payload changed the prose or supplied part of the ledger: either send only `title`, `status` and the relationships, or send the complete ledger returned by `kb_model` with `mode: "analyze"` for the new prose.

## `<REQ> would be written as a current requirement without a complete proposition inventory`

`kb_upsert` judges an update of a stored requirement as its file will read after the write: the stored status, prose and ledger with the payload's fields on top. A payload such as `{"title": "...", "status": "closed"}` on a `draft` requirement that never had an inventory passes on its own fields, but would leave a current requirement whose prose has no inventory, which `kibi sync` rejects with `proposition-complete ingestion failed: semantic_inventory must contain exactly N proposition(s); received 0`. Kibi refuses it at the write instead. Run `kb_model` with `mode: "analyze"`, the requirement's `id` and its complete `semantic_text`, then send the returned inventory contract (`semantic_inventory`, `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `logic_claims`) in the same `kb_upsert`; propositions you cannot model stay as `ontology_gap` or `missing` entries. To retire the requirement instead, supersede it. `kibi migrate` does not derive an inventory for a requirement that has none; it only re-derives one that drifted.

The same check applies when the store does not hold the requirement but its file exists, for example a file `kibi sync` could not extract because of a legacy `status: implemented`: `kb_upsert` reads that file's front matter as the stored state, so a status-only write on a file with pinned `semantic_text` and no inventory is refused here too, and nothing is written.

## Quarantined source (`source-quarantined`, `SOURCE_EXTRACTION_FAILED`, `INVENTORY_INGESTION_FAILED`, `PENDING_SOURCE_HASH_DRIFT`, `PENDING_SOURCE_MISSING`, `PROOF_RECEIPT_HISTORY_REWRITTEN`)

`<file> is quarantined (<CODE>), so the entities and relationships it declares are left out of the compiled KB: <error>` means `kibi sync` compiled every other source and left this one out; it exits 0 and prints the same message with its fix. `kibi check`, `kb_check` and the staged gate report each quarantined source as a blocking `source-quarantined` violation until it compiles, and the pre-commit gate blocks every commit meanwhile. The fix is in the message: `kibi migrate` for an inventory or a legacy status, `git add <file>` or `kb_upsert` for a pending source that drifted, `kibi branch recover --apply` or restoring the file for a pending source that is gone, an edit of the front matter for an extraction error, `git checkout HEAD -- <file>` for a proof receipt history that was rewritten (a committed receipt was changed, or removed with no receipt as new left in the file; `kibi proof compact`, pruning and proof ingest keep a newer one). The next `kibi sync` lifts the quarantine.

## Knowledge base written by a newer Kibi (`KB_SCHEMA_NEWER`)

`This knowledge base uses Kibi schema N, but this Kibi supports schema M at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.` means `.kb/manifest.json` records a schema (or a manifest format) newer than the Kibi that ran. Every CLI command that reads or writes the KB, every MCP tool except `kb_skills`, and every agent hook refuse it, so nothing is synced, quarantined or rewritten by a Kibi that would misread it. A JSON route (`--input`) and an MCP tool answer with an error envelope whose `error.code` is `KB_SCHEMA_NEWER`; a hook says it once at the start of the session and then builds nothing from the KB. `kibi doctor`, `kibi skills`, `kibi telemetry`, `kibi usage-metrics`, `kibi usage-remediation` and `kibi engine` still run; `kibi doctor` shows the schema as a failing `.kb/ manifest` row. The fix is to upgrade `@getkibi/cli` and the plugin of every host that works on the project; do not edit `.kb/manifest.json` to a lower number.

## Uncompiled authored source (`source_extraction_failed`)

`<file> cannot be compiled, so the entities and relationships it declares are missing from the KB: <error>` means `kibi sync` could not extract an authored `.kb/` file, so `kb_query`, `kb_coverage` and `kb_upsert` do not see what it declares. `kb_check` reports it as a blocking `source-quarantined` violation, and `kb_status` reports the stale reason `source_extraction_failed` (and `dirty: true`) until the file compiles. An error on `/status` usually means a legacy requirement status: run `kibi migrate --yes`, which maps `implemented`, `done` and `completed` to `closed` with the tag `implemented`, or set `open`, `in_progress`, `closed` or `retired` (with `retired_reason`) in the file. For a YAML syntax error (the message ends with a line and column such as `(3:1)`), edit the file: `kb_upsert` reads the same front matter and fails on it too. For any other error, fix the named front matter field (edit the file, or rewrite the entity with `kb_upsert` so the write replaces the failing field), then run `kibi sync`. `kb_search` still reads such a file's readable fields and body, and names it as a quarantined source in its notes; `kibi sync` cannot lift the quarantine.

`Upsert of <ID> refused: <ID> exists in <file> but is not compiled (<error>), and this write would leave the file uncompilable: <error>` means the write merges into that existing file and the result still would not compile. Send the field that fixes the error (for example a valid `status`). `... exists but kibi sync cannot compile it (...), and its front matter does not parse` means the YAML itself is broken; fix it in the file. A successful write into such a file returns the warning `<ID> was not in the compiled KB; this write updated its authored file <file>...`; run `kibi sync` to compile it.

## Duplicate entity declaration (`source-relationship-parity`, `duplicate_entity`)

`<ID> is declared N times ('<title>' in <file>; ...), so the KB keeps only one of the declarations and the staged gate refuses every commit until one remains` means authored `.kb/` sources declare one entity id more than once: two records in `.kb/symbols.yaml`, two entity files with the same `id`, or both. The compiled store keeps one entity per id, so `kb_check` reports it as a blocking `source-relationship-parity` violation (evidence `direction: duplicate_entity` lists every declaration), and `kibi check --staged` refuses every commit with `Duplicate snapshot entities` until one declaration remains. Copies like these usually come from a line-based Git merge of two branches that each added the record, in a clone without the Kibi merge driver (`kibi doctor` reports how to set it up). When the copies in `.kb/symbols.yaml` differ only in their links, a `kb_upsert` of the id with its title and status merges them into one record. Otherwise keep one declaration with the fields and links of every copy by hand, then run `kibi sync` and `kb_check` again.

## Semantic advisor clauses must be verbatim fragments of the requirement prose

`kb_compile_intent` and `kb_model` (`mode: "analyze"`) refuse a `clauses` entry that does not occur in the intent or `text`, naming each such clause. Clauses split the prose; they do not restate it. Copy each clause from the prose unchanged (whitespace layout, a leading list marker and closing punctuation may differ), or omit `clauses` to let Kibi split the prose. To change what the requirement says, change the intent itself.

## `semantic_inventory[i] has no span, and its claim_text occurs N times in <field>`

Kibi derives a missing `span` only when the prose states the entry's `claim_text` exactly once. Send `span: {start, end}` as UTF-8 byte offsets of the place the claim means (the message names the places when there are two to four); where you choose the `claim_text` yourself, quoting text the prose states once also works.

## `semantic_source_field must be '<field>' for the current requirement prose`

The payload declared no `semantic_source_field`, or one that is not `semantic_text`, `text_ref` or `title`. Kibi then derives the prose field by a fixed rule, `semantic_text` when it is set, else `text_ref`, else `title`, and the message says which field it derived and why (for example "no semantic_source_field was sent; the prose comes from text_ref because semantic_text is unset"). Set `semantic_source_field` to that field and make `semantic_source_hash` the SHA-256 of that field's text, or declare one of the three fields explicitly; a declared field among those three is honored as given, so the expected field never flips between calls that send the same properties.

## Semantic inventory no longer matches the advisor

If `kibi sync` reports `N requirement(s) failed proposition-complete ingestion` after an upgrade, the stored `semantic_inventory` of each listed requirement was written by an older semantic advisor. Run `kibi migrate`: its `semantic_inventory_rederive` actions rewrite the inventories that can be re-derived without losing grounding, and its `semantic_inventory_review` actions carry the re-derived contract for the rest. Fix those in the requirement file itself (sync rejects them, so `kb_upsert` and `kb_delete` cannot reach them), then run `kibi sync`. When a review exists only because some grounding links point at claims that are no longer modeled, the plan also lists a `semantic-inventory-rederive-drop-grounding-<REQ>` action; approve it by id (`kibi migrate --apply-safe --approved-plan-hash <hash> --approved-action <id>`) to write the re-derived contract and remove exactly those links, then run `kibi sync`.

## Apply plan failed: only ready plans may be applied

`kb_apply_plan` applies only a plan whose `status` is `ready`; the message names the plan's actual status and the remedy. A compile plan in `needs_resolution` still has `ontology_gap` or `missing` propositions, or a step its diagnostics name: model each proposition with `kb_model` (`mode: "requirement"` or `"predicates"`), call `kb_compile_intent` again and apply the ready plan it returns, or write the requirement with `kb_upsert` carrying the plan's inventory contract with the unmodeled propositions kept as `ontology_gap` entries. A `blocked` compile plan conflicts with a current requirement: resolve the contradiction (supersede or change the conflicting requirement, or change the intent), then compile again. A bootstrap plan in `needs_context` needs the context it asks for before planning again.

## Unsafe or unverifiable rule fact

`fact_kind: rule` requires a `kibi.logic.v1` `rule_ir`, a deterministic full `rule_hash`, a `semantic_key`, a `rule_schema_id`, and `rule_name`. Submit the typed object through `kb_model` with `mode: "requirement"`; do not provide Prolog source. `rule-safety` rejects function symbols, raw goals, cuts, meta-calls, dynamic predicates, I/O, unsafe/unbound variables, existential rule heads, unstratified negation, incompatible units, and unbounded aggregation. `rule-verifiability` requires `requires_rule` to target a real `rule_schema` and a safe rule fact. Analysis that is timed out or resource-limited is `unresolved`, not proof of consistency.

If validation reports `Logical Claim Provenance Mismatch`, the fact's `claim_key` was copied, invented, or derived from different text. Re-run `kb_model` with `mode: "analyze"` for the exact atomic clause and preserve its returned `claim_key` and canonicalized `claim_text` together.

## Relationship source mismatch

Same-call relationship rows must start from the entity being upserted. To link `REQ-mcp-search-discovery -> TEST-mcp-search-discovery`, create `TEST-mcp-search-discovery` first, then upsert `REQ-mcp-search-discovery` with `verified_by`.

## Relationship endpoint does not exist (`RELATIONSHIP_ENDPOINT_MISSING`)

`Failed to upsert entity <id>: Target entity does not exist: <other>` (or `Source entity does not exist`) means a relationship names an entity the KB does not hold yet, often because the earlier write that would have created it was refused. Nothing is written, and resending the same payload fails the same way. Create `<other>` first, then resend, or write both entities as steps of one `kb_apply_plan`. `kb_validate_upsert` reports the same refusal without writing.

## Invalid relationship tuple

`kb_upsert` (dry run or real) rejects relationship source/target type pairs that are not part of the relationship schema. For example, facts are not directly verified by tests: do not write `verified_by fact -> test` or `validates test -> fact`. Create or update a requirement, link the requirement to the fact with `constrains`, `requires_property`, or `requires_predicate`, and link the requirement or its scenario to the test with `verified_by` / `validates`.

## Strict-lane mismatch

- `constrains` targets `fact_kind: subject`.
- `requires_property` targets `fact_kind: property_value`.
- `requires_predicate` targets `fact_kind: predicate`.
- `requires_rule` targets `fact_kind: rule` whose `rule_schema_id` points to `fact_kind: rule_schema`.

Legacy prose facts may remain readable during migration, but they do not provide the same strict contradiction semantics.

## Contradiction detected

Create an append-only replacement requirement and add `supersedes`, or deprecate the conflicting requirement before writing the new one. Then set the replaced requirement to `status: closed`.

The check runs at commit time (`stage=contradiction_check`), after every validation passed, and `kb_upsert` with `dryRun: true` previews the same check for a `req` against a staged, rolled-back copy of the store, so a dry run refuses what the commit would refuse. A refused commit rolls back the authored file, the relationship shards and, for an untracked file written by an earlier `kb_upsert`, its pending-source receipt, so `kb_check` and `kb_status` stay clean afterwards; verify with both before retrying with the supersession in place.

## Pending source hash drift (`source-quarantined`, `PENDING_SOURCE_HASH_DRIFT`)

`Pending source hash drift for .kb/<lane>/<id>.md: ... (expected <hash>, found <hash>)` means the pending-source receipt that binds an untracked file written by `kb_upsert` no longer matches the file's bytes (for example after an edit outside Kibi). There is no separate repair tool: rewrite the entity with `kb_upsert` (its current `title` and `status` are enough for an existing entity) and the receipt is republished against the current bytes, or `git add` the file: the next sync retires the receipt of a tracked file without comparing its hash. A `kibi migrate` rewrite (re-derived inventory, source path repair, lifecycle repair) republishes the receipt itself. Before the first compile the entity is not stored yet, so `kb_upsert` judges the payload against the entity's file as it reads now; `git add` the file is the simpler repair there. `Pending source is missing` means the untracked file was deleted: run `kibi branch recover --apply` if that was intended. Each receipt records the branch it was written on, and sync skips a receipt from another branch whose file is absent here, so checking out a branch that lacks a file committed on another branch does not cause this finding. Receipts that name no branch, written by older Kibi versions, are still checked on every branch. A receipt whose file Git tracks on the current branch is retired whichever branch wrote it. So is a receipt whose file is absent here but committed on another local branch, for example a file written on `main` and committed on a feature branch made afterwards with no sync there; once no local branch holds the file, the finding comes back. With no resolvable branch (a detached HEAD during a rebase or bisect) every receipt is checked, so a file committed on another branch can still cause this finding there; check out a branch and sync again. A refused `kb_upsert` restores the receipt it found, so a commit-time refusal alone does not cause this finding.

## Branch store not compiled (`branch-store-not-compiled`, `branch_store_not_compiled`)

`The KB store for branch <branch> does not exist yet` (or `is empty (generation-1:0: nothing compiled)`) `, while .kb/ holds <n> authored source file(s)` means this branch was never compiled. Kibi keeps one store per branch and never copies another branch's; the `post-checkout` hook `kibi init` installs compiles a new branch, so this appears on a branch created without the hooks. Every other rule would read an empty KB, so `kb_check` reports only this violation and `kb_status` reports it as one blocking stale reason. Run `kibi sync`, or apply the `branch-store-compile` action of the returned `migrationPlan` with `kb_apply_plan`. `kibi branch ensure` alone does not fix it: it creates an empty store. Run `kibi init` once to install the hooks.

## Superseded requirement still open (`superseded-requirement-open`)

`kibi check` blocks a requirement that another requirement `supersedes` while its status is not `closed`. Upsert it with `status: closed`, or run `kibi migrate` (action `close_superseded_requirements`), which edits only the status line. If the requirement still states current intent, delete the `supersedes` link instead. A finding that starts with `Supersession cycle:` names requirements that supersede each other; nothing closes them automatically. Decide which one is current, delete the `supersedes` link that points at it, then close the others.

## Retired requirement without a reason (`retired-reason-missing`)

`status retired requires retired_reason` (from `kb_upsert`) and the blocking `retired-reason-missing` finding (from `kibi check`) mean a requirement says it is retired but not why. Add `retired_reason`: why the behavior no longer exists, with the date or change that retired it. If the requirement still states current intent, set its status back to `closed` or `open` instead.

## Current entity owned only by retired requirements (`retired-owner-only`)

A current fact, scenario or test is owned only by retired requirements, so it describes behavior that no longer exists while search and coverage still read it as current. Link it to the current requirement that took over the behavior (for a fact, a grounding link such as `constrains`; for a scenario, `specified_by`; for a test, `verified_by` or `validates`), archive a fact or scenario with `status: deprecated`, or delete a test whose behavior is gone with `kb_delete`. The finding's `evidence.owners` lists the retired requirements.

## Entity has no body context (`entity-context-missing`)

`kibi check` blocks a current `req`, `scenario`, `test`, `adr` or observation/meta `fact` whose body has fewer than 12 words of context, or whose context only restates the title (for a requirement, also `semantic_text`). For a requirement only text under a `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` or `Evidence` heading counts. Add a `## Context` section (requirement) or prose body stating why, who asked, the source and anything that does not fit front matter, and pass it as `document.body` to `kb_upsert`; the upsert result and dryRun warn about the same finding. Never invent a reason the requester did not give: write "Reason not stated". Entities the schema 8 `kibi migrate` acknowledged (tagged `review:context-missing` and listed in `.kb/manifest.json` under `contextAcknowledged`) do not block and are counted by the advisory `entity-context-acknowledged` diagnostic. The tag is reserved for them: on any other entity `kibi check` still blocks with "review:context-missing is reserved for entities acknowledged by the schema 8 migration; add context instead". Do not tag an entity to clear the finding; write who asked, the source and "Reason not stated" in the Context section. Remove the tag once real context is added. The pre-commit `kibi check --staged` blocks the same finding on an entity document the commit adds or edits, unless the entity already had it at the last commit or is acknowledged.

## Component without a design requirement (`policy-ownership`)

Only reported when a package is activated for `kibi.check-policy.v1`, such as `@getkibi/plugin-ui`. A production symbol in the policy's file set (for `@getkibi/plugin-ui`, components in `*.tsx`, `*.jsx` and `*.component.ts`, tests and stories excluded) implements no current requirement linked `requires_predicate` to one of the policy's predicates. The finding names the policy rule and the requirements the symbol does implement. Fix it by linking the symbol `implements` to the design requirement it renders, or by modeling one: a requirement grounded in `ui_pattern`, `same_pattern`, `ui_container` or `visual_layout_rule` (see `docs/ui-requirements.md`). A superseded design requirement no longer counts, so a component that only implements one needs the successor. When the component genuinely has no design constraint, tag the symbol `review:ui-unconstrained`. A finding whose entity is the policy package means the policy could not be read (not installed, `kibi.checkPolicy` missing, a path outside the package, or an invalid document); fix the install or the activation rather than removing the rule.

## Pattern marker missing (`policy-markers`)

Only reported under an activated check policy with marker rules. A file implementing a requirement that names a pattern (for `@getkibi/plugin-ui`, `ui_pattern(subject, pattern)`) no longer contains a marker the KB declares for that pattern (`pattern_marker(pattern, marker)`); the files searched are the symbol's source file plus siblings with the same stem and the policy's extensions (`.html` for `@getkibi/plugin-ui`). This usually means the component was rewritten to a different pattern. Restore the agreed pattern, or, if the human decided the design changes, supersede the requirement with one naming the new pattern and its markers. If only the marker's spelling changed, update the `pattern_marker` fact; `timeline_dot` and `timeline-dot` already match each other.

## Dangling source (`source-path-dangling`)

An authored `source` frontmatter field must name an existing workspace path (a `#anchor` suffix is fine), an existing entity id, or an http(s) URL. The field is dead data: the compiled `source` is always the entity's own file, and Kibi never writes the field, so `kb_upsert` cannot fix it and an agent must not hand-edit `.kb/`. Run `kibi migrate` instead; its automatic `source_path_rewrite` action repairs the finding. When the value names another knowledge file by its pre-canonical path (`documentation/<lane>/...`, or `<lane>/...` relative to the knowledge root) and that file exists under `.kb/<lane>/`, the finding carries `evidence.rewrite` and the action points the field there. Otherwise the finding carries `evidence.remove` and the action removes the line: `self` when the value names the entity's own file (in any spelling, compared case-insensitively), `dangling` when it names nothing Kibi can map. Only when the edit is not safe, for example a value spanning several lines, does the finding carry `evidence.refused`; `kibi migrate` then plans a `review_source_path_dangling` action, and a person edits the field by hand.

The rule also covers a `text_ref` whose value is one workspace file path (a directory, a file name with an extension, no spaces) that does not exist, typically a path under a retired knowledge folder. Those findings carry `evidence.field: text_ref`. `text_ref` is evidence, so it is never removed: when the file moved under `.kb/`, `source_path_rewrite` points the field there; otherwise (or when the `text_ref` is a requirement's semantic source) the finding carries `evidence.refused`, and a person points it at the evidence's current path or deletes it when the evidence is gone.

## Symbol lacks qualifying coverage (`symbol-coverage`)

A production symbol needs `covered_by` a test that covers one of the requirements it implements. When the requirement has a scenario (`specified_by`), the test must verify the scenario (`validates(Test, Scenario)` or `verified_by(Scenario, Test)`); a test that verifies the requirement directly counts only while the requirement has no scenario. `kibi check` reports every uncovered symbol; `kibi check --staged` reports the same rule for the symbols the commit changes (changed source symbols and symbols whose staged `.kb/symbols.yaml` entry changed), so a commit cannot pass the gate with coverage the full check rejects. Link the test to the scenario, or point `covered_by` at a test that already does.

When the symbol already has `covered_by`, the finding names the missing link instead of asking for `covered_by`: which test does not verify which implemented requirement, and the relationship that would connect them (`verified_by(SCEN-…, TEST-…)` through the requirement's scenario, or `verified_by(REQ-…, TEST-…)` when it has none). When the test is already linked that way, the finding says its `verification_scope` or `verification_perspective` does not match what the requirement requires.

## Coarse symbol link (`symbol-granularity`, `symbol_granularity_violation`)

A symbol with traceability links covers its source file more coarsely than the declarations available there, for example a class symbol `Greeter` while `Greeter.greet` exists. Move the `implements`/`covered_by`/`executable_for` links to the narrow behavioral symbol, or add an allowed `granularity_reason` when the coarse link is intentional. Full `kibi check` reports this for every symbol against its whole working-tree file; `kibi check --staged` reports it as `symbol_granularity_violation` when a staged hunk touches a narrower declaration. `kb_upsert` (dryRun included) refuses the same coarse link when it is written, also when the payload only adds links to a stored symbol, so the debt never reaches the commit; the refused write is a coded error (`SYMBOL_GRANULARITY_VIOLATION` on MCP and in the CLI JSON route). The message lists methods, functions and accessors first, then properties (behavioral in the schema, but usually plain fields), so the first names are the likely places to move the link. When the message says the extractor does not produce the symbol's title, the title names a private class member (`private` or `#private`) or a declaration that was removed, renamed or is not exported: coordinate refresh can never bind it, so re-point the symbol to the public declaration that owns the behavior by changing its `title` with `kb_upsert` (or move its links to an existing symbol for that owner), or delete it. Give it a coarse `granularity_reason` (`module-level-behavior`, `config-artifact`, `extractor-miss`, `test-suite`) only when it intentionally covers the whole file.

## Audit journal or snapshot lock

`Audit journal is locked by another Kibi runtime; restart the stale MCP/CLI session before retrying` means an older engine still owns the branch's journal lock. Kibi does not terminate unrelated sessions; use `kibi engine status`/`kibi engine stop` for the current workspace, or restart the stale MCP/CLI process, then retry the validated upsert.

A `rdf/lock` file present after an MCP session ended is usually not stale. Calls such as `kb_apply_plan` run in the workspace's detached engine daemon, which keeps the lock while it serves later MCP and CLI sessions and exits after 10 idle minutes (`KIBI_ENGINE_IDLE_TIMEOUT_MS`). `kibi engine status` shows the live daemon; a lock whose process no longer exists is reclaimed when the next engine starts, and `kb_status` then lists a `store_lock_taken_over` notice for 24 hours. Only stop the daemon (`kibi engine stop`) when you need the lock released now.

`KB snapshot is stale; reattach or refresh the runtime before retrying` means another current runtime published the branch after this process attached. Reattach the branch (or restart the runtime) and rerun the read/preflight/mutation sequence.

Timeout diagnostics include `stage=<name>` and the child PID. The stage is one of the bounded commit markers (`runtime`, `lock`, `rdf_mutation`, `contradiction_check`, `entity_audit`, `relationship_audit`, `snapshot_save`, or `audit_sync`); use it to distinguish a stale lock from a filesystem or Prolog failure without relying on entity payload logging.

## `Pending source hash drift` (`PENDING_SOURCE_HASH_DRIFT`)

**Cause:** `kb_upsert` wrote a `.kb/` file that Git does not track yet, and the file was then edited outside Kibi. Sync never guesses which bytes are meant, so it quarantines that file (exit 0, every other source compiles) and `kibi branch recover --apply` refuses for the same reason.

**Fix:** to keep the edit, stage the file (`git add <path>`) and run `kibi sync` again: Git-tracked bytes are the authored input. Or write the change through `kb_upsert` (CLI: `kibi upsert`), which records the new bytes. A pending source deleted on purpose (`PENDING_SOURCE_MISSING`) is the case `kibi branch recover --apply` handles.

## Coded tool errors on MCP (`VALIDATION_FAILED` and others)

A tool that rejects its input with a Kibi error code, such as `kb_compile_intent` or `kb_model` mode `analyze` with a `clauses` entry that is not a verbatim fragment of the prose (`VALIDATION_FAILED`), returns `isError: true` with an error envelope in `structuredContent`: `status: "error"` and `error.code`, `error.message`, `error.retryable`. The CLI JSON route prints the same `error` for the same input (exit code 2 for input errors, 1 for operation errors). A plain CLI command that fails with a Kibi error code writes one line to stderr, `Error [<CODE>]: <message>`, and exits 1. Branch on `error.code`, fix the input the message names, and call again; `retryable: false` means the same input fails again. The text content repeats the code: `Tool <name> failed: [<code>] <message>`.

## Retrying a failed CLI JSON call (`retryable`)

`error.retryable` says whether the same call, sent again unchanged, may succeed. A refusal is never retryable: a KB rejection (a validation failure, a contradiction, a firm-decision lock, a missing relationship endpoint), which the CLI JSON route reports as `OPERATION_FAILED` (except a refused entity shape or planned fact, such as an `id` with a space in it or a fact without its `subject_key`, which is `VALIDATION_FAILED` on the CLI JSON route with exit code 2 and on MCP; and `IMPACT_POLICY_MISSING`, which keeps its code on both: an impact review whose base tree has no `.kibi/impact-policy.json`), and a refusal with its own code such as `SOURCE_PATH_INVALID`, `SOURCE_FORMAT_UNSUPPORTED`, `PROTOCOL_VALIDATION_FAILED` or `PROLOG_UNAVAILABLE`. Fix what the message names before calling again. `retryable: true` is kept for failures the same call may get past, such as `SOURCE_MUTATION_LOCK_TIMEOUT` while another writer holds the lock, or an `OPERATION_FAILED` that is not a rejection.

A rejection of `kb_record`, `kb_upsert` or `kb_review_firm_edit` input lists every failing field at once and carries a retry in `nextActions`: one entry with `operation`, `input`, `reason` and `required: true`, where `input` is the caller's input with every fix Kibi can make itself already applied (the `statementVersion` for `kb_review_firm_edit`, the dropped fields) and a placeholder such as `"<the person's words>"` for each value only the caller can supply, a `symbol` among them (the placeholder lists the file's declarations; Kibi never picks one). Replace the placeholders and send it again. A retry over 2000 characters is left out. A retry never drops a value without saying so: the message names each value the caller sent that the retry leaves out or replaces, and where it belongs when Kibi knows. A value counts as kept only where it was sent (or as the reason an earlier one is carried after, or as the `to` or `from` a `{type, target}` row's target becomes) and as named only when the message gives it as `<field> = <value>`, so the message may repeat a value it already mentions. `kb_delete` and `kb_apply_plan` refusals explain what to pass and offer no retry, and a `kb_supersede` refusal offers none either. A field given in several forms with different values is refused with the rule `input_given_twice`, naming each form and its value; copies of one value are read once and listed in `aliasesApplied`. Each placeholder in a retry stands for a value of the field's own type. An unknown field that is a declared one in the other case (`dry_run` for `dryRun`) is carried under the declared name, and a near miss (`relationship`) is answered with the declared field. A retry that leaves out or replaces a value you sent says in its `reason` that it is not ready to send, and so does every retry for `input_given_twice`, since only you can say which value you mean. A secret value replaced by `<redacted>` is the exception: that is the fix its refusal asks for, and where a refusal, its retry or its usage record would show a value Kibi reads as a secret, it shows `<redacted>`, also when only the name of its field marks it as secret. A copy of it that another field of the same call holds shows `<redacted>` too, also inside a longer word, unless it is one ordinary word or shorter than six characters. The answers of reads and of accepted writes are not altered. The refusal's text stands by itself: a host that shows only the text still reads which values Kibi did not take.

## Secret value in a write (`CREDENTIAL_VALUE_IN_KNOWLEDGE`)

A knowledge write (`kb_upsert`, `kb_record`, `kb_supersede`, `kb_apply_plan`, review and approval records) or a file staged under `.kb/` holds a recognizable secret value. `kb_compile_intent`, `kb_plan_bootstrap` and predicate suggestion refuse such input too. The message names the record and the field, never the value. Nothing was written, and the same call fails again (not retryable): write `<redacted>` in place of the value alone, keep the rest of the field, keep the value outside the knowledge base, and send the write or stage the file again. The retry a refusal offers replaces each word that holds a value, keeping a name in front of it such as `password=`, the user of an address and its host, the quotes around a quoted value, and a `;` or `,` that ends the word or a `)` that closes a bracket opened before it. It also replaces each copy of a value of six characters or more, other than one ordinary word such as `postgres`, also inside a longer word, and also when the value had `…`, a full-width mark or another query parameter glued to it. Where the end of a value cannot be told, it replaces the whole field. Look over the other fields for shorter copies. An error or a report that quotes a value, in a field name say, replaces the whole word around it, up to the end of the line where the value's end cannot be told. If the value was ever committed, rotate it.

Recognized in prose:

- an issued key or token format, among them Stripe, AWS, GitHub, GitLab, Slack, Google, npm, Hugging Face, Shopify, DigitalOcean, Mailgun, Discord, SendGrid, PyPI, Grafana, Linear and age identities;
- a private key block, a password in a URL, and a secret query parameter such as `?access_token=`, `?api_key=`, `?password=` or `&sig=`;
- a strong value given to a name such as `password`, `token`, `api_key`, `DB_PASS` or `--db-password=`, also an all-hex one and a quoted phrase with spaces;
- the same in an XML setting or element (`<password>…</password>`), a Markdown table row (`| password | … |`), a `.netrc` entry, `curl -u`, `--password …`, `docker login -p …` and `mysql -p…`;
- a long random token.

Issued keys, private keys, URL passwords and secret query parameters are also read in ids, sources, links, relationship ends and staged file paths, so a `source:` line edited by hand is checked too.

Accepted: words about secrets, digests, ids and placeholders (also keys made of `X`, `0` or `*`), public keys and certificates, SSH and minisign and age public keys, `SHA256:` key fingerprints, secret-manager references (Google Cloud `projects/…/secrets/…`, AWS ARNs, Vault paths) none of whose segments is itself a secret value, inline `data:…;base64,` files that are an image, a font or a PDF or that spell plain text with no secret, long identifiers made of words marked by case or a separator, base64 of ordinary text, the hash in an asset's file name, AWS's documented example keys and a value marked `(example)`. A quoted phrase after `=` that reads as a sentence, such as "to be provided", or that names a secret, such as "Personal Access Token", is accepted too, as is a password placeholder in an address, in any case, also when a named parameter of its query or fragment holds a second `@`. Behind any other password, everything up to the last `@` before the first `/` is read as the password, a host and query in front of that `@` with it. A secret written in ordinary words, or with a shape Kibi does not know, is not detected.

## Read stopped at its engine limit (`QUERY_LIMIT_EXCEEDED`)

The read ran under `KIBI_ENGINE_READ_TIME_LIMIT_MS` or `KIBI_ENGINE_READ_INFERENCE_LIMIT` and was stopped before it computed an answer; `error.details.limitExceeded` names the `kind` (`time` or `inferences`) and the `limit`. Nothing was read partially and nothing was written. Narrow the request (a type, id, tag, or smaller page), or raise or unset the limit in the CLI or MCP server environment, then retry.

## Result over its size ceiling (`RESULT_TOO_LARGE`)

A list or report read's data was still larger than 64,000 characters after it was cut to its 24,000-character [result size budget](mcp-reference.md#result-size-budget). Nothing was written. Narrow the call (filters, a smaller `limit`, or `fields: "summary"`) and try again; the same call repeated unchanged fails the same way, so it is not retryable.

A result cut to the budget is not an error: it carries `truncated: true`, `truncation` and a `RESULT_TRUNCATED` info diagnostic, and its `nextActions` name the call with the next `offset`.

## KB dependency errors (`DEPENDENCY_*`)

A read with `kb` (MCP) or `--kb` (CLI), and `kibi deps lock|fetch|status`, fail with one of these codes instead of answering from the project's own KB:

- `DEPENDENCY_UNKNOWN`: `.kb/dependencies.json` declares no dependency with that name. The message lists the declared names; fix the name or add the dependency.
- `DEPENDENCY_NOT_LOCKED`: the dependency is declared but has no pin in `.kb/dependencies.lock.json`. Run `kibi deps lock <name>` and commit the lock file.
- `DEPENDENCY_LOCK_STALE`: the lock pins the dependency for a different `git` URL, `ref` or `directory` than `.kb/dependencies.json` now declares. Run `kibi deps lock <name>`.
- `DEPENDENCY_REF_NOT_FOUND`: the repository has no tag, branch or ref with the declared name. Fix `ref` (or remove it to follow the remote `HEAD`).
- `DEPENDENCY_FETCH_FAILED`: `git` could not list or fetch the repository. Check the URL, the network, and that git already has credentials for a private repository (it runs without a terminal prompt).
- `DEPENDENCY_NOT_A_KB`: the pinned commit has no `.kb/manifest.json`. Pin a commit that has a Kibi KB, or set `directory` when the workspace is in a subdirectory.
- `DEPENDENCY_SCHEMA_UNSUPPORTED`: the dependency's KB schema is older than 6 or newer than this Kibi reads. Pin another commit, upgrade Kibi, or run `kibi migrate` in that repository.

A write that names a dependency is refused: MCP tools without a `kb` input fail with "`<tool>` does not take a kb scope: KB dependency '`<name>`' is read-only", and the CLI JSON routes report `VALIDATION_FAILED` for the extra `kb` property. Drop `kb` to write this project's KB.

## Write refused on a detached HEAD

`<operation> writes the branch KB, but HEAD is detached at <sha> ...` (code `DETACHED_HEAD`, not retryable) means the checkout has no single branch identity (zero or several local branches point at HEAD). Reads still work from the read-only snapshot and carry a `detached_head_read_only` diagnostic. To write, check out a branch (`git switch <branch>` or `git switch -c <branch>`) or set `KIBI_BRANCH` to name the branch explicitly, then retry.

## Working without Git (`no_git_repository`, `GIT_REQUIRED`)

Kibi works in a directory that is not inside any Git repository. It keeps one knowledge store for the directory (the reserved store `kibi-internal/no-git`, which `KIBI_BRANCH` cannot name), treats every file under `.kb/` on disk as authored input, and search, query, record, upsert, check and sync work as usual. `kibi init`, `kibi doctor`, the host session-start notes, `kibi status`, `kibi check` and the first MCP result of a session carry the advisory `no_git_repository` (a warning, not a failure): it names what is off until there is a repository and recommends `git init`, then `kibi init`. Until then, finish a change with `kibi check`. When Git itself is not installed, the advisory says to install it first.

The features that read Git refuse with `GIT_REQUIRED` (`retryable: false`), naming the Git-free alternative: the commit gate (`kibi check --staged`, `kibi check-generated --staged`), `kibi check-diff`, `kibi hooks install`, `kibi branch ensure` and `kibi branch migrate`, `kibi gc`, impact review and `kibi signoff`.

After `git init`, the first Kibi call carries the knowledge over: every `.kb` source Git does not track yet gets a pending-source receipt for the new branch, so the branch store compiles the same bytes, and the old store is kept under `.kb/recovery/no-git-adoption/` (nothing is deleted). Kibi prints one notice; run `kibi init` to install the hooks and refresh the agent instructions, then commit `.kb/`.

## Git cannot read the repository (`GIT_REPOSITORY_UNREADABLE`, `GIT_NOT_AVAILABLE`, `BRANCH_UNRESOLVED`)

A `.git` entry that Git refuses (for example `safe.directory` ownership, or a broken `.git` file) is not treated as "no repository": Kibi fails with `GIT_REPOSITORY_UNREADABLE`, because working without Git there would split the knowledge from the branch it belongs to. Run `git status` to see why Git refuses it and fix that. Before Kibi treats Git as missing, it looks for it in the usual install folders outside `PATH` (on Windows also in the Git for Windows registry entry; never in the current directory or the workspace) and uses the one that answers `git --version`, so a Git installed after the terminal or app started needs nothing from you. `GIT_NOT_AVAILABLE` means Git could not be run and Kibi cannot work without it here: either a `git` was found but does not answer `git --version`, or none was found and [the repository's own files do not settle the branch](#a-repository-without-git-git_not_found), or the feature itself reads Git. `DETACHED_HEAD` is the [detached HEAD refusal](#write-refused-on-a-detached-head), and `BRANCH_UNRESOLVED` covers every other case (an unborn or ambiguous branch) and carries the resolver's own diagnostic. All of these are `retryable: false`.

## A repository without Git (`git_not_found`)

In a Git repository on a machine where no Git executable can be found, Kibi carries on. It reads the branch name from `.git` (a directory, or the `gitdir:` file of a worktree or submodule) and the tracked files from the Git index, and keeps recording to that branch's store. It never creates a second store for the repository.

It warns with `git_not_found`: on `kibi sync`, `kibi status`, `kibi check`, `kibi init` and `kibi doctor`, at host session start, on every CLI JSON result, and on the first MCP result of a session (and every `kb_status` and `kb_check`). The warning is written for the agent: put Git's folder on `PATH`, or ask the person once whether to install Git and then install it.

Nothing that needs Git's history or objects runs. `kb_status` and `kb_check` list each of these under `notChecked`, and none of them has passed:

| `notChecked` | What was not checked |
|---|---|
| `commit_gate` | `kibi check --staged`, firm-requirement edit receipts, the changed-files check |
| `impact_review` | impact of staged or working-tree changes, sign-off |
| `code_drift` | requirements whose linked code changed after they were recorded |
| `unapproved_requirements` | requirements added or weakened on the branch without a person's approval |
| `level_guard` | a lowered Kibi level or evidence floor since the last commit |
| `proof_freshness` | whether proof receipts still match the code |
| `receipt_history` | committed proof receipts that were since rewritten |
| `new_requirement_inventory` | the proposition inventory demanded of new requirements |
| `renames_and_history` | symbol links of renamed files, commit order of superseded records |
| `git_hooks` | whether Kibi's hooks are installed |

Features that read Git refuse with `GIT_NOT_AVAILABLE` (`retryable: false`): `kibi check --staged` and `--changed`, `kibi check-generated --staged`, `kibi check-diff`, `kibi hooks install`, `kibi branch ensure` and `migrate`, `kibi gc`, `kibi signoff`, impact review and `kb_review_firm_edit`.

Kibi refuses everything with `GIT_NOT_AVAILABLE`, naming the reason, when the repository's files do not settle the branch or the tracked files for certain:

- a detached HEAD, or a rebase in progress;
- a bare repository;
- the reftable ref format (`extensions.refStorage`);
- `GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR` or `GIT_INDEX_FILE` set;
- an unreadable or malformed `.git`, `HEAD` or `gitdir` file, or a `core.worktree` that points elsewhere;
- an index Kibi cannot read: an unknown version, a split or sparse index, or a damaged file.

## Plan application journal (`kb_apply_plan`)

`Apply plan failed ...; no change was applied` means the compile plan failed before its single store commit. Its source writes were restored from the journal and the store is unchanged. Fix the cause and apply the same plan again.

`PLAN_APPLY_RECOVERY_REQUIRED` (non-retryable) means a plan application was interrupted and could not be settled yet: the store could not be inspected, or a committed plan's pending-source receipts failed. Run `kb_apply_plan` with the named `recoveryJournalId` once the engine or filesystem is available. Do not re-apply the original plan.

`PARTIAL_COMMIT_REPAIR_REQUIRED` from a plan journal means a journaled file holds neither its journaled before nor after bytes, or the journal is unreadable. Recovery changed nothing. Restore each listed file to its before or after bytes and retry, or reconcile the workspace and store by hand (`kibi sync`) and remove the named journal file.

`MUTATION_ALREADY_COMMITTED` means the plan was already applied. Compile a fresh plan instead.

An error ending in `[settled before this failure: ...]` comes from a mutating call that first completed or rolled back an interrupted plan from its journal, then failed on its own work. The settlement stands; read it to learn which plan was completed or rolled back. A plan compiled before that settlement usually fails its snapshot check and must be compiled again.

## Deletion plan approval (`kb_delete` with `approvedPlanHash`)

`DELETE_PLAN_HASH_MISMATCH` means the `approvedPlanHash` passed to `kb_delete` is not the hash of the deletion plan computed from the current sources: the `ids` differ from the call that returned the plan, or an authored source or relationship shard changed since. Nothing was written. Call `kb_delete` again without `approvedPlanHash`, review the new `deletionPlan`, and approve its `planHash`.

`REQUIREMENT_SUPERSESSION_REQUIRED` from `kb_delete` or `kb_apply_plan` means the plan covers an authored requirement. Requirements are not deleted: upsert a replacement requirement with a `supersedes` relationship and close the old one, as the `supersession_required` result's `nextActions` entry shows.

`VALIDATION_FAILED` from `kb_delete` with `approvedPlanHash` means the approval cannot apply: it was combined with `relationships` or `dryRun: true`, an id was not resolved into the plan (missing, or has dependents), or no id produced an authored-entity plan. Nothing was written.

## Low-confidence requirement modeling downgrade (`kb_model` mode `requirement`)

When confidence is below `0.70`, Kibi emits a non-blocking `fact_kind: observation`. If the prose is normative, retry with explicit `subjectKey`, `propertyKey`, `operator`, and `value` so the tool can produce strict facts.

## Predicate suggestion ontology gap (`kb_model` mode `predicates`)

If no candidate meets `minScore`, Kibi emits a `review:ontology-gap` observation. Keep it as review evidence, or add a project-local `fact_kind: predicate_schema` when the language is recurring domain ontology.

If a candidate exists but returns `binding_status: incomplete`, this is not an ontology gap and its `applyPlan` is intentionally empty. Review the declared argument roles and call the tool again with exact `argumentBindings` for every name in `unbound_arguments`; do not persist the literal marker `unknown`.

If lexical ranking prefers a reviewed false positive, retry with the exact candidate `schema.id` as `schemaId`. Use `polarityHint` only when the prose's surface negation is not denial of the selected predicate. An unavailable `schemaId` returns `resolve_schema_reference` and no write plan; refresh or correct the schema reference rather than recording a false ontology gap.

## Inspecting domain contradiction evidence

`domain-contradictions` violations may include `evidence.witnesses`. Strict-property and ground-predicate witnesses identify both requirements, both source-bound fact claims, and the exact normalized terms. Rule witnesses also include source spans, rule hashes/IR, and a symbolic comparison. A rule witness with `status: unresolved` means overlap could not be proven or excluded; it keeps requirement proof at `analysis_incomplete` and must not be reported as consistency.

## Joint contradiction (`kb-consistency`)

The facts in the violation's core cannot all hold at once, even when every pair of them is compatible, so `domain-contradictions` does not report it. The violation names the core facts, the requirements behind them, and for each fact a model showing the others hold once it is dropped; the certificate is under `evidence.certificate`. Resolve it by changing one of the values or by superseding one of the requirements (a new requirement that `supersedes` it, with the old one set to `status: closed`). Do not edit a firm requirement's value in place.

A certificate the independent checker rejects also blocks: rerun `kibi check`, which regenerates the bundle from the current KB. `kibi check --certificates <file>` rejects a saved bundle once the KB has changed (for example "core names a fact outside its context or repeats one" when a core fact is no longer current); write a fresh one with `--write-certificates`.

`kb-consistency-unresolved` is advisory: the checker could not compare a context (mixed value types or units, an unsupported operator or polarity, validity windows that never overlap). Model the values in one unit and type if they should be comparable; until then the context is unresolved, not consistent.

## Advisory quality diagnostics are present but checks pass

Kibi has a two-lane check contract. Hard correctness failures appear in `violations[]` and fail checks. Auditability findings appear in `qualityDiagnostics[]`; `review`, `info`, and non-blocking `warning` diagnostics are intentionally advisory so they can guide agents without breaking otherwise valid KB operations.

Fix the underlying modeling issue when the diagnostic points to real drift, but do not move advisory findings into `links` or prose-only workarounds to silence them. Use the suggested MCP workflow instead: `kb_search` → `kb_query`, update narrower requirements/scenarios/tests/symbols/facts through `kb_upsert`, and rerun `kb_check`.

Telemetry diagnostics are also advisory in `kb_check`, but `kibi usage-metrics --require-acceptance` converts their versioned report into an explicit process gate. Common IDs and repairs are:

- `repeated_mutation_failures`: stop retrying, query endpoints, validate a reduced exact payload, repair runtime health, and retry once.
- `mutation_validation_bypassed`: run `kb_upsert` with `dryRun: true` (catalog operation `kb_validate_upsert`) for the exact payload within one hour before sequential `kb_upsert`.
- `semantic_advisor_bypassed`: rerun `kb_model` with `mode: "analyze"` (catalog operation `kb_semantic_advisor`) for the same requirement and current source hash before writing it.
- `lookup_before_first_edit_bypassed`: a host session edited a requirement-linked file before any `kb_search` or `kb_query`. Before the first edit of such a file, ask `kb_search` about the change (or `kb_query` with `sourceFile`) and read the requirements it names. The evidence comes from host plugin hook rows, which are written only in diagnostic mode.
- `e2e_receipt_freshness_low`: query the affected requirements/tests, run `kibi prove` for the covering integrations, let receipts append idempotently with preserved history, and rerun complete coverage.
- `proof_gap_recovery_stalled`: apply reviewed ready repair batches and demonstrate a lower complete-scope gap count.
- `source_lookup_zero_result_rate_high`: inspect and refresh the cited source links before repeating focused lookups.
- `telemetry_completeness_low`, `telemetry_evidence_stale`, or `telemetry_acceptance_incomplete`: capture current complete diagnostic events; do not waive missing evidence as success.

## Bootstrap write validation

`BOOTSTRAP_PLAN_INVALID` refuses an approved plan before any bootstrap write or journal is created. Re-plan; do not recover the invalid plan. Candidates suppressed as `invalid_write` include the validation message and become cited requirement-authoring follow-ups.

`BOOTSTRAP_PLAN_REJECTED` marks a deterministic failure after application began. Inspect `actionResults` for the actions that committed, then request a corrected plan from the current state. The terminal journal cannot be replayed; `kibi status` lists incomplete bootstrap applications. IO interruptions and derived-effect repairs continue to use `recoveryJournalId`.

## Legacy storage migration blocked

`kibi migrate` prints `Blocked: ...`, `kibi doctor` fails `Canonical storage`, and the plan's `schema-config-upgrade` action (`legacy_storage_migration`) is `blocked` for an `operator` when a legacy knowledge file outside `.kb/` cannot be moved. All three report the same resolution:

- `... is a stale subset of .kb/symbols.yaml`: every symbol of the legacy manifest is already in `.kb/symbols.yaml`. Remove the legacy copy with `git rm`.
- `... is a generated coordinates file`: remove the legacy copy (`git rm`); every `kibi sync` derives `.kb/symbol-coordinates.yaml`, which is never committed.
- `... names no symbols manifest`: the legacy config places its lanes under another folder and Kibi cannot tell which symbols manifest is current. Set `paths.symbols` in `.kb/config.json`, or remove the stale copy.
- `Destination ... already exists with different content`: compare both copies and keep the current one.

Then run `kibi migrate --yes`. A legacy copy identical to its `.kb/` file is not a blocker: `kibi migrate --yes` removes it.

## Untracked knowledge sources (`untracked_knowledge_sources`)

When `kibi check` reports `source-relationship-parity` violations whose evidence names `untrackedSources`, the migration plan collapses them into one `untracked-knowledge-sources` review action listing the files. The relationships are missing because Git does not track those files and they have no pending-source receipt. Stage them (`git add`), then run `kibi sync`. Files moved by `kibi migrate` get a receipt, so sync compiles them before they are staged.

## Invalid dry run (`UPSERT_DRY_RUN_INVALID`)

`kb_upsert` with `dryRun: true` (CLI `kibi upsert` with `"dryRun": true`) on a payload the write would refuse returns an error envelope with code `UPSERT_DRY_RUN_INVALID` (MCP `isError: true`, CLI exit code 1). Nothing was written. The message and `data.errors` carry the validation errors; fix them and run the dry run again before the write.

## Migration plan refusal

`MIGRATION_PLAN_REFUSED` (`kb_apply_plan` / `kibi apply-plan` with a `kibi.migration-plan.v2`, `data.outcome: refused`) means no action was applied and every failed action was refused before it changed anything: a proof-integration create plan whose `.kb/proof/integrations.json` already exists, a planned source or fact that changed since planning, or an action with no automatic executor. The message carries the refused action's `detail`. Nothing needs reconciling; request a new plan (for the proof-integration case, `kibi proof inspect --update <id> --json`). `data.outcome: reconciliation_required` is different: an action failed without being refused, so inspect its effect before retrying.

`over_limit` lists each discovered candidate excluded by `maxCandidates`, after deduplication and existing-entity suppression. Declared intent claims are never capped and do not use the `maxCandidates` budget; typed requirements are selected ahead of provider observations, and provider facts that state no claim (provenance stubs, `fact_kind: meta` tagged `bootstrap:provenance-stub`) are selected last. Each `over_limit` row says whether it is a stub (`provenanceStub`), and the diagnostic counts them ("N of them provenance stubs that state no claim"): raise the limit only when a candidate with a claim is over it, never for stubs. `duplicate_entity` marks a candidate that would rewrite an entity another planned candidate already writes with different content, and a candidate whose requirement grounds on planned facts with mismatched `claim_key`s is suppressed as `invalid_write` before apply. A `Knowledge source …` diagnostic reports each declared source's claims as planned, already in the KB, filtered out (`filtered_by_entity_type`, `below_min_confidence`), or not planned, and names why each not-planned claim was left out: `suppressed_by_activation` (the activation mode plans no declared claims; compile them with `kb_compile_intent`), another `suppressedCandidates` row, a `sourceOnlySignals` follow-up, or only a diagnostic; a plan whose authoritative source has none of its claims planned, existing or filtered stays `needs_context`. `extraction_failed` names a source the planner could not extract, and an existing-ID read failure blocks plan binding. An `entity_exists` row with `matchedBy: "restatement"` means the claim restates current requirement `matchedId` (its normalized statement or excerpt equals that requirement's title, semantic text or one of its sentences): it is counted as already in the KB and not planned. If the claim says something the requirement does not, reword the claim to state the difference, or change the requirement with `kb_compile_intent` (mode `update`). A diagnostic "Intent claim at … closely restates current requirement …" marks a planned claim that overlaps one by 0.8 or more without matching it; review it before approving the plan.
