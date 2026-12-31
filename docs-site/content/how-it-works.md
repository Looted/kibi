---
title: How Kibi works
description: The loop from human intent to proven implementation — compilation, deterministic checks, and fresh end-to-end evidence.
---

You do not operate this loop by hand. You prompt, and you approve the decisions that are actually about the product. The rest of this page is what happens after that.

Kibi combines two kinds of intelligence on purpose: probabilistic interpretation for understanding, deterministic verification for trust. A large language model is good at reading intent and navigating code; it is bad at remembering, and it will confidently invent things. Prolog is the opposite: it remembers nothing you did not encode, and it never pretends. Kibi wires them together so each covers the other's weakness.

## The loop

```text
Human prompt
    |
    v
Agent updates code and product knowledge
    |
    v
Requirements + semantic facts/rules + scenarios + tests + symbol links
    |
    v
Prolog coherence checks + traceability gates + fresh E2E evidence
    |
    v
Proven result, or explicit and repairable gaps
```

The agent never writes raw logic that gets trusted blindly. It works through typed entities and schemas, and Kibi validates those encodings before the Prolog layer reasons over them.

## What the model contains

The project model uses eight entity types — requirements, scenarios, tests, facts, architecture decisions, runtime flags, events, and code symbols — connected by typed relationships. The chain that matters most:

```text
Requirement -> Scenario -> Test
     ^                       ^
     |                       |
 Production symbol     Executable test symbol
```

Every production symbol traces to the requirement it implements. Every requirement is specified by scenarios, and those scenarios are verified by tests. The [entity schema reference](../reference/entity-schema.md) has the complete model.

## Why coverage is not proof

A coverage number can tell you a test executed a line. It cannot tell you *which product behavior* the test exercised, whether that behavior still matches the intent, or whether the evidence is fresh. Kibi records proof differently: a proof-bearing test declares what it verifies, and its evidence is bound to the current code snapshot. Change the code, and the stale evidence stops counting as proof.

That binding uses repository-relative paths and file contents only, so a CI runner and your own checkout of the same commit agree on what is fresh. Each test is judged by its own evidence: when the proof command reports results per test, one failing step fails only the tests that own it, and the run summary names the step. Receipt history keeps only the receipts that can still decide proof, so it does not grow with every run. The agent does not hand-write how proof runs either: `kibi proof inspect --json` proposes an integration for your test runner (or the command you pass with `--command`) and returns a plan you approve, and applying it writes `.kb/proof/integrations.json` for `kibi prove` to run. A plan that can no longer apply, because the file already exists or the runner configuration changed since planning, is refused as an error and changes nothing. A command integration is judged as one run, so a suite with an unrelated failing test proves nothing: narrow the command to the proof-bearing tests, or have it report results per test.

That is why the health report distinguishes "tested end to end" from "passing", and labels every requirement with its evidence level: proved, tested, asserted or unverified. Green is reserved for requirements whose evidence is current; everything else is shown honestly as waiting, stale, or broken.

## Two Kibi levels: `remember` and `test`

Every project chooses how hard Kibi holds the agent to its recorded requirements ([Kibi level](../reference/cli.md#kibi-level)), recorded in `package.json` (`kibi.level`) or `.kb/setup.json` (`level`):

- **`test` (default)** — Everything `remember` does, plus scenarios, linked tests, and fresh end-to-end proofs. `kibi check` and the commit gate run both the `knowledge` and `verification` rule layers.
- **`remember`** — Requirements, reasons, code links, read/edit hooks, the firm-edit guard, the commit gate, and contradiction checks, with no scenarios, tests, or proofs required. `kibi check` and the commit gate skip verification rules, requirements with `required_evidence: tested` or `proved` are reported by the non-blocking `required-evidence-above-level` rule, writes raising the floor are refused (`LEVEL_DOES_NOT_CHECK_EVIDENCE`), and the MCP server trims its `full` profile to the knowledge tools (omitting `kb_ingest_proof` and `kibi-provable-code`).

Only `kibi init` writes the level (asking interactively, or via `--level remember|test`; changing an existing level non-interactively requires `--change-level`).

## What the checks catch

Once a constraint is encoded — say, the product has exactly three user roles — it becomes part of the deterministic world. An agent cannot quietly invent a fourth role and treat it as established intent: the contradiction or missing authorization is surfaced mechanically. The same layer catches dangling references, incomplete semantics, unsupported invention, and requirements that constrain the same subject in incompatible ways.

The `kb-consistency` rule of `kibi check` goes one step further: it proves the encoded facts are consistent and the stored rules are stratified, and leaves a certificate for each answer that a small separate checker re-checks without running the search that found it. Facts that contradict only together are caught there, and anything the checker cannot compare is reported as unresolved rather than consistent.

Numeric constraints are compared exactly, so "greater than 0" conflicts with "equals 0", and integer values are compared as integers, so "greater than 0" also conflicts with "less than 1". When a requirement still has clauses that are not modeled, the check says the analysis is incomplete instead of reporting no conflict (a plan compiled from new intent does the same: when the intent or a related requirement is prose only, the plan names that requirement for the agent to compare instead of reporting no conflict), and when such a requirement is linked to one that is modeled with strict facts, `kibi check` blocks it until the clauses are modeled against the same subject or the older requirement is superseded. An allow and a deny for the same actor, action and resource contradict, so "coaches can read unassigned requests" and "coaches cannot read unassigned requests" are reported as a pair. Two opposing rules Kibi cannot decide stay unresolved, and when the only missing piece is a `key_arguments` declaration on a predicate, an advisory check names that predicate. A predicate the agent models for a requirement takes the subject key the requirement already constrains, in the argument its schema names `subject` or, for a schema without one such as a permission rule, as the predicate fact's own subject key, so the predicate and the requirement's other facts are checked as one subject; a predicate about another subject is not offered as the requirement's grounding. Scenarios can state the outcome they expect and the facts they assume; one that expects success while assuming values a current requirement forbids, alone or only in combination, is reported and blocks proof, unless an exception requirement that a human approved (`approved_by`) covers it. An exception can be limited to single clauses (`exempts_claims`), so waiving one clause does not waive the others. Conditional requirements are checked the same way: "checkout may happen only when the cart total is positive" (or "must not happen unless") compiles to a typed rule, and a checkout scenario that assumes a zero total is infeasible. A requirement scoped to the EU does not govern a US scenario, and one whose facts carry a validity window only governs scenarios inside it. A success scenario whose feasibility cannot be decided, such as one that assumes a "basket amount" where the rule reads the "cart total", is flagged as unknown rather than passed. A conditional the compiler cannot translate stays an open ontology gap; it is not stored as a note that looks modeled.

Entity bodies keep the reasons that front matter cannot hold. A requirement body carries its statement, a `## Context` section (why, who asked, constraints) and a `## Source` section with the verbatim excerpt; scenarios, tests and observations carry prose that says what they cover and how they were confirmed. Context sections never change a requirement's checked meaning, because `semantic_text` is written explicitly. `kibi check` blocks an entity whose body has no real context, and Kibi never invents one: when the reason was not given the body says so. Entities from before this rule are tagged `review:context-missing` by the schema 8 migration and counted in an advisory diagnostic instead of blocking; the migration records them, and the tag does nothing on any other entity, so the way past the check is real context.

A requirement can also record what it rests on (`rests_on`): each assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Search and the hooks show it beside the requirement. A requirement that supersedes others keeps what they rested on, their `rests_on` and the stopgap sentences of their recorded reasons. A write that sets its own `rests_on` and leaves one out gets it back, with a note naming it, unless `origin.ref` quotes the person saying it no longer holds, so a replaced decision does not quietly lose the condition it depended on. A current requirement that supersedes a closed one also shows, in search, query and the hooks, what the closed one rested on that it does not hold. A reason that reads like a stopgap, written with nothing in `rests_on`, gets a note that the assumption belongs there. A statement that leaves something out of its rule ("left untouched", "except", "apart from"), written with a `rests_on` that holds nothing the person said about it, gets a required next step asking for their reason for leaving it out, in their words.

A requirement's reason also outlives the requirement that stated it. A requirement that supersedes another carries the reason the earlier one recorded, in its own `why`, or drops it with `dropsReason`, the person's words that `origin.ref` also quotes; `kb_upsert` and `kb_record` refuse a replacement that does neither and return the call that carries the reason. Search and `kb_query` show those earlier reasons beside the current requirement, and say "reason not recorded" for one that records none. A hook that shows a firm requirement with no recorded reason asks the agent to record the person's reason, if they gave one.

Replacing a requirement is two calls to `kibi supersede`. The first returns a plan and writes nothing: the new requirement, the old one closed, every implementing symbol, scenario and test moved to the new one, the tests to prove again, and each source line that tags the old requirement (Kibi never edits your source files). The second call sends the plan's hash and writes everything or nothing; a stale hash writes nothing.

Every entity can also say who wrote it (`origin`: a human, an agent, a migration or an import) and who approved it. Kibi cannot check that a person really approved something, so it does not try. Advisory checks list exceptions that nobody approved, exception approvals only an agent recorded, and agent-written requirements no one has reviewed.

Requirements and ADRs can also say how firmly they were decided (`firmness`): `firm` for a rule a human stated, `default` for a delegated or agent choice, and `exploratory` for a guess. When nothing is said, a decision an agent wrote is `default` and any other (written by a person, imported from their documents, or carried over from an older KB) is `firm`; bootstrap marks the rules it imports as `firm` with a reference to the passage. Search and query show it, so a later agent knows whether it may change the decision on evidence or must ask first. `kibi check` blocks a firm decision that names no human words it rests on (`origin.ref`, or `approval_ref` on a requirement), a decision that is not firm superseding a firm one, a firm decision whose title, statement or ADR body changed since the last commit without new human words (`kb_upsert` refuses such a write up front), and a current requirement or ADR that supersedes another without a `## Why this changed` section naming the evidence. Kibi checks that a firm decision has a reference, not that the reference is genuine. A requirement is replaced through `supersedes`, or, when its behavior is gone and nothing replaces it, retired: `status: retired` with a `retired_reason`. A retired requirement no longer governs search, hooks or checks, and `kibi check` blocks a current fact, scenario or test that only a retired requirement still owns. A `closed` requirement is done and still governs. Supersede edges recorded before these rules are acknowledged once by the schema 9 and 10 migrations instead of blocking; Kibi never writes a reason for them, and a new supersede on the same decision still has to explain itself.

Code that implements a current firm requirement is guarded too. Reading or searching linked code (including shell reads such as `cat`, `sed -n`, `head`, `tail`, `grep -n`, and `rg`) surfaces compact requirement rows on every supported host. Before an agent edits firm code, the host plugins prompt you (Claude Code and Antigravity), tell the agent to ask you first (Cursor and ZCode), stop the first attempt once (Codex and OpenCode v1 and 2.x), or warn right after the edit (Mistral Vibe and Pi). The commit gate does not rely on that: `kibi check --staged` refuses a change inside such code (`firm_edit_unreviewed`) until the agent records its verdict for each edited symbol with `kb_review_firm_edit` (CLI `kibi review-firm-edit`). The finding names the verdicts Kibi accepts for each symbol, and a review refused over its verdict or a missing question comes back with the review to send instead, or says that Kibi has none to send. A `keeps` receipt, bound to the requirement's statement and the symbol's code, says the change still does what the rule says and clears the gate; a `changes` receipt keeps the change blocked until the requirement is superseded with your words. A receipt is the agent's judgment, not your approval, and `kibi signoff` lists each one as such so you can check it.

Two settings are yours alone: the project's Kibi level (`kibi.level` in `package.json`, or `level` in `.kb/setup.json`) and how much evidence a requirement must reach (its `required_evidence` floor). When an agent changes the level or lowers a floor, the host plugins put it to you the same way: Claude Code and Antigravity show a permission prompt, Cursor and ZCode tell the agent to ask you first, OpenCode stops the change once, and Codex, Vibe and Pi tell the agent afterwards to ask you and undo it unless you agree. `kibi signoff` lists both under "Decisions only you make".

Code that no symbol links to a requirement yet is not treated as ungoverned. Before such a file is edited, and in a `kb_check` scoped to it, Kibi names the current requirements whose titles share the file's path words, so an agent changing `coach-dashboard.html` is pointed at "The coach inbox must list the analysis requests assigned to the coach." even though nothing in the page is linked to it yet. Recording the behavior a change adds (a requirement, a scenario and an implements link) is part of finishing that change, and Kibi tells the agent so: it records it without asking and asks only when the change conflicts with a recorded rule.

Linked code is not proven code either. Kibi's checks compare links, coverage and facts, never the code with what a requirement says, so after an edit `kb_check` quotes the statement and firmness of every requirement the changed code implements and reports "no structural violations" rather than "no violations". If the change no longer does what a quoted requirement says, the agent has a conflict with a recorded rule to put to you, not a passing check.

Prolog verifies the knowledge that was encoded. It does not decide whether the original intent was correct — that stays with you. Ambiguity and ontology gaps stay explicitly visible rather than silently resolved.

## Knowledge that follows your branch

The model lives in your repository under `.kb/`, and each Git branch carries its own snapshot. Feature work gets its own isolated project state; switching branches switches context with it. Kibi compiles each branch's snapshot from that branch's own files and never copies another branch's; a branch created without Kibi's Git hooks starts uncompiled, and `kibi status`, `kibi check` and `kibi doctor` (and `kb_status` and `kb_check` over MCP) say so once and point at `kibi sync`. Because the model is reviewed and committed like code, its history is your project's history. Outside a Git repository, Kibi still works on a single local store (without Git hooks or the commit gate) and carries that store onto the new branch automatically once you run `git init` and `kibi init` ([working without Git](../reference/errors.md#working-without-git-no_git_repository-git_required)).

## Knowledge from the repositories you depend on

A project can read the KB of another repository it builds on, such as a library or a service it calls. List the repository and a tag, branch or commit in `.kb/dependencies.json`, and `kibi deps lock` pins it to a commit in `.kb/dependencies.lock.json`, which you commit. Reads named with `kb` (MCP) or `--kb` (CLI) are answered from that repository's own KB at the pinned commit. It is a read-only copy kept in a shared cache outside your repository, it never mixes with your KB or slows your own checks, and the other repository can stay on an older KB schema until it chooses to upgrade. The [CLI reference](../reference/cli.md#kibi-deps-lockfetchstatus) has the file format.

## Go deeper

- [The proof ladder](proof-ladder.md) — the stages from stated intent to a tested requirement, the evidence levels, and knowledge-base certificates.
- [Architecture](../reference/architecture.md) — storage, branch isolation, and data flow.
- [Inference rules](../reference/inference-rules.md) — the deterministic checks themselves.
