# Entity Schema Documentation

This document describes the entity and relationship schema for the Kibi Knowledge Base. It covers all supported entity types, their properties, relationship types, and provides frontmatter examples for each entity and relationship.

---

## Entity Types

Kibi intentionally supports **eight core entity types**, organized into two logical groups:

### Common Authoring Entities (Standard Workflow)
| Type | Description |
|------|-------------|
| req | Software requirement specifying functionality or constraints |
| scenario | BDD scenario describing user behavior (Given/When/Then) |
| test | Unit, integration, or e2e test case |
| fact | Atomic domain fact; includes strict lanes and observation/meta notes |

### Supporting & System Entities (Context & Infrastructure)
| Type | Description |
|------|-------------|
| adr | Architecture Decision Record documenting technical choices |
| flag | Runtime or config gate (feature flag, kill-switch, deferred capability) |
| event | Domain or system event published/consumed by components |
| symbol | Abstract code symbol (function, class, module) - language-agnostic |


---

## Entity Choice: When to Use Each Type

This section provides guidance on selecting the appropriate entity type for your documentation needs.

### Decision Table

| What you are documenting | Entity Type | Notes |
|--------------------------|-------------|-------|
| Intended or corrected behavior | `req` | Requirements specify what the system should do |
| Bug, incident, or workaround | `fact` (observation/meta) | Use `fact_kind: observation` or `meta` for non-blocking evidence |
| Runtime/config gate controlling feature access | `flag` | Feature flags, kill-switches, deferred capabilities |
| Executable verification or reproduction | `test` | Unit, integration, or e2e tests |
| Technical decision or tradeoff rationale | `adr` | Architecture Decision Records |

### Important Rules

**Do NOT create a `flag` for bugs or workarounds unless there is an actual runtime/config gate.** Use `fact` with `fact_kind: observation` or `meta` instead.

**When a bug is mitigated by a feature gate:** Create TWO records - a `fact` describing the issue and a `flag` representing the gate. Link them with `relates_to` since no typed relationship exists for this case.

### Canonical Mapping Summary

- `flag` = Runtime/config gate (includes kill-switches, deferred capabilities) - NOT for bug records
- `fact` (observation/meta) = Bug records, incident notes, workarounds
- `req` = Intended/corrected behavior
- `test` = Executable verification/reproduction
- `adr` = Durable design rationale
---

### Common Properties (All Entities)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier (SHA256 or explicit frontmatter)|
| title        | Yes      | string         | Short summary/name                               |
| status       | Yes      | string         | Entity status (see below for values)             |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | The entity's own file (workspace-relative). Always compiled from the file path; Kibi ignores an authored `source` frontmatter field and never writes one, so `kb_upsert` cannot set it. A leftover authored value must name an existing workspace path (`#anchor` allowed), an existing entity id, or an http(s) URL, or `kibi check` blocks it under `source-path-dangling`; `kibi migrate` (`source_path_rewrite`) removes values that name the entity's own file or nothing, and rewrites pre-canonical paths to another moved knowledge file |
| tags[]       | No       | array[string]  | Array of metadata/search tags only               |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level (must, should, could)             |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | Array of URLs                                    |
| text_ref     | No       | string         | Pointer to Markdown/doc blob; a value shaped like one file path must name an existing file (`source-path-dangling`) |
| origin       | No       | object         | Provenance: who authored the entity and on what authority (see [Entity origin](#entity-origin)). Valid on every type; optional on symbols |
| firmness     | No       | string         | Requirements and ADRs only: `firm`, `default` or `exploratory`; when absent, `default` if an agent wrote the entity and `firm` otherwise (see [Decision firmness](#decision-firmness)) |
| required_evidence | No  | string         | Requirements and ADRs: the weakest evidence level it accepts, `proved`, `tested`, `asserted` or `unverified`; when absent, `tested` for a firm requirement or ADR, or a requirement a person approved (`origin.approved_by`) that states no `firmness`, and `unverified` (no floor) otherwise. The `evidence-floor` check fails while the requirement's evidence level is lower (see [Evidence floors](./proof-ladder.md#evidence-floors)). No check enforces an ADR's floor (see [Architecture decision records](./proving-requirements.md#architecture-decision-records)) |

### Entity origin

`origin` records who authored an entity (KB schema 6 and later):

| Field         | Required | Type     | Description |
|---------------|----------|----------|-------------|
| `kind`        | Yes      | string   | `human`, `agent`, `migration` (backfilled by `kibi migrate`) or `import` |
| `ref`         | No       | string   | Where the content came from: URL, document path, ticket, commit or conversation id |
| `approved_by` | No       | string   | The person who reviewed and approved the entity's content. For an exception requirement this corroborates the requirement-level `approved_by` |
| `recorded_at` | No       | ISO 8601 | When the provenance was recorded |

```yaml
origin:
  kind: agent
  ref: https://tracker.example/ISSUE-42
  approved_by: Dana Lee
  recorded_at: '2026-10-01T09:30:00Z'
```

How `kb_upsert` (and `kibi upsert`) sets it:

- A new entity written without `origin` is recorded as `{kind: agent, recorded_at: <write time>}`; `kb_upsert` is the agent write path, so a human or an import says so explicitly.
- Updating an entity without `origin` never changes the stored origin. An entity that has no origin (written before schema 6 or by hand) stays without one; editing it does not make the editor its author.
- A supplied `origin` is written as given (unknown kinds and unknown fields are rejected); when it has no `recorded_at`, the write time is filled in.
- `kibi migrate` (schema 5 to 6) stamps `{kind: migration, ref: "kibi migrate v5->v6", recorded_at}` on every authored entity without an origin.

Kibi cannot verify a person's approval. The advisory checks `exception-unapproved`, `exception-approval-self-attested` and `agent-requirement-unapproved` make missing or agent-recorded approvals visible so a human can confirm them (see `docs/cli-reference.md`).

### Decision firmness

`firmness` (KB schema 9 and later) records how firmly a requirement or ADR was decided, so a later agent knows whether it may rework the decision on evidence or must ask a human first. An explicit value is independent of `origin`: a human's "do whatever you think" is `default` and as open to rework as an agent's pick. A missing value follows the origin (KB schema 10 and later): `default` when an agent wrote the entity (`origin.kind: agent`), `firm` otherwise, because a decision a person wrote, imported or carried over from before origins were recorded is theirs. Write the value explicitly when recording a decision. Bootstrap does so for the rules it imports: a requirement planned from a cited intent claim, or from a normative line in repository Markdown, gets `origin: {kind: import, ref: <sourceId:reference or path#Lline>}` and `firmness: firm`.

Other entity types reject the field: `kb_upsert` of, say, a fact with `firmness` fails with `firmness is only valid on req and adr entities; remove it from this fact`.

| Value | Set when | What a later agent may do |
|---|---|---|
| `firm` | A human stated it as a rule ("must", "never", "we decided X because Y"). Needs `origin.ref` (or `approval_ref` on a requirement) pointing at their words. Assumed when the field is absent and the entity was not written by an agent | Follow it; to change it, ask first |
| `default` | A human delegated the choice, or an agent chose. Assumed when the field is absent and an agent wrote the entity | Follow it unless the task gives evidence against it; then supersede it with a reason |
| `exploratory` | An agent was unsure and flagged it as a guess | Revisit it when the area is touched |

```yaml
firmness: firm
origin:
  kind: human
  ref: https://tracker.example/ISSUE-42#comment-7
```

`kb_search` answers and `kb_query` rows always show the effective firmness of requirements and ADRs (from the origin when the field is absent); hook snippets label current firm decisions `[firm: ask before changing]` and exploratory ones `[exploratory]`.

A firm decision is not edited in place. `kb_upsert` (including `dryRun` and `kb_apply_plan` steps) refuses a write that changes a current firm requirement's or ADR's claim unless the write cites new human words: a changed `origin.ref`, or `approval_ref` on a requirement. The claim is a requirement's `title`, its stated meaning (`semantic_text`, or the statement its body derives), its recorded reason (`rationale`, or, without one, the body section search quotes as the reason, such as `## Context` or `## Why`) and its `## Source` section, and an ADR's `title` and whole body. Giving a source where none was recorded is allowed, but giving a reason where none was recorded (or over "Reason not stated") also needs new human words, because search credits the reason to the person; a requirement's other sections (such as `## Notes`), tags, priority, status and relationships stay editable. Lowering a firm decision's firmness, replacing its origin with an agent's, retiring it (`deprecated`, `retired`, `archived` and the other retired statuses) or bringing it back from a retired status counts as a change; `closed` and `in_progress` do not, and a firm requirement in either still guards its code. The error reads `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its <fields> in place` and names the two ways forward: write the change with a reference to the person's words, or supersede the decision with a new `firmness: firm` one that cites them.

Four blocking checks keep it honest:

- `decision-firm-unreferenced`: a current decision marked `firmness: firm` without `origin.ref` (or `approval_ref` on a requirement). `kb_upsert` rejects such a write up front. A decision that reads as firm only from its origin is not reported: it already names its author.
- `decision-firm-superseded`: a requirement or ADR that supersedes a firm decision, explicit or read from its origin, without being firm itself. Retired superseders count too, so replacing the non-firm superseder does not clear the finding. Supersede edges whose target only reads as firm since schema 10 and that existed before it are listed in `.kb/manifest.json` as `firmSupersedeAcknowledged` (`FROM -> TO`) by `kibi migrate` and are exempt; an explicitly firm target never is. On a KB still below schema 10, the finding's suggestion says the schema upgrade acknowledges such edges.
- `decision-firm-edited`: a current requirement or ADR that was firm at `HEAD` and whose claim changed in the working tree since then without new human words, for example a direct edit of its Markdown file. Decisions new since `HEAD`, retired ones and changes outside the claim are not reported; outside a Git checkout, or before the first commit, the check has nothing to compare and reports nothing.
- `supersedes-reason-missing`: a current requirement or ADR that supersedes another without a `## Why this changed` section of at least 12 words. The section is context, never part of a requirement's checked meaning. Supersede edges recorded before schema 9 are listed in `.kb/manifest.json` as `supersedesReasonAcknowledged` (`FROM -> TO`) by `kibi migrate` and counted by the info diagnostic `supersedes-reason-acknowledged`; no reason is written for them. Only the listed edges are exempt: a new supersede on the same entity must explain itself. On a KB whose manifest is still below schema 9, the finding's suggestion adds that the plan's `schema-config-upgrade` (`kibi migrate --yes`) acknowledges such edges without an edit.

Kibi checks that a firm decision names a reference; it cannot check that the reference is real or that a person wrote it, as with approvals. A reviewer reads the reference.

Code that implements a current firm requirement is guarded as well. `kibi check --staged` blocks a staged change inside such a symbol, whatever kind of declaration it is, including lines only removed from it and a symbol removed with its record (`firm_edit_unreviewed`) until the agent records its verdict with `kb_review_firm_edit` (CLI `kibi review-firm-edit`): a `keeps` receipt under `.kb/firm-edit-reviews/`, bound to the requirement's statement and the symbol's code, clears it; a `changes` receipt (`firm_edit_breaks_rule`) keeps the change blocked until the requirement is superseded with the person's words, unless an open assumption for that requirement and symbol records it, which makes the finding a warning. A requirement the same commit restates (a new statement, or a superseding requirement) is left to the checks above; a note, link or status added to its document is not a restatement, and a firm requirement that is `closed` or `in_progress` still guards its code. Receipts are the agent's judgment, not approvals, and `kibi signoff` lists them as such (see `docs/cli-reference.md`).

Code newly linked to a requirement is checked against its sibling rules. When a commit adds an `implements` link, `kibi check --staged` lists the other current requirements on the same claim subject (`semantic_inventory[].subjects`, or the subject of a fact the requirement `constrains`) and blocks the commit (`sibling_rule_unreviewed`) until `kb_review_firm_edit` has recorded, for each, `sibling_holds` with a test the symbol is `covered_by`, or `sibling_not_applicable` with a reason of at least 6 words, under `.kb/sibling-reviews/`. A verdict is bound to the sibling's statement and the symbol's code and goes stale when either changes. Links the base commit already had are not judged.

A change of the Kibi level, or a change that lowers a requirement's evidence floor (`required_evidence`, or the firmness that sets it), is the person's decision. The agent hooks only warn the agent about it and ask nobody; `kibi signoff` lists it at the end, and `kibi check --staged` blocks the commit (`decision_unapproved`) until an approval record under `.kb/decision-approvals/` matches it; where an open assumption records that exact change, the finding is a warning. `kibi signoff --approve` writes the record from the person's name and their own words, quoted (see `docs/cli-reference.md`).

An **assumption** is a choice the agent made where only the person can decide, one tracked file under `.kb/assumptions/`, naming what it changes, the side the agent took, the question for the person and the commits that carry the work. Kibi finds those commits itself (the ones made since the assumption was recorded that touch the file); before there are any, it says how to drop the uncommitted change. A `rollback` sent with anything but the work's own commits (the commit whose behaviour the record is about, an older one, one on the default branch, prose) is refused. Its `kind` is `code_contradiction` (the code disagrees with a firm requirement), `rule_change` (an edit makes part of a firm requirement false), `level` (a moved Kibi level, under `.kb/assumptions/_level/`), `evidence` (a lowered `required_evidence`) or `supersede` (a firm requirement the agent would supersede or restate without the person's words). It approves and changes nothing. While one is open, `kibi check` blocks (`open-assumption`), no pull request is opened or marked ready and nothing is merged or pushed to the default branch; it closes on the person's words or when the work it names is reversed.

---

### Retired requirements

A requirement has two ways to stop governing:

- **Superseded**: a newer requirement links to it with `supersedes` and takes over its intent. The old one is `closed`.
- **Retired**: the behavior is gone and nothing replaces it. Set `status: retired` with `retired_reason`:

```yaml
status: retired
retired_reason: Retired on 2026-10-30 because branch storage no longer writes audit.log.
```

A retired requirement is not current: the proof ladder reports it `not_applicable` ("requirement is retired"), `kb_search` lists it under `notGoverning` instead of `governing`, hooks and impact reviews stop offering it, and no current-intent rule reads it. Requirements that are only done keep `status: closed`; they still govern.

Retiring a requirement leaves what it owned. `kibi check` blocks (rule `retired-owner-only`) a current fact, scenario or test whose every owning requirement is retired: the requirements that ground a fact (`constrains`, `requires_property`, `requires_predicate`, `requires_rule`), that specify a scenario (`specified_by`), or that a test verifies directly or through a scenario. Link each one to the current requirement that took over the behavior, archive a fact or scenario with `status: deprecated`, or delete a test whose behavior is gone. Symbols that implement only retired requirements are listed by the advisory `symbol-owner-superseded`.

From KB schema 14, `kibi migrate` lists every `closed` requirement that nothing supersedes and whose own source says it was retired (its `proof_exempt_reason` or title says retired or archived, its body says "this requirement was retired", or a `historical-status:` tag records retired, archived, deprecated or superseded) as a `req_retired_status_suggest` review action. Approving one by id sets `status: retired` and a `retired_reason` quoting those words; Kibi never retires a requirement on its own.

### Entity Type Details & Example Frontmatter

#### Requirement (`req`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Requirement summary                              |
| status       | Yes      | string         | open, in_progress, closed, retired. `closed` means done and still valid: the requirement keeps governing search, hooks and checks. `retired` means the behavior it stated no longer exists: the requirement stops governing, needs `retired_reason`, and nothing current may be owned only by it (see [Retired requirements](#retired-requirements)). ADR vocabulary such as `accepted` compiles but is not a requirement status: it silently removes the requirement from the proof ladder, and `kibi check` reports it under `req-status-vocabulary`. A superseded requirement (the target of a `supersedes` link from its successor) must be `closed`; `kibi check` blocks an open one under `superseded-requirement-open`. |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | must, should, could                              |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs or entity IDs (for relationships)           |
| text_ref     | No       | string         | Independent code/doc evidence pointer; a value shaped like one file path must name an existing file (`source-path-dangling`) |
| proof_exempt | No       | boolean        | Requirements and ADRs: marks a current one as intentionally outside E2E-proof scope. Requires `proof_exempt_reason`; coverage reports the requirement `not_applicable` with that reason |
| proof_exempt_reason | No | string        | Required when `proof_exempt` is true — the reviewable justification surfaced in coverage rows |
| retired_reason | No | string        | Required when `status` is `retired`: why the behavior no longer exists, with the date or change that retired it. `kb_upsert` refuses `status: retired` without it, and `kibi check` blocks a hand-edited one under `retired-reason-missing` |
| approved_by  | No       | string         | Exception requirements only: the human who approved the exception. An exception that `exempts` a requirement makes its specified success scenarios feasible only when `approved_by` is non-empty; without it the advisory `exception-unapproved` check reports the exception |
| approval_ref | No       | string         | Optional reference to the exception's approval record (ticket, ADR or review link). When an agent recorded the exception (`origin.kind: agent`), the advisory `exception-approval-self-attested` check asks for `approval_ref` and `origin.approved_by` |
| rationale    | No       | string         | Why the requirement exists, in one or two sentences from whoever stated the intent. Explanation only, never part of the checked meaning. The advisory `requirement-rationale-missing` check asks human- and agent-authored requirements for it unless the body has a `## Rationale` or `## Why` section or an ADR is linked. A requirement write that adds a `supersedes` link must carry the reason of each requirement it supersedes in its own (or drop it on the person's words, `dropsReason`), and `kb_search` and `kb_query` show the earlier reasons beside the requirement that replaced them, saying "reason not recorded" for one without |
| rests_on[]   | No       | array[string]  | What the decision rests on, one entry per assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Explanation only, never part of the checked meaning. `kb_search` cards, its answer (`restsOn`) and the hooks' requirement rows show it beside a current requirement. A requirement that `supersedes` others keeps what they rested on, their `rests_on` and the stopgap sentences of their recorded reasons, unless its write sets `rests_on`; a write that sets `rests_on` and leaves one out gets it back in the written list, with a note naming it, unless `origin.ref` quotes the person saying it no longer holds (a sentence with an ending cue such as "no longer" or "deleted" that shares two meaningful terms with the item). The carried or left-out items are also in the write's `nextActions`. A current requirement that supersedes a closed one also shows, in `kb_query`, `kb_search` and the hooks, each item the closed one rested on that its own `rests_on` does not hold. When `rests_on` is empty and the reason has a sentence that reads like a stopgap ("for now", "until", "temporary"), `kb_upsert` warns that it belongs here. KB schema 21 |
| exempts_claims[] | No   | array[string]  | Exception requirements only: claim keys (`CLAIM-...`) of the exempted requirement's clauses this exception waives. Absent, it waives the whole requirement; present, only constraints grounded by facts carrying a listed `claim_key`. The canonical `exception-claim-keys` check requires every key to be a claim of a requirement it `exempts` |
| semantic_text | No      | string         | Requirements and ADRs: normalized authored prose that anchors semantic byte spans |
| logic_claims | No       | array[string]  | Requirements and ADRs: manifest of stable atomic claim keys |
| semantic_clauses | No | array[string] | Reviewed atomic decomposition override used against the exact semantic source |
| semantic_inventory_version | No | string | `kibi.semantic-inventory.v1` for source-bound ledgers |
| semantic_source_field | No | string | `semantic_text`, `text_ref`, or `title`, identifying the field that owns ledger byte spans; new authored requirements prefer `semantic_text` |
| semantic_source_hash | No | string | SHA-256 of the exact semantic source text |
| semantic_inventory | No | array[object] | Proposition ledger with exact claim text, UTF-8 byte span, role, status, and optional semantic key |
| pair_reviews[] | No | array[object] | Verdicts on a pair of requirements whose unmodeled claims cannot be modeled, which settle `related-requirement-unmodeled` (see [Related requirements with unmodeled claims](inference-rules.md#related-requirements-with-unmodeled-claims)). Each entry has `with` (the other requirement, linked by a `relates_to` edge), `verdict` (`no_conflict` with `separated_by`, `interacts` with `resolved_by`, or `conflict`, which never settles the pair), `claims` (the `claim_key` of each unmodeled claim) and `origin` (`kind` `human` or `agent`; on a pair with a must or firm requirement, an agent verdict counts only with `approved_by` from a person). Model the claims first; a verdict is the fallback |

**Canonical Example: REQ + SCEN + TEST (Golden Path)**

```yaml
# .kb/requirements/REQ-auth-login.md
---
id: REQ-auth-login
title: User authentication
status: open
created_at: 2026-03-10T10:00:00Z
updated_at: 2026-03-10T10:00:00Z
source: .kb/requirements/REQ-auth-login.md
links:
  - type: specified_by
    target: SCEN-auth-login-success
---

# .kb/scenarios/SCEN-auth-login-success.md
---
id: SCEN-auth-login-success
title: Login with valid credentials
status: active
created_at: 2026-03-10T10:01:00Z
updated_at: 2026-03-10T10:01:00Z
source: .kb/scenarios/SCEN-auth-login-success.md
---

# .kb/tests/TEST-auth-login-success.md
---
id: TEST-auth-login-success
title: Login test
status: passing
created_at: 2026-03-10T10:02:00Z
updated_at: 2026-03-10T10:02:00Z
source: .kb/tests/TEST-auth-login-success.md
links:
  - type: validates
    target: SCEN-auth-login-success
---
```

**Generic Link Shorthand:**

```yaml
links:
  - ADR-session-token-storage
  - FACT-auth-session-ttl
```

Plain string Markdown `links` entries are imported as generic `relates_to`
relationships. Use typed link objects or relationship rows when the semantic
relationship matters.

**Relationship Rows Example:**

```yaml
# Relationship: REQ-auth-login specified_by SCEN-auth-login-success
relationship:
  type: specified_by
  source: REQ-auth-login
  target: SCEN-auth-login-success
  created_at: 2026-03-10T10:03:00Z
  created_by: analyst
  source: .kb/requirements/REQ-auth-login.md
---
# Relationship: REQ-auth-login verified_by TEST-auth-login-success
relationship:
  type: verified_by
  source: REQ-auth-login
  target: TEST-auth-login-success
  created_at: 2026-03-10T10:04:00Z
  created_by: qa
  source: .kb/requirements/REQ-auth-login.md
```

> **Rule:** Never embed scenarios or tests inside requirement records. Always create separate files for each entity and link them with explicit typed `links` entries or relationship rows (`specified_by`, `verified_by`). Plain string `links` are generic `relates_to` only.

**Strict Fact Modeling (Normative Lane):**

- Preserve readable requirement prose, but decompose the entire assertive body into atomic propositions with `kb_semantic_advisor`. Context-only rationale, examples, and subjective commentary remain in the inventory as `nonlogical` and do not enter `logic_claims`.
- For a current requirement write, persist the receipt's `inventory_contract` as `semantic_inventory_version`, `semantic_source_field`, and `semantic_source_hash`. Ledger spans are UTF-8 byte offsets into that exact field; the advisor canonicalizes repeated identical normalized claims to one proposition at the first source occurrence, while duplicate keys/spans in a submitted ledger, source drift, and silent omission are rejected before mutation.
- Store exactly all returned assertive keys in the requirement `logic_claims` manifest. Each `modeled` entry must resolve through exactly one `requires_property`, `requires_predicate`, or `requires_rule` edge to a fact carrying the same `claim_key`; explicit `ambiguous`, `ontology_gap`, or `missing` entries remain ingestible but unresolved.
- `logic-coverage` checks manifest-to-ground-fact correspondence and is enabled by default. Requirements without manifests remain a gradual-backfill case; quality diagnostics identify every current requirement with this debt, while the default rule prevents explicitly modeled manifests from drifting.

- New contradiction-sensitive requirements should use the strict fact lane:
  - one `fact_kind: subject` fact linked via `constrains`
  - one `fact_kind: property_value` fact linked via `requires_property`
- For v1, the supported evolution path is append-only: create a new requirement and link it to the prior one with `supersedes`.
- Automated modeling via `kb_model_requirement` can produce deterministic write plans. `/kibi-bootstrap` returns `kibi.bootstrap-plan.v1`; bootstrap writes require a user-facing preview and explicit approval before calling `kb_apply_plan`.
- **Low-confidence downgrade:** If confidence is < 0.7, requirements are downgraded to `observation` facts to avoid false-positive contradictions.
- Use `observation` and `meta` facts for runtime evidence, historical notes, and governance context that should not participate in contradiction blocking.

**Canonical Contradiction-Safe Example:**

```yaml
# .kb/facts/FACT-USER-ROLE.md
---
id: FACT-USER-ROLE
title: User Role Assignment
status: active
created_at: 2026-03-24T00:00:00Z
updated_at: 2026-03-24T00:00:00Z
source: .kb/facts/FACT-USER-ROLE.md
fact_kind: subject
subject_key: user.role_assignment
---

# .kb/facts/FACT-LIMIT-3.md
---
id: FACT-LIMIT-3
title: Maximum of Three
status: active
created_at: 2026-03-24T00:00:00Z
updated_at: 2026-03-24T00:00:00Z
source: .kb/facts/FACT-LIMIT-3.md
fact_kind: property_value
subject_key: user.role_assignment
property_key: max_roles
operator: lte
value_type: int
value_int: 3
---

# .kb/requirements/REQ-user-role-limits.md
---
id: REQ-user-role-limits
title: Users can now have 3 roles
status: open
created_at: 2026-02-20T13:06:00Z
updated_at: 2026-03-24T00:00:00Z
source: .kb/requirements/REQ-user-role-limits.md
links:
  - type: constrains
    target: FACT-USER-ROLE
  - type: requires_property
    target: FACT-LIMIT-3
  - type: supersedes
    target: REQ-user-role-assignment
---
```
```

**Schema Migration:**

Older KBs can be upgraded to the latest schema using the `migrate` command. This ensures all entities are compatible with the latest contradiction and validation rules.

```bash
# Check if migration is required
kibi status

# Perform the migration
kibi migrate --yes
```

Schema version 2 introduces strict symbol granularity. During migration, existing coarse file/module links that can be explained by older ontology data are marked with `granularity_reason: legacy-link`; new or updated symbol traceability should target the narrow function, class method (`ClassName.methodName`), class, or other behavioral symbol whenever one exists. Interfaces, type aliases, and enums are `type-shape` symbols; they describe code shape and do not by themselves block a coarse behavioral link.

**Invalid Example (Prohibited):**

```yaml
# WRONG - embedded scenario
---
id: REQ-auth-login
title: User authentication
scenarios:
  - given: user is on login page
    when: they enter valid credentials
    then: they are logged in
---
```

#### Scenario (`scenario`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Scenario summary                                 |
| status       | Yes      | string         | draft, active, deprecated                        |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |
| expects      | No       | enum           | Intended outcome: `success`, `rejection` or `error` |

A scenario that sets `expects: success` and links the values its outcome depends on with `assumes` (scenario → `property_value` fact) is checked against current requirements by the canonical `scenario-feasibility` rule, through their `requires_property` facts and their typed `requires_rule` rules alike. A rule restricting an action ("checkout may happen only when the cart total is positive") governs the scenarios that perform it: those `specified_by` the requirement, or that assume a predicate fact naming the action. A requirement constraint only applies inside the validity window (`valid_from`/`valid_to`) of the fact that grounds it, and a scoped one only in its scope. When a current requirement forbids an assumed value (for example it requires `client.call_quota.remaining > 0` and the scenario assumes `= 0`), or several assumptions can only hold together with a value the requirements forbid (it requires `<= 5` and the scenario assumes `>= 5` and `!= 5`), `kb_check` reports the scenario, the requirements and the facts involved, and every requirement the scenario specifies gets the `infeasible_scenario` proof gap. Reuse the requirement's `subject_key` and `property_key` in the assumption fact: a differently named property is not compared, and no violation is not proof the scenario is feasible. Scenarios that expect `rejection` or `error` are not checked by `scenario-feasibility`.

To allow an intended exception without weakening the rule, record a human-approved exception requirement that `exempts` the base requirement, is `specified_by` the scenario, and sets `approved_by` (optionally `approval_ref`). The base requirement stays current and unchanged, and the exception covers only the scenarios it specifies. An exception without `approved_by` does not exempt anything; the violation then says the exception is not approved. To waive one clause of a multi-clause requirement, list that clause's claim key in `exempts_claims`: the other clauses still govern the scenario.

A claim that quantifies over a collection (`each`, `every`, `all`) or bounds a cardinality (`exactly`, `at least`, `at most`, `no more than`) must be grounded on what varies: an integer count or bound, a set fact, a rule over a variable, or a state machine. While every fact grounding it is a boolean `property_value` or a ground `predicate`, the requirement gets the `dimension_unrepresented` proof gap. When the quantifier word ranges over nothing, the grounding fact can record `dimension_waiver` (why) and `dimension_waiver_approved_by` (the person who accepted it); only an approved waiver closes the gap. See [proof-ladder.md](proof-ladder.md#5b-quantified-claims).

A set fact that lists the members of a domain the code defines (hosts, operations, routes, statuses) can name it with `domain_source` (the `SYM-` symbol whose export holds the domain; the export is the symbol's title) and, for an export that is a list of records, `domain_field` (the field that names each member). From KB schema 23 the blocking `domain-member-uncovered` rule requires the fact to name every member of the export and a passing test of the requirement to record a case witness for each one (see [proving requirements](proving-requirements.md)); the commit gate runs it when a commit stages the file the export lives in. Without `domain_source` the fact is a plain set and nothing compares it with the code.

A typed property claim also yields edge cases: the bound and the class past it, zero, one and many for an integer count, each set member and the value outside the set. Each case the claim predicts is refused needs a scenario that assumes a value in that class and expects rejection; otherwise the requirement gets the `uncovered_case` proof gap. When the cases are covered another way, the grounding fact can record `case_waiver` (why) and `case_waiver_approved_by` (the person who accepted it); only an approved waiver closes the gap. See [proof-ladder.md](proof-ladder.md#5c-edge-cases).

A requirement that grounds a claim is not `tested` while only its happy path is covered: at least one scenario it specifies must set `expects: rejection` (or `error`) and `assumes` a fact that breaks the requirement, either a value the scenario-feasibility analysis finds the requirement forbids or a fact that opposes one of its claim facts directly (the same subject and property with a conflicting value, the opposite polarity of the same predicate, or a predicate fact instantiating an atom of a rule over predicates). Without one the requirement gets the `happy_path_only` proof gap, whose `suggestedNegatives` propose an opposing fact per claim. A requirement whose claims state only a capability or an output shape, with nothing to refuse, can instead record `failure_side_waiver` (why) and `failure_side_waiver_approved_by` (the person who accepted it). Only an approved waiver closes the gap. A scenario that expects rejection or error while current requirements govern and permit everything it assumes is reported by the canonical `scenario-outcome-mismatch` rule. See [proof-ladder.md](proof-ladder.md#5a-failure-side).

A success scenario whose feasibility cannot be decided (it assumes nothing, its assumptions contradict each other, it assumes a property no current requirement governing it constrains, an assumption's type, unit or operator cannot be compared with the requirement's, the governing requirements admit no common value, the assumptions neither satisfy nor refute a governing rule's conditions, or it conflicts only with constraints whose validity window may or may not cover its time) is reported by the advisory `scenario-feasibility-unknown` rule and the `unknown_scenario_feasibility` proof advisory; it is never counted as feasible.

**Example:**
```yaml
---
id: SCEN-auth-login-success
title: Sample scenario SCEN-auth-login-success
status: active
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/scenarios/SCEN-auth-login-success
tags:
  - sample
---
```

#### Test (`test`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Test summary                                     |
| status       | Yes      | string         | passing, failing, skipped, pending               |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |
| verification_scope | No | enum           | `unit`, `integration`, or `end_to_end`           |
| verification_perspective | No | enum     | `internal` or `consumer`                         |
| proof_contract | No | object | `kibi.proof-contract.v1`: explicit `required_proofs` obligations (`symbol_id` + ecosystem-neutral `target`) executed by one configured integration; requires `verification_scope`. Optional `kind` (`e2e` when absent, `example`, `property`, `exhaustive`, `typecheck`, `arithmetic`, `smt`, `rule`, `state_machine`, `regex`, `source`), `source: {reader, ...}` (required for `source`; `reader` is one of `json`, `yaml`, `glob`, `openapi`, `references`, `schema`, `routes`, `validator` or `prolog`, and each reader's fields are listed in [Project sources](proving-requirements.md#project-sources-routes-schemas-configuration-and-references)), `domain_source: {symbol_id, export?, field?, arg?}` (required for `exhaustive`, `typecheck` and `state_machine`, where it names the transition table or next-state function; `field` reads one field of each record in an `exhaustive` domain, and `arg` the 1-based argument of a SWI-Prolog predicate), `witness: {path}` (required for `typecheck`), `constraint_source: {fact_ids}` or `value_source: [{symbol_id, export?, arg?, measure?} | {source, measure: count}]` (`measure: count` reads a collection's size) (one required for `arithmetic` and `smt`), `predicate_source` and `domains` (maps of `{symbol_id, export?}` keyed by predicate and argument type, required for `rule`; a `domains` entry may instead be `{source}`, and a `predicate_source` entry with `harness_for: [SYM-...]` proves the claim at harness scope; `domains: {state, event}` for a next-state function), `initial_source: {symbol_id}` (`state_machine`), `pattern_source: {symbol_id}` (required for `regex`) and `proves: [CLAIM-...]`, the requirement claims a certificate-kind contract proves (required from schema 12); see [Certificate proof kinds](proving-requirements.md#certificate-proof-kinds) |
| proof_bindings | No | array[object] | Optional native-runner bindings (`native_id`, aliases, source coordinates) for proof obligations; provenance metadata, never a contract replacement |
| proof_receipts | No | array[object] | Append-only proof-receipt execution history; Kibi writes `kibi.proof-receipt.v2` and still reads `kibi.proof-receipt.v1`; requires `verification_scope` |

`proof_receipts` is append-only for authors: never remove or rewrite existing entries, and include the full history when authoring a test file directly. Only the engine shortens a history: `kibi prove` compacts it on ingest to the receipts that can still decide proof, and `kibi proof compact` and `kibi proof prune` are the maintenance commands. Receipts are engine-derived from `kibi.proof-run.v1` producer artifacts — see [proving requirements](proving-requirements.md) for contracts, the `kibi prove` workflow, and the artifact reference.

`tags` remain metadata only. They do not alias or replace typed verification fields.

Coverage-depth reporting uses typed verification fields before legacy hints. A test with `status: passing` and `verification_scope: end_to_end` supplies structural depth evidence even if it has no `e2e` tag; tag or path heuristics are only fallback evidence for older records. Durable status never supplies conservative proof evidence by itself. Requirement coverage rows can therefore report deterministic depth labels without changing the underlying covered/uncovered decision:

- `direct_passing_e2e` — the requirement is directly linked to a passing e2e test.
- `scenario_passing_e2e` — a linked scenario is validated by a passing e2e test.
- `unit_only` — passing evidence exists, but only at unit scope.
- `open_or_nonpassing_tests_only` — tests exist but none are passing.
- `scenario_only_no_test` — scenarios exist without executable test evidence.
- `no_test_evidence` — no scenario or test evidence is linked.

Conservative requirement proof uses receipt history instead. Each `kibi.proof-receipt.v2` (and each older `kibi.proof-receipt.v1`) binds `receipt_id`, `test_id`, typed `scope`, `outcome`, `code_snapshot`, `environment_hash`, `started_at`, `finished_at`, `artifact_digest`, `contract_hash`, execution `fingerprint`, `integration_id`, `producer`, and `command_argv`; a v2 receipt may also carry `case_witnesses` (the inputs its test observed, at most 500, sorted and deduplicated) and `case_witnesses_truncated` (KB schema 22; a Kibi release before schema 22 rejects a receipt that has them and quarantines its test, so `kibi migrate` raises the schema and an older Kibi asks to be upgraded); a v2 receipt also records the contract `kind`, the `evidence_level` it supports (`proved` or `tested`) and, for a certificate kind, the re-checked `certificate` with its `certificate_digest` or the `certificate_rejection`. History is capped at 50 entries, receipt IDs are unique, finish times increase strictly, and existing entries cannot be removed, changed, or reordered through upsert or incremental sync. Proof accepts only the newest receipt for the deterministic current workspace snapshot when it passed, is not future-dated, and is at most seven days old. Missing, wrong-snapshot, stale, failed, malformed, or future-dated evidence produces explicit proof gaps.

`kibi.workspace-snapshot.v2` hashes current versionable code plus requirement, scenario, fact, test-contract, and symbol-manifest inputs. It excludes `.kb/` derived runtime trees, release changesets, general `docs/`, and the `proof_receipts` frontmatter field inside every tracked Markdown file, preventing a receipt from invalidating its own code hash without hiding changes to the surrounding test contract. A receipt bound to an older snapshot hash is not proof of the current snapshot. Rerun `kibi prove` so the receipt matches the snapshot the branch is on now.

#### Check output diagnostics

`kibi check`, MCP `kb_check`, staged impact checks, and OpenCode scheduled checks use a two-lane output contract rather than modeling audit findings as new entity types:

- `violations[]` is the hard correctness lane. Graph, schema, contradiction, query-plan, and staged blocking failures stay here and continue to fail checks.
- `qualityDiagnostics[]` is the audit-quality lane. Modeling reviews, coverage-depth reviews, broad requirement fanout, duplicate coordinates, symbol fanout, status misuse, and strict-fact modeling suggestions are advisory unless a diagnostic explicitly sets `blocking: true` or `severity: "error"`.

The public severity values are `error`, `warning`, `review`, and `info`. `review` and `info` do not fail checks by default; `warning` is also non-blocking unless paired with `blocking: true`. Integrations should inspect both `severity` and `blocking` instead of treating every diagnostic-like record as a failure.

**Example:**
```yaml
---
id: TEST-auth-login-success
title: Sample test TEST-auth-login-success
status: passing
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/tests/TEST-auth-login-success
tags:
  - sample
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-auth-login-success
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v1
    receipt_id: PR-TEST-auth-login-success-20260217T1305
    test_id: TEST-auth-login-success
    scope: end_to_end
    outcome: passed
    code_snapshot: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
    environment_hash: bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
    started_at: 2026-02-17T13:00:00Z
    finished_at: 2026-02-17T13:05:00Z
    artifact_digest: cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
    contract_hash: dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd
    fingerprint: eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee
    fingerprint_components:
      contract: 111111111111111111111111111111111111111111111111111111111111111a
      integration: 222222222222222222222222222222222222222222222222222222222222222a
      command: 333333333333333333333333333333333333333333333333333333333333333a
      bindings: 4444444444444444444444444444444444444444444444444444444444444444a
      producer: 5555555555555555555555555555555555555555555555555555555555555555a
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv: [node, scripts/run-proof-producer.mjs]
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-auth-login-success
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
---
```

See `docs/examples/test-verification-fields.md` for a complete example using both typed fields.

#### ADR (`adr`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | ADR summary                                      |
| status       | Yes      | string         | proposed, accepted, deprecated, superseded       |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |

**Example:**
```yaml
---
id: ADR-session-token-storage
title: Sample ADR ADR-session-token-storage
status: accepted
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/adrs/ADR-session-token-storage
tags:
  - architecture
---
```

#### Flag (`flag`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Flag summary                                     |
| status       | Yes      | string         | active, inactive, deprecated                     |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |

**Example:**
```yaml
---
id: FLAG-login-rate-limit
title: Sample flag FLAG-login-rate-limit
status: active
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/flags/FLAG-login-rate-limit
tags:
  - rollout
---
```

#### Event (`event`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Event summary                                    |
| status       | Yes      | string         | active, deprecated                               |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |

**Example:**
```yaml
---
id: EVT-user-logged-in
title: Sample event EVT-user-logged-in
status: active
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/events/EVT-user-logged-in
tags:
  - domain
---
```

#### Symbol (`symbol`)

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Symbol summary                                   |
| status       | Yes      | string         | active, deprecated, removed                      |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |
| sourceFile   | No       | string         | Code source path                                 |
| sourceLine   | Generated | integer       | One-based start line persisted during sync       |
| sourceColumn | Generated | integer       | Zero-based start column persisted during sync    |
| sourceEndLine | Generated | integer      | One-based end line persisted during sync         |
| sourceEndColumn | Generated | integer    | Zero-based end column persisted during sync      |

**Example:**
```yaml
---
id: SYM-login-handler
title: Sample symbol SYM-login-handler
status: active
created_at: 2026-02-17T13:00:00Z
updated_at: 2026-02-17T13:00:00Z
source: https://example.com/fixtures/symbols/SYM-login-handler
tags:
  - code
---
```

#### Fact (`fact`)

Facts support two authoring lanes:

- **Strict lane** for normative, contradiction-sensitive knowledge
  - `subject`: requires `subject_key`
  - `property_value`: requires `subject_key`, `property_key`, `operator`, `value_type`, and exactly one value field
  - A scalar obligation such as "Exports must include headers" uses `operator: eq`, `value_type: bool`, `value_bool: true`, and `polarity: require` (or `forbid` for "must not"). Polarity modifies a typed comparison and never replaces it. Schema 7 makes malformed strict fact shapes blocking; `kibi migrate --yes` converts legacy polarity-only facts without changing IDs.
  - An enumerated set such as "Order status is one of open, paid or shipped" uses `operator: eq`, `value_type: set` and `value_set: [open, paid, shipped]`. An `exhaustive` or `typecheck` certificate can prove a claim grounded by a set fact (see [Binding a certificate to claims](proving-requirements.md#binding-a-certificate-to-claims)); a legacy `allowed_values` fact with a `|`-joined `value_string` reads as the same set.
  - A claim that every member of a set has a property, such as "Every role in owner and admin must be able to invite members", uses `operator: includes`, `value_type: set`, `value_set: [admin, owner]` and a `property_key` naming the property. `includes` is only valid on set facts: every listed member has the property and other members may have it too, so two such facts never contradict each other, and one contradicts an `eq` set only when it names a member the `eq` set leaves out. A `rule` certificate over the property's predicate proves it.
  - `subset_of` and `excludes` are also only valid on set facts. "Every environment variable the app reads must be one of DATABASE_URL, PORT or SECRET" uses `operator: subset_of`: the set the code has must stay within the listed members. "Billing must never import node:child_process" uses `operator: excludes` with `property_key: imports`: none of the listed members may appear. A `source` certificate proves both against what Kibi reads from the project (see [Project sources](proving-requirements.md#project-sources-routes-schemas-configuration-and-references)). Set facts with `property_key` `required_fields`, `nullable_fields` or `middleware`, and `reachable_pairs` or `required_waypoints` facts on a state machine, are read the same way.
  - A required format such as "Invoice numbers must match `INV-[0-9]{6}`" uses `operator: matches`, `value_type: string` and `value_string` holding a JavaScript pattern (read with the `u` flag) that must match the whole string; `matches` is only valid on string facts. A `regex` certificate proves it against the code's pattern.
  - A `property_value` fact may list `distinct_from: [<subject_key>.<property_key>, ...]`: other value facts that state a different quantity although they share its value. From KB schema 19 `quantity-duplicate` blocks two value facts of current requirements that state one quantity under different keys (equal values, requirements implemented in one source file, and a shared symbol, proof value source or shared key or claim words; see [One quantity under two keys](inference-rules.md#one-quantity-under-two-keys)), unless either names the other there. Say in the fact's body how the two differ; an entry that names no active value fact is reported.
- **Context lane** for non-blocking knowledge
  - `observation`
  - `meta`: metadata about the KB or the repository rather than a claim about the product. A bootstrap provider fact that records only where an entry came from (a source module, package manifest or layout root with no stated claim) is a `meta` fact tagged `bootstrap:provenance-stub`; search ranks it last, the answer layer never lists it as a note, and gap and coverage reports do not count it as knowledge.
- **Ontology lane** for project-local predicate modeling
  - `predicate_schema`: defines an allowed predicate signature; requires `predicate_name`, `predicate_arity`, `argument_names`, and `argument_types`. May close argument vocabularies with `argument_constants` (allowed values keyed by argument name) and `argument_aliases` (legacy spellings keyed by argument name, each mapped to a declared constant); unlisted arguments stay open. Optional `key_arguments` (a non-empty list of declared argument names) states that those arguments determine the rest; rule contradiction analysis identifies two atoms of the predicate only when their key arguments are identical
  - `predicate`: stores a ground predicate claim; requires `predicate_name`, non-empty `predicate_args`, and `canonical_key`; may use `polarity: assert` or `deny`; logical coverage also uses the paired `claim_key` and `claim_text` provenance fields
- **Logic lane** for conditional and modal requirements
  - `rule_schema`: declares the stable `kibi.logic.v1` signature used by rule facts
  - `rule`: stores schema-validated canonical Logic IR JSON, a full `rule_hash`, semantic key, provenance span, and `rule_schema_id`

#### Subject facts

A `fact_kind: subject` fact is the definition of one thing the product talks about, named by its `subject_key`. Its body is the definition: what the subject is in the product, what it includes and what it is not. From KB schema 16 `kibi check` reads it as such:

- `subject-definition-missing` blocks a body shorter than 8 words (each Chinese or Japanese character counts as a word), one that only restates the title or key, one that adds fewer than 3 words of its own beyond the title, the key and function words ("The cart is the cart of the cart." says nothing), and a definition that 3 or more subjects repeat with only their key or title changed. When nobody has said what the subject is, write `Definition not stated:` followed by where it is named and who could define it; that records the gap instead of inventing a definition, and is what bootstrap, `kb_model` and `kb_compile_intent` write on the subjects they create. The older bootstrap body `Subject <key>, shared by the requirements bootstrap planned from ...` is read the same way.
- `subject-duplicate` blocks two facts with the same `subject_key`, and two keys that read as one: the same words up to simple plurals (`report.export` and `report.exports`), or key and title words that mostly coincide. An ancestor and its descendant (`report.export` or `report_export` and `report.export.pdf`) and siblings under different parents (`web.drawing.view` and `mobile.drawing.view`) are not duplicates.
- Subjects nest. A dotted key sits under its nearest defined prefix (`kibi.cli` is broader than `kibi.cli.check`), and three optional lists name other subject keys: `part_of` (this subject is a part of that one), `kind_of` (this subject is a kind of that one) and `distinct_from` (a similar subject this one is not). Listing the other key in any of them also settles a `subject-duplicate` pair. Every key they name must be defined, as must the `subject_key` of every subject fact a current requirement constrains and every fact it grounds a claim on from KB schema 24 (`claim-subject-undefined`), and `subject-hierarchy-invalid` blocks a subject that names itself in one of them and a chain of `part_of`, `kind_of` and dotted prefixes that leads back to where it started.

```yaml
# .kb/facts/FACT-SHOP-CART.md
---
id: FACT-SHOP-CART
title: Shopping cart
fact_kind: subject
subject_key: shop.cart
part_of: [shop]
distinct_from: [shop.wishlist]
---

The products a signed-in customer has chosen to buy and not yet paid for. It
holds quantities and prices; it is not the saved wishlist.
```

A requirement's unmodeled claims name the subjects they are about in their inventory entries (`subjects`, below), so `kb_query` with `factKind: subject` and a `subjectKey` lists every current requirement, claim and scenario about a subject or a narrower one.

Legacy prose facts without `fact_kind` remain readable during migration, but new requirements should prefer the strict lane when the fact expresses a rule that should block contradictions.

`fact` entities represent atomic domain concepts and invariants (for example domain nouns, cardinalities, property values, ontology predicates, and safe rules). Requirements can link to strict facts using `constrains` and `requires_property`, ontology predicate facts using `requires_predicate`, or safe Logic IR rules using `requires_rule`, so domain claims become structural and queryable. When `claim_key` is supplied, `claim_text` is required too, and a fact of any other kind that supplies `claim_text` must also supply `claim_key`. An `observation` or `meta` fact is a non-grounding review note and may quote the claim it is about in `claim_text` without `claim_key`.

**Migration note:** schema v4 adds `semantic_inventory`, its source-binding contract, `rule_schema`, `rule`, and `requires_rule` additively. Existing Markdown requirements receive a one-time semantic-hash baseline; the next semantic edit, or any newly added requirement after that baseline, must carry a complete ledger. Projects can adopt the logic lane incrementally by preserving advisor proposition ledgers, adding rule schemas, then linking modeled requirements to safe facts while leaving unresolved states explicit.

### Logic IR facts

`rule_ir` is a JSON object with `version: kibi.logic.v1`; it is validated and canonicalized before persistence. It supports typed atoms, variables, conjunction/disjunction, comparisons, bounded counts, temporal intervals, exceptions, and the modalities `assert`, `deny`, `oblige`, `permit`, and `forbid`. `rule_hash` is the full SHA-256 of canonical IR; `semantic_key` is a shorter stable identity for paraphrase convergence. Kibi renders Prolog for inspection, but never evaluates stored source text. `rule-safety` and `rule-verifiability` are blocking checks for new rule records.

Requirements also retain a `semantic_inventory` proposition ledger. Each entry binds a claim key and exact claim text to a UTF-8 byte span and one of `modeled`, `ambiguous`, `ontology_gap`, `nonlogical`, or `missing`. An assertive proposition that is not modeled must be explicitly unresolved; prose alone is not logical coverage. An ADR may keep the same ledger; one that does is held to the same ingestion boundary (see [Architecture decision records](proving-requirements.md#architecture-decision-records)). From KB schema 16 an unresolved entry (`ambiguous`, `ontology_gap` or `missing`) whose role is `normative`, `condition`, `exception` or `definition` names the subjects it is about as `subjects: [<subject_key>, ...]` (`claim-subject-missing`), and each key must be defined by an active subject fact (`claim-subject-undefined`; see [Subject facts](#subject-facts)). `kibi migrate` suggests a subject for each such entry when its words clearly match one defined subject.

Symbol coordinates are generated compiler state. Callers cannot author `sourceLine`, `sourceColumn`, `sourceEndLine`, or `sourceEndColumn` through `kb_upsert`: source-first symbol upserts re-extract the canonical manifest plus `.kb/symbol-coordinates.yaml` before committing, so partial payloads can no longer erase persisted coordinates, and coordinate refresh failures abort the mutation instead of being reported as complete. A file the parser reads only partly because of a local gap (a C `#include`, a Rust macro, a nested HCL block) is not a failure: symbols declared outside its uncovered ranges keep their coordinates, symbols declared inside one get none, and one warning names the file, lines and diagnostics. A file the analyzer cannot read as a whole (a syntax error, which a grammar can also report for valid code such as an `#ifdef` inside an `if`, a timeout, a changed grammar) gives its own symbols no coordinates and is named as a failed refresh; every other file still refreshes. Files past the 64-diagnostic cap merge their local gaps into the fewest ranges that fit, closing first the gaps that hold no symbol start, instead of turning into a whole-file limit. C and C++ include guards, linkage guards and `#if 0` blocks, and Terraform nested blocks, are not gaps. The artifact is version 2: every record carries an identity hash bound to the extraction that produced it and a hash of the source file it was read from, malformed artifacts fail explicit refreshes and mutations closed, and publication is atomic. This lets conservative proof reporting validate the exact source-bound symbols that carry implementation and executable-test evidence; the authored manifest remains coordinate-free and `.kb/symbol-coordinates.yaml` remains the generated source of truth. From schema 13 the artifact is a gitignored local cache, never committed: every `kibi sync` re-extracts only the symbols whose identity or source bytes changed and rebuilds a missing or damaged file, so parallel branches never conflict on it.

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| id           | Yes      | string         | Unique identifier                                |
| title        | Yes      | string         | Fact summary                                     |
| status       | Yes      | string         | active, deprecated                               |
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| updated_at   | Yes      | ISO 8601       | Last update timestamp                            |
| source       | Yes      | string         | Provenance                                       |
| tags[]       | No       | array[string]  | Tags                                             |
| owner        | No       | string         | Owner/assignee                                   |
| priority     | No       | string         | Priority level                                   |
| severity     | No       | string         | Severity level                                   |
| links[]      | No       | array[string]  | URLs                                             |
| text_ref     | No       | string         | Markdown/doc pointer                             |

**Example:**
```yaml
---
id: FACT-USER-ROLE
title: User Role Assignment
status: active
created_at: 2026-02-20T13:00:00Z
updated_at: 2026-02-20T13:00:00Z
source: .kb/facts/FACT-USER-ROLE.md
tags:
  - domain
  - auth
---
```

---

## Relationship Types

Kibi supports relationship types listed below. Each relationship has metadata:

| Property     | Required | Type           | Description                                      |
|--------------|----------|----------------|--------------------------------------------------|
| created_at   | Yes      | ISO 8601       | Creation timestamp                               |
| created_by   | Yes      | string         | Creator identifier                               |
| source       | Yes      | string         | Provenance                                       |
| confidence   | No       | string/number  | Optional confidence level                        |

### Relationship Table

| Relationship         | Source Entity         | Target Entity         | Description                                      |
|---------------------|----------------------|----------------------|--------------------------------------------------|
| depends_on          | req                  | req                  | Requirement depends on another requirement        |
| specified_by        | req/adr              | scenario             | Requirement or ADR is specified by a scenario     |
| verified_by         | req/adr/scenario     | test                 | Requirement, ADR or scenario is verified by a test |
| validates           | test                 | req/adr/scenario     | Test validates a requirement, ADR or scenario     |
| implements          | symbol               | req                  | Symbol owns or implements requirement behavior    |
| covered_by          | symbol               | test                 | Production symbol has coverage evidence from a test |
| executable_for      | symbol               | test                 | Symbol is executable test code for a test entity  |
| constrained_by      | symbol               | adr                  | Symbol constrained by ADR                         |
| constrains          | req/adr              | fact                 | Requirement or ADR constrains a specific domain fact |
| requires_property   | req/adr              | fact                 | Requirement or ADR requires a property fact/value |
| requires_predicate  | req/adr              | fact                 | Requirement or ADR requires a ground ontology predicate fact |
| requires_rule       | req/adr              | fact                 | Requirement or ADR requires a schema-validated kibi.logic.v1 rule fact |
| guards              | flag                 | symbol/event/req     | Flag guards symbol, event, or requirement         |
| publishes           | symbol               | event                | Symbol publishes event                            |
| consumes            | symbol               | event                | Symbol consumes event                             |
| supersedes          | adr                  | adr                  | The source ADR formally replaces the target ADR. The target is expected to carry status: archived or deprecated |
| supersedes          | req                  | req                  | The source requirement replaces the target requirement; the target stops being current |
| restates            | req                  | req                  | The source requirement intentionally restates a current requirement (e.g. a product requirement echoed in a platform requirement). Both stay current; `domain-redundancy` is suppressed for the pair |
| assumes             | scenario             | fact                 | The scenario's outcome depends on this `property_value` fact holding; checked by `scenario-feasibility` when the scenario expects success |
| exempts             | req                  | req                  | An approved exception requirement exempts the scenarios it specifies from the target requirement's property and rule constraints (only the clauses in `exempts_claims` when set); the target stays current |
| relates_to          | a                    | b                    | Generic relationship (escape hatch)               |

---

### Relationship Examples

**depends_on**
```yaml
# req REQ-auth-login-lockout depends_on req REQ-auth-login
relationship:
  type: depends_on
  source: REQ-auth-login-lockout
  target: REQ-auth-login
  created_at: 2026-02-17T13:10:00Z
  created_by: analyst
  source: https://example.com/fixtures/requirements/REQ-auth-login-lockout
```

**specified_by**
```yaml
# req REQ-auth-login specified_by scenario SCEN-auth-login-success
relationship:
  type: specified_by
  source: REQ-auth-login
  target: SCEN-auth-login-success
  created_at: 2026-02-17T13:15:00Z
  created_by: analyst
  source: https://example.com/fixtures/requirements/REQ-auth-login
```

**verified_by**
```yaml
# req REQ-auth-login verified_by test TEST-auth-login-success
relationship:
  type: verified_by
  source: REQ-auth-login
  target: TEST-auth-login-success
  created_at: 2026-02-17T13:20:00Z
  created_by: qa
  source: https://example.com/fixtures/tests/TEST-auth-login-success
```

`verified_by` has one frozen meaning: a requirement, ADR or scenario is verified by a test. Direct `req -> test` is fallback only when no scenario exists. Prefer `req -> scenario -> test`. An ADR's evidence level reads only the tests of its scenarios.

Facts are not directly verified by tests. Model the behavior through a requirement: link the requirement to strict or observation facts with `constrains`, `requires_property`, or `requires_predicate`, then link the requirement or scenario to the test with `verified_by` / `validates`.

**validates**
```yaml
# test TEST-auth-login-success validates scenario SCEN-auth-login-success
relationship:
  type: validates
  source: TEST-auth-login-success
  target: SCEN-auth-login-success
  created_at: 2026-02-17T13:22:00Z
  created_by: qa
  source: https://example.com/fixtures/tests/TEST-auth-login-success
```

`validates` is the inverse edge for req/scenario ↔ test links.

**implements**
```yaml
# symbol SYM-login-handler implements req REQ-auth-login
relationship:
  type: implements
  source: SYM-login-handler
  target: REQ-auth-login
  created_at: 2026-02-17T13:25:00Z
  created_by: dev
  source: https://example.com/fixtures/symbols/SYM-login-handler
```

`implements` is frozen to requirement ownership only (`symbol -> req`).

**covered_by**
```yaml
# symbol SYM-login-handler covered_by test TEST-auth-login-success
relationship:
  type: covered_by
  source: SYM-login-handler
  target: TEST-auth-login-success
  created_at: 2026-02-17T13:30:00Z
  created_by: dev
  source: https://example.com/fixtures/tests/TEST-auth-login-success
```

`covered_by` is frozen to production coverage evidence only (`symbol -> test`).

**executable_for**
```yaml
# symbol SYM-test-auth-login-success executable_for test TEST-auth-login-success
relationship:
  type: executable_for
  source: SYM-test-auth-login-success
  target: TEST-auth-login-success
  created_at: 2026-02-17T13:32:00Z
  created_by: dev
  source: https://example.com/fixtures/symbols/SYM-test-auth-login-success
```

`executable_for` is frozen to executable test code identity only (`symbol -> test`).

For the canonical symbol taxonomy, integration/e2e N/A rubric, and anti-blanket requirement checklist, see [Symbol Traceability Taxonomy](symbol-traceability-taxonomy.md).

**constrained_by**
```yaml
# symbol SYM-login-handler constrained_by adr ADR-session-token-storage
relationship:
  type: constrained_by
  source: SYM-login-handler
  target: ADR-session-token-storage
  created_at: 2026-02-17T13:35:00Z
  created_by: architect
  source: https://example.com/fixtures/adrs/ADR-session-token-storage
```


**guards**
```yaml
# flag FLAG-login-rate-limit guards req REQ-auth-login
relationship:
  type: guards
  source: FLAG-login-rate-limit
  target: REQ-auth-login
  created_at: 2026-02-17T13:45:00Z
  created_by: devops
  source: https://example.com/fixtures/flags/FLAG-login-rate-limit
```

**publishes**
```yaml
# symbol SYM-login-handler publishes event EVT-user-logged-in
relationship:
  type: publishes
  source: SYM-login-handler
  target: EVT-user-logged-in
  created_at: 2026-02-17T13:50:00Z
  created_by: dev
  source: https://example.com/fixtures/symbols/SYM-login-handler
```

**consumes**
```yaml
# symbol SYM-login-handler consumes event EVT-user-logged-in
relationship:
  type: consumes
  source: SYM-login-handler
  target: EVT-user-logged-in
  created_at: 2026-02-17T13:55:00Z
  created_by: dev
  source: https://example.com/fixtures/symbols/SYM-login-handler
```

**constrains**
```yaml
# req REQ-user-role-assignment constrains fact FACT-USER-ROLE
relationship:
  type: constrains
  source: REQ-user-role-assignment
  target: FACT-USER-ROLE
  created_at: 2026-02-20T14:00:00Z
  created_by: analyst
  source: .kb/requirements/REQ-user-role-assignment.md
```

**requires_property**
```yaml
# req REQ-user-role-assignment requires_property fact FACT-LIMIT-2
relationship:
  type: requires_property
  source: REQ-user-role-assignment
  target: FACT-LIMIT-2
  created_at: 2026-02-20T14:01:00Z
  created_by: analyst
  source: .kb/requirements/REQ-user-role-assignment.md
```

**relates_to**
```yaml
# Generic relationship between any two entities
relationship:
  type: relates_to
  source: ENTITY-A
  target: ENTITY-B
  kind: custom
  created_at: 2026-02-17T14:00:00Z
  created_by: analyst
  source: https://example.com/fixtures/entities/ENTITY-A
```

**supersedes**
```yaml
# adr ADR-session-token-storage-v2 supersedes adr ADR-session-token-storage
relationship:
  type: supersedes
  source: ADR-session-token-storage-v2
  target: ADR-session-token-storage
  created_at: 2026-02-20T10:00:00Z
  created_by: architect
  source: https://example.com/fixtures/adrs/ADR-session-token-storage-v2
```

**restates**
```yaml
# req REQ-billing-invoice-retention restates req REQ-platform-record-retention
relationship:
  type: restates
  source: REQ-billing-invoice-retention
  target: REQ-platform-record-retention
  created_at: 2026-09-28T10:00:00Z
  created_by: analyst
  source: .kb/requirements/REQ-billing-invoice-retention.md
```

**assumes** and **exempts**
```yaml
# scenario SCEN-promo-zero-quota-call expects success and assumes zero quota
links:
  - type: assumes
    target: FACT-quota-remaining-zero
# exception req REQ-quota-promo-exception exempts REQ-quota-call and specifies the scenario
approved_by: Product owner
approval_ref: DEC-quota-promo
# optional: waive only these clauses of REQ-quota-call
exempts_claims: [CLAIM-0123456789ABCDEF]
links:
  - type: exempts
    target: REQ-quota-call
  - type: specified_by
    target: SCEN-promo-zero-quota-call
```

---

## Body contract

The Markdown body is where context lives; front matter is the checked meaning. Sections are split by ATX headings. The context headings are `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` and `Evidence` (case-insensitive prefix match); a context section runs to the next heading of the same or higher level.

| Type | What counts as context | Body should carry |
| --- | --- | --- |
| `req` | Only text under context headings | The statement, `## Context` (why, who asked, constraints), `## Source` (blockquoted excerpt and reference) |
| `scenario` | All non-heading prose | Given/When/Then prose and the assumptions it depends on |
| `test` | All non-heading prose | What it asserts, how (fixture, entry point), what would make it a false pass |
| `adr` | All non-heading prose | Context, Decision, Consequences |
| `fact` (`observation`, `meta`) | All non-heading prose | What was seen, where, when, how confirmed |
| `symbol`, `flag`, `event`, other fact kinds | Exempt | Front matter is the content |

The blocking `entity-context-missing` check requires at least 12 words of context that are not a restatement of the title (normalized token-set Jaccard below 0.8; a requirement is also compared with `semantic_text`). Never invent a reason: write "Reason not stated" and the source. Context sections of a requirement are excluded when `semantic_text` is derived from the body, and Kibi writes `semantic_text` explicitly in front matter on every requirement it authors, so adding context never changes claim spans or hashes. Entities that predate the rule are tagged `review:context-missing` by the schema 8 migration (see `kibi migrate`), which records their ids in `.kb/manifest.json`; those are counted by the advisory `entity-context-acknowledged` diagnostic instead of blocking. The tag is reserved for them: on any other entity it is still a violation, so add context (who asked, the source, or "Reason not stated") instead of tagging.

## Notes
- The schema is the eight entity types and the relationship catalog in this document.
- IDs must be stable and unique. Set an explicit frontmatter `id` named by what the entity governs (`<TYPE>-<area>-<behavior>`, e.g. `REQ-cli-gc`) and keep the filename stem equal to it; never pick the next free number. A missing `id` falls back to a path-and-title hash that changes on rename. `entity-id-style` reports stem mismatches and newly created numeric IDs; legacy numbered entities are grandfathered.
- Relationship metadata supports audit and conflict resolution.
- Status values are entity-type specific (see above).

---

End of schema documentation.
