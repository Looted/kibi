---
id: kibi-usage
name: Kibi Usage
description: "Load before changing code in a repository that has a `.kb/` folder or `kb_*` tools, and whenever a Kibi hook, check or write result leaves you unsure what to do next. Covers the change arc over MCP or the trusted local CLI: find the requirement that governs the code, edit, record a stated rule with kb_record, run the linked tests and the changed-files check, finish without asking, commit with the `.kb` files and Git-stages them yourself, plus partial-completion repair. Also use for knowledge base quality work: cleaning up or auditing a KB, clearing kibi check review findings (broad_requirement_review, multi_requirement_symbol_review, coarse_anchor_only_review, entity-context-missing), splitting a requirement that covers several behaviors, choosing which function owns a behavior, writing why a requirement exists, and retiring knowledge whose behavior is gone."
version: 3.3.3
kibiCompatibility: ">=1.0.0"
tags:
  - kibi
  - mcp
  - cli
  - source-first
  - branching
  - traceability
  - recovery
resources:
  - resources/interfaces.md
  - resources/hook-snippets.md
  - resources/recording.md
  - resources/results-and-recovery.md
  - resources/second-agent-edits.md
  - resources/domain-subjects.md
  - resources/quantified-claims.md
  - resources/predicate-ontology.md
  - resources/requirement-size.md
  - resources/operation-access.md
  - resources/branch-lifecycle.md
  - resources/source-authoring.md
  - resources/relationship-directions.md
  - resources/fact-lanes.md
  - resources/workflows.md
  - resources/proof-first.md
  - resources/proof.md
  - resources/prolog-proofs.md
  - resources/ui-requirements.md
  - resources/logic-ir.md
  - resources/kb-improvement.md
  - resources/kb-quality.md
  - resources/operation-fields.md
---
# Kibi Usage

Kibi records what the code must do and why. These steps expand the brief
every Kibi surface opens with. Ask the person only for a decision: a
request that would make a recorded rule false or defeat its why, a choice
between behaviours, or wording of a rule that says more or less than theirs. Do the steps a
Kibi result lists without asking, then report them.

## Interface Selection

Use the `kb_*` MCP tools when visible (hosts may prefix them, such as
`kibi_kb_search`); otherwise the trusted project-local CLI, which takes the
same object:
`printf '%s\n' '{"query":"checkout"}' | npx --no-install kibi search --input -`.
If neither is available, stop and name the missing capability; never use a
global or installing runner. Elsewhere, pass `workspaceRoot`. Shapes agents
guess wrong (more in `resources/interfaces.md`, `operation-access.md`):

- `kb_search {"query"}`; `kb_query {"id"}` or `{"sourceFile"}`
- `kb_record {"statement", "why", "restsOn", "saidBy", "quote", "code": [{"file", "symbol"}]}`:
  `symbol` is the exported or top-level declaration holding the behaviour
- `kb_review_firm_edit {"reviews": [{"requirementId", "sourceFile", "symbol", "verdict", "note", "statementVersion"}]}`
  for the symbols the hook or finding names

## 1. Search for prior intent

Before changing behaviour, `kb_search` the question, then `kb_query({id})`
the governing requirement; if the answer is weak, add the file in
`sourceLocations`. The rule is in `data.answer.governing[]` (`id`,
`statement`, `why.text`, `restsOn`): read those fields whole, never a slice
of the result. If `data.truncated` and no
returned rule covers the task's own terms, search again with them
(`results-and-recovery.md`). A governing rule that shows `restsOn` and a task
that touches that condition: raise it before changing code, unless the
person's message changes that rule. Answer a "why"
question from its recorded `why`, or say none is; never supply one. A file without linked symbols can be governed.

## 2. Edit

Hook snippets (`resources/hook-snippets.md`) name the requirements a file
implements, what they keep true, and their tests. Their rows are the
rules of the code in view, not of the task: a rule governs only if its
statement covers the request; name what differs when you ask. A request that
would make a recorded rule false or defeat its why is a question, not a task:
name the rule and ask. A change its why allows past what the person said or
its test checks is a task: make it, correct the record. Load `kibi-decisions` when a request conflicts with a rule.

## 3. Record

Recording what a change adds is part of it, in the same turn, without
asking. Record a rule with one `kb_record` (CLI: `kibi record --input -`):
`statement` (one `must` sentence), `why` (the giver's reason, else "Reason
not stated"), `saidBy` (`user`, `maintainer`, `agent`), their `quote`, the
`code`, and an existing `test`. When they make a rule conditional ("for
now", "until ...", "since ..."), `restsOn` on this same call holds the
condition itself, what must stay true for the rule to hold, in their words
("every customer has under 200 records"), never the cue words and never only
a side fact. Their words approve it: confirm your
wording only if it says more, less or other than theirs. The result has the gate's
verdict (`commitAllowed`, findings with `blocks`), the steps left
(`nextActions`) and what only the person settles (`approvalsNeeded`). Send
each next action's `input` as returned, in order; never rebuild it from
`kb_model` output; call `kb_model` only
when `nextActions` lists it as `required`. A changed rule has its recipe in `kibi-decisions`.
After two refusals of a write, read `recording.md` "After kb_record". Facts,
decisions and proof contracts go through `kb_upsert`, endpoints before links. On
`committed_with_repairs` run the repairs; never resend. Never edit `.kb/`
by hand.

## 4. Check

Before your final message, run the tests linked to the code you changed
(the snippet's "Covered by" lines or the TEST ids `kb_check` names) and
update any that pin the old behaviour. Then run `kb_check` with
`changed: true` and `sourceFiles` (CLI: `kibi check --changed <files>`) after
your last write (`kb_check` with `rules` is a probe, not the closing check).
Fix every blocking finding on what you wrote, including ones your own write
introduced, and re-run until `commitAllowed` is true. Say if tests could
not run.
At level `remember` (`kb_status`) Kibi asks for no scenarios or proofs; at
`test`, follow `nextActions` (`resources/proof-first.md`).

Check your own work the way a user's setup would run it:

- Run what Kibi prints: after a write, `kb_check`; send back each corrected
  or retry input as printed; execute each command you tell the person to run.
- Test both sides of a rule's condition, written from the rule before the code.
- A new route, tool or mode inherits its siblings' rules: `kb_search` the
  subject and grep the lists that name them.
- Vary fixtures: a file name that differs from the id, Kibi in a subfolder,
  absolute and backslash paths, deletions, no locale.

## 5. Commit

Kibi writes `.kb` files but never Git-stages or commits
them, so stage them with the code (`git add .kb`). When
`kibi check --staged` or the pre-commit hook refuses, load
`kibi-commit-review`.

## Resources

Read one with `kb_skills` (`action: "read"`, `id: "kibi-usage"`,
`resource: "resources/<name>"`) or from `resources/` beside this file:

- Modeling a claim: `domain-subjects.md`, `quantified-claims.md`,
  `predicate-ontology.md`, `fact-lanes.md`, `logic-ir.md`
- Someone else's KB: `second-agent-edits.md`, `source-authoring.md`
- Size, owners, cleanup: `requirement-size.md`, `kb-quality.md`,
  `kb-improvement.md`
- Results, recovery, branches: `results-and-recovery.md`,
  `branch-lifecycle.md`
- Proof: `proof-first.md`, then `proof.md`, `prolog-proofs.md`; UI:
  `ui-requirements.md`
- Fields and recipes: `operation-fields.md` (large; search it),
  `workflows.md`, `relationship-directions.md`
