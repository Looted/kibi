---
name: kibi-decisions
description: "Use when the person states a rule or decision (must, never, always, from now on, we decided), when a Kibi hook asks to confirm or warns about an edit to code that implements a firm requirement or about a change of the Kibi level or a lowered evidence floor, when the Stop hook says source files changed but nothing was recorded, when kb_check quotes requirement_statement_unverified, or when a request conflicts with a recorded requirement or ADR. Covers reading firmness and origin, recording a person's rule as firm with origin.ref, superseding with a Why this changed section, the kb_compile_intent unresolved/reviewCandidates/conflictReviews loop, asking before overriding a firm rule, putting decisions to the person as one numbered kibi signoff --questions view, and getting a batch of statement changes, splits, reasons or retirements approved during a knowledge base cleanup."
license: AGPL-3.0-or-later
metadata:
  displayName: kibi-decisions
  id: kibi-decisions
  version: 1.17.7
  kibiCompatibility: ">=1.0.0"
  tags:
    - kibi
    - decisions
    - firmness
    - source-first
    - agent-guidance
  resources:
    - resources/decision-records.md
    - resources/signoff-views.md
---
## Goal

Keep the people's rules theirs. A recorded requirement or ADR says how firmly
it was decided; follow it, record new rules when they are stated, and put any
conflict with a rule to the person instead of coding around it. Put each
decision to the person at the end of the work, before the pull request, and
carry on meanwhile with the option you recommend, recorded as an assumption;
never stop the work to wait for an answer.

## Interface Selection

Use the visible approved MCP tools or the trusted project-local CLI as equal
peer interfaces (CLI JSON: `printf '%s\n' '{"query":"..."}' | npx --no-install
kibi search --input -`). Exact routes are in
`kibi-usage/resources/operation-access.md`. If neither is available, stop and
name the missing capability. Never read or edit `.kb/` files directly.

## When this applies

- The person states a rule: "must", "never", "always", "from now on", "only
  admins may", "we decided X because Y". The prompt hook may have noted it
  ("this request reads as a rule or decision").
- A hook warns that an edit changes code that implements a firm requirement.
  No host prompts the person for it; unless the edit keeps the rule, make the
  change you recommend and record it as an assumption
  (`kb_review_firm_edit`): the person settles it before the pull request, and
  it is rolled back if they decline. `kibi check --staged` blocks the commit
  until each edited symbol has a current keeps receipt or an open
  assumption.
- A hook warns that a change moves the Kibi level or lowers a requirement's
  `required_evidence`. That is the person's decision and no host asks them
  while you work: carry on, and put it to them at the end with
  `kibi signoff --questions`. `kibi check --staged` blocks the commit
  (`decision_unapproved`) until their answer is recorded, or warns where you
  recorded your recommendation as an assumption; see "A change only the
  person decides" below.
- The Stop hook says the session changed source files and recorded nothing.
- `kb_check` reports `requirement_statement_unverified`, quoting a requirement
  the changed code implements, and the code no longer does what it says.
- `kibi check --staged` reports `firm_edit_unreviewed` or
  `firm_edit_breaks_rule`: the commit changes code of a firm requirement.
- The code you read already says something other than a firm requirement, or
  a check, search or hook says one is in doubt (`firm-requirement-contradicted`).
- A request contradicts a requirement or ADR you found.

## Read the rule first

1. `kb_search` the topic (or `sourceLocations` for the file you are changing),
   then `kb_query({id})` each governing requirement or ADR. Add
   `includeBody: true` to read its prose and context. In a search result the
   rules are `data.answer.governing[]` (`id`, `statement`, `why.text`,
   `restsOn`, `firmness`): read every field whole, never a slice of the
   result. When `data.truncated` is true and no rule returned covers the
   task's own terms, search again with them (or raise `limit`, pass
   `offset`) before concluding no rule governs.
2. Read `firmness` (always shown, even when inferred) and `origin`:
   - `firm`: a person set it. Follow it; changing it is the person's call.
     A decision with no `firmness` reads as `firm` unless `origin.kind` is
     `agent`.
   - `default`: delegated or an agent's pick. Follow it; supersede it only on
     evidence (a failing test, a measured cost, a constraint it missed).
   - `exploratory`: a flagged guess; revisit it when you touch the area.
3. Compare the request with the statement. A request is not evidence against
   a rule. A rule that shows `restsOn` (what it was recorded on, such as "for
   now ...") and a request that touches that condition: say so to the person
   before changing code, unless their message is the one changing that rule
   (it states the new rule): that message is the decision, so supersede and
   quote their reason; do not ask again. Hook rows are the rules of the code in view, not of
   the task: a rule governs the request only if its statement covers the
   behaviour asked for; when you ask about one that differs, name what
   differs.
4. For each subject the request is about, `kb_query
   {"factKind":"subject","subjectKey":"<key>"}` lists every current
   requirement on it, prose ones included. Read them all: one that forbids or
   restricts what the request describes is a conflict even when no check
   reports it.
5. At level `test`, when the request adds a `must` requirement, write its success scenario
   on the same subjects (`must-positive-scenario`). A `scenario-feasibility`
   refusal of that scenario names the recorded rule it conflicts with: do
   what you recommend, record it as an assumption, and put which one holds to
   the person at the end.
6. When `related-requirement-unmodeled` reports a pair you cannot model,
   compare the two statements and record a `pair_reviews` verdict. An
   `interacts` verdict's `resolved_by` must name something other than the
   two requirements. On a `must` or firm requirement, or on a requirement an
   agent wrote, show the verdict to the person at the end of the work; set
   `origin.approved_by` only after they confirm it, and treat a conflict as a
   rule change only they decide: carry on with what you recommend, recorded
   as an assumption.

## Decide

- **Request conflicts with a recorded rule (any firmness):** the request would
  make the rule's statement false or defeat its why. A rule holds what the
  person said or its test checks, no more: a change its why allows that only
  goes past words nobody said (a list the person left open, an operation its
  test does not cover) is a task; make it and correct the record's wording.
  Touching the same code is not a conflict; when you cannot tell, treat it as
  their decision. Do what you recommend, record it as an assumption, and
  carry on: for a firm rule, `kb_review_firm_edit` verdict `changes` with
  `side: "make_change"`, `conflictQuestion` and your recommendation as `note`
  on the edited symbols, or `kibi signoff --assume -` (kind `supersede`,
  `side` and the `proposedStatement`) where you left the code. Do not
  supersede the rule until the person says to change it. At the end, name the
  rule (id and what it requires) and ask whether to change it. A message in
  which they say they are changing it is that decision: supersede, do not ask
  again.
- **Edit confirmation declined by the person:** the requirement stands. Say
  which rule blocked it and ask how to proceed; never reach the same change
  another way (another tool, a shell write, another file).
- **Nobody could answer the confirmation, or the commit gate reports
  `firm_edit_unreviewed`:** read the changed code against the rule's whole
  statement, which the hook or finding shows with its version. `keeps` means
  the code after the edit does everything the statement says, not only that
  your edit left the rule's code alone. If it does, send
  `{"reviews": [{"requirementId", "sourceFile", "symbol", "verdict": "keeps", "note", "statementVersion"}]}`
  for each symbol the hook or finding names, with a one-line note on why and
  the version shown beside the statement, to
  `kb_review_firm_edit` (without MCP, pipe it to
  `kibi review-firm-edit --input -`); stage the receipt under
  `.kb/firm-edit-reviews/` when you commit. The reviews to fill are in
  `evidence.reviewInput` of the finding in `kb_check` / `kibi check --staged
  --format json`; copy them from there, not from the `suggestion` text. The
  result of the review already holds the changed check on the reviewed files,
  so do not run another check right after it. A `keeps` receipt recorded after
  the Claude Code question lets the retry of that edit through in the same
  session; a later session is asked again. Record it again after a later
  edit, because a receipt stops matching once the code changes. When the
  file also has unstaged edits, add `"staged": true` to review the staged
  code. A `keeps` review without the current version is refused with the
  statement to read. If your edit makes part of the statement false, record
  `changes`. When you recommend keeping the edit, add `side: "make_change"`
  and `conflictQuestion` naming the part, which records it as an assumption:
  the commit check warns, and no pull request opens until the person answers.
  Without the assumption the commit stays blocked (`firm_edit_breaks_rule`);
  if you do not recommend the edit, undo it. A receipt is your own judgment:
  record it without asking the person to approve it; `kibi signoff` shows it
  as yours. Before you pick a verdict, read what Kibi accepts now: the
  finding names it for each symbol, and `kb_check` returns it as
  `firmEditReviewVerdicts` (`allowedVerdicts` and `why`). Code that got its
  behaviour before the rule was recorded takes no `keeps` once your edit
  changes lines the statement speaks about; code nothing sets against the rule
  takes no `assumption`. `holds` needs a recorded contradiction or assumption,
  so record `contradicted` first. A refused review carries the call to send
  instead: fill each `<placeholder>`, never with words only the person can
  give.
- **The code already contradicts a firm rule:** the record may be stale (a
  later change replaced it on purpose; look for a changeset, changelog entry,
  test or commit saying why) or the code drifted, and only the person can say
  which. Never cite the rule as support for a request, and never change the
  code to match it. Record `contradicted` with `kb_review_firm_edit` (note:
  what in the code says otherwise; `conflictQuestion`: your question for the
  person; send `statementVersion`), then name both sides to the person and
  ask which holds. `kibi signoff` and the end of the turn put a recorded
  question to them. The rule is then in doubt:
  `kb_search` and the hooks say so, `keeps` is refused, no pair review
  settles it, and `firm-requirement-contradicted` blocks the commit. If the
  code holds, supersede the rule citing their words; if the rule holds,
  record `holds` with their words in `requestQuote`, then make the code do
  what it says. When the edit note says the code's history predates the rule
  (a commit made the behaviour before the rule was recorded), the request that
  prompted the edit is not their answer: ask them naming that commit, then
  record `holds` with `conflictQuestion` (your exact question, naming the
  commit) and `requestQuote` (their reply to it).
- **Edit confirmation allowed:** if the change still keeps the rule, carry on.
  If it changes what the rule says, update the rule in this same change, citing
  the person's words. Clicking allow is not a stated rule: when their request
  did not state the new behavior, ask them to say it before rewriting the rule.
- **The person states a new rule:** record it with `kb_record` (CLI:
  `kibi record --input -`) in the same turn as the change, without asking
  whether to: `statement`, `why`, `saidBy: "user"` (or `"maintainer"`),
  `quote` with their words, and the `code` that enforces it. When their
  words make the rule depend on a condition ("for now", "until ...", "since
  nobody ...", "simplest thing for the moment"), add it to `restsOn` in that
  same call. Those phrases only help you spot a condition; `restsOn` holds
  the condition itself, what must stay true for the rule to hold, in their
  words and one entry per condition (for "keep the sync batch at 50 rows for
  now, since every customer has under 200 records", write "every customer
  has under 200 records", not "for now"). Never put it only in `why` or in
  a side fact. That one call
  writes a firm requirement with their words as `origin.ref`, their reason
  as its `why`, and the `implements` links. Their words are their sign-off:
  do not ask them to confirm your statement unless it says more, less or
  something else than they said. When they said why, put their reason in
  `why`, in their words; when they gave none, write "Reason not stated" and
  never a reason of your own. Use `kb_compile_intent` (not in your tool list: CLI
  `kibi compile-intent --input -`) first when the rule may touch several
  requirements, and `kb_upsert` for anything `kb_record` does not take.
  What follows depends on the project's level (`kb_status`):
  - `remember`: the rule is recorded once the requirement and its code link
    are written and `kb_check` passes. Do not add scenarios, proof contracts
    or evidence floors, and do not ask whether to. Send only the steps
    `nextActions` lists (its subject step; `kb_model` only when it is listed
    with `required: true`, never ahead of the record), each once. Then run
    `kb_check` with `changed: true` and fix every blocking finding on what you
    wrote, including ones your own write introduced (a new `must` requirement
    needs a success scenario that assumes a fact on its subject), re-running
    until `commitAllowed` is true.
  - `test`: send the result's `nextActions` in order (scenario, test,
    proof). A firm rule needs `tested` evidence, so `evidence-floor` fails
    until an end-to-end test proves its scenario; the short path is
    kibi-usage `resources/proof-first.md`. When the change cannot include
    that test, set `required_evidence: asserted`, say in the body that no
    end-to-end test proves the rule yet, and report it as asserted. When
    the rule is a claim a certificate kind checks (allowed values,
    transitions, a pattern, a rule over roles, a config, route or schema
    read), a certificate test proves it instead: see Certificate proof
    kinds in kibi-usage `resources/proof.md`.
- **The person changes a rule:** supersede it (recipe in
  `resources/decision-records.md`, "Supersede a rule"):
  1. `kb_supersede`, or, whenever it is not in your tool list (Kibi level
     `remember`, `core` profile), `npx --no-install kibi supersede --input -`
     (the `printf` call is in that recipe). Give it `from`, a
     fresh `to` id, `statement`, `why` (at least 12 words naming their
     instruction and answering the old reasoning) and `origin` with
     `kind: "human"` and their words in `ref`. It writes nothing and returns
     a plan: moved links, tests to prove again, source lines that tag the old
     id (retag them yourself; Kibi never edits source files).
  2. Read `plan.supersede` (`reviewRequired`, `unresolvedReferences`,
     `openSlots`), then repeat the call with `approvedPlanHash` set to the
     plan's `planHash`. It writes everything or nothing.
  3. Run `kb_check` with `changed: true` and fix every blocking finding on
     what you wrote until `commitAllowed` is true.

  A `kb_upsert` of a firm requirement's title, statement or body without
  `origin.ref` fails with `<ID> is a firm decision, so kb_upsert does not
  change its source in place`; resend with `origin.ref` set to their words,
  never the same payload again. For a wording correction they asked for in
  place, update with a new `origin.ref` to those words instead. The new
  requirement keeps what the old one rested on (`rests_on`) and the write
  names each: keep them unless the person says one no longer holds, then
  send `rests_on` with the ones that still hold (an empty list `[]` clears
  it when they say none of them holds any more), and record their words. When
  the change moves a value the rule is grounded on and the rule already
  records a reason, the note on the write quotes it: ask whether it still
  holds, and record the person's new reason in their words.
- **A value change lists other requirements (`siblings`):** a `kb_upsert` of a
  value fact returns every other current requirement on that quantity, each
  as a warning and a required `nextActions` entry; `statesOldValue` marks a
  claim that still says the old value. Update a `default` or `exploratory`
  sibling in the same change, with the person's words as `origin.ref` and
  their reason, and update the tests that pin the old value. Ask the person
  before touching a `firm` sibling. When their change does not cover a
  sibling, supersede or scope the requirements so they no longer constrain
  one quantity. A fact write refused with `SEMANTIC_CONTRADICTION` names the
  requirements it would make conflict: send the fact and the change to those
  requirements together in one `kb_apply_plan`, or ask which one holds.
- **You only prefer another approach:** a preference is not evidence. Propose
  it; do not supersede.
- **A cleanup needs many decisions** (statements reworded by a split,
  requirements to retire, reasons to add, agent-written requirements to
  approve): a general request such as "clean up the knowledge base" approves
  none of them. Put the specific items to the person in batches they can
  read, new wording marked as new and each reason with its source, and
  record their reply only on the items that batch listed. See Batch
  approvals in `resources/decision-records.md`.

## What needs the person, and what does not

Needs the person: a request that conflicts with a recorded rule; a
substantial change to a firm requirement; a rule you recorded in words that
say more, less or something else than theirs; an exception or waiver; a
firm pair verdict. Each is put to them at the end of the work, before the
pull request.

Does not: recording a rule they stated (their words are the approval);
rewording that keeps a rule's sense; a `keeps` receipt (your judgment,
shown as such); a symbol record, subject, relationship, scenario or test
that `nextActions` or `kb_check` lists; running or adding tests for the
change. Do these, then report them.

When the person gives an approval, record it with the name they gave, else
the repository's configured author (`git config user.name`); never stop to
ask for a name.

## Put decisions to the person in one view

Whenever you ask the person to decide about rules (a change to a recorded
rule, a conflict with one, a rule whose recorded words go beyond theirs),
render every open question as one numbered view instead of scattering them
through the chat:

```
printf '%s\n' '{"questions":[{"title":"Refund approvals","statement":"Refunds above 500 EUR need a finance approval.","quote":"from now on refunds above 500 EUR must be approved by finance","firmness":"firm","governs":["src/refunds/approve.ts"],"question":"Record this as a firm rule?"}]}' | npx --no-install kibi signoff --questions -
```

Put the printed Markdown in your reply unchanged (or, when your replies go
through a messaging tool, in that tool's message, with
`.kb/briefs/signoff/latest.html` attached or published when it can carry a
page), at the end of the work: record each choice you made meanwhile as an
assumption and carry on. In the OpenCode terminal use `--format md` so the fenced
block renders as a card. Set `id` when a question would change a recorded
requirement and `conflictsWith` to the recorded rules it conflicts with: the
view quotes their current text from the knowledge base, so never retype it.
When the person answers by number, fill each question's `answer` and render
again until none is open, then record each rule with their words in
`origin.ref`. Fields and outputs: `resources/signoff-views.md`.

Never invent words for `origin.ref`, never set `approved_by` yourself, and
mark your own picks `default` and guesses `exploratory`. Once the person has
answered, recording their answer (their name in `approved_by` or a
`*_waiver_approved_by` field, their words in `origin.ref` or `approval_ref`)
is yours to do: put it on the branch of the change it approves and push it to
that pull request, never to a separate one. Ask before you open or merge the
pull request, so the answer lands in it. Payload shapes,
refusal messages and the `kb_compile_intent` review loop are in
`resources/decision-records.md`.

## A change only the person decides

Moving the Kibi level (`kibi.level` in `package.json`, `level` in
`.kb/setup.json`) and lowering a requirement's `required_evidence` are the
person's decisions. Every host's hook only warns you when you make one, and
asks nobody, so an unattended session keeps running. Do not make one to
clear a finding, and never undo it and make it again another way: the commit
gate sees the change either way.

`kibi check --staged` blocks the commit (`decision_unapproved`) until an
approval of that exact change is staged or committed. To carry on, make the
change you recommend and record it as an assumption, then stage its file:

```
printf '%s\n' '{"assumptions":[{"kind":"evidence","requirementId":"REQ-refunds","from":"tested","to":"asserted","question":"May REQ-refunds need only asserted evidence?","recommendation":"Yes: no end-to-end test can run yet","rollback":[]}]}' | npx --no-install kibi signoff --assume -
```

For a level change send `{"kind":"level","from":"test","to":"remember",...}`.
The commit check then warns for that exact change, and no pull request opens
until the person answers. A firm rule you would supersede or restate without
their words takes `{"kind":"supersede","requirementId","proposedStatement",
"side":"keep_code"|"make_change","question","recommendation"}`; the rule
itself stays as it is. At the end of the
work, put the change to the person (it is listed under "Decisions only you
make" in `kibi signoff`, with who approved it or that it is waiting). When
they approve, record their answer with the words they used, and stage the
file it writes:

```
printf '%s\n' '{"approvals":[{"kind":"evidence","requirementId":"REQ-refunds","from":"tested","to":"asserted","approvedBy":"<their name>","ref":"<their words, quoted>"}]}' | npx --no-install kibi signoff --approve -
```

For a level change send `{"kind":"level","from":"test","to":"remember",...}`.
The finding prints this input with `from` and `to` filled in. Never write
`approvedBy` or `ref` yourself: the command refuses an empty one, and an
approval that does not quote the person is not one. If they decline, revert
the change.

## Typed results

Parse `kibiProtocol`, `status`, diagnostics and typed `nextActions`. A
refused write (`Entity validation failed: <ID> is a firm decision ...`)
wrote nothing: do not retry it with the same payload. With the person's
words, supersede or cite them; without them, record the statement you would
write as a `supersede` assumption and carry on. On `committed_with_repairs` the write stands: run the repair
actions and never resend the original. Kibi authors tracked files but never
Git-stages or commits them.

Validation is not completion:

- When your answer asks about a conflict, `kb_query` the rule by id and make
  the conflict the verdict of your answer: the rule's id and what it
  requires, in the answer format the request asked for, then your question.
  A questions view never replaces that verdict.
- Keep the actual target ids and intended edges of a recorded rule or an
  applied `kb_compile_intent` plan. Each write reports what it wrote and its
  `nextActions`, so no read-back is needed; a dry run, like `kb_model`
  output, records nothing. Never resend a write that already committed.
- After you apply a plan, the new requirement is firm with `origin.ref`
  quoting the person. Leave compatible recorded rules unchanged.
- Rerun `kb_check` after each fix until it reports nothing about the new
  requirement, and only then report the work as done.

## Report

End with `kb_check` with `changed: true` (a close-out reminder after
`kb_review_firm_edit` or `kb_record` needs only that same check, not a
second one), fix every blocking finding on what you wrote until
`commitAllowed` is true (`kb_check` with `rules` is a probe, not the closing
check), and say:

- which rules you followed, asked about, recorded or changed (ids, firmness,
  evidence level);
- under "Decisions I changed", each supersede and its evidence;
- each open assumption with its question, and any other question waiting on
  the person;
- or, when the session made no decision, one line saying so.
