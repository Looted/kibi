# Decision records

Reference for `kibi-decisions`: what the hooks say, the payloads that record
or change a rule, what Kibi refuses, and the `kb_compile_intent` review loop.

## What the hooks say

| Hook | Text you see | What it means |
| --- | --- | --- |
| Prompt submit | `Kibi: this request reads as a rule or decision (it says "<phrase>").` | The phrase matched words such as "must", "never", "always", "from now on", "has to". It only asks whether there is something to record; check with `kb_search`. |
| Before an edit (Claude Code) | A permission prompt: `Kibi: this edit changes <symbol>, which implements a firm requirement recorded in the knowledge base: <ID>: <title>. Allow it if ...` | The person decides. You are also told: if the edit was declined or could not be confirmed, the requirement stands; if allowed and the change alters what the requirement says, update the requirement with `kb_upsert` in this change. |
| Before an edit (Codex, Cursor, ZCode) | `Kibi: this edit changes <where>, which implements a firm requirement, a rule the person set: ...` | The host cannot prompt the person, so you must: unless the edit keeps the rule, ask before making it and name the rule. |
| After the first source edit (prompt read as a rule) | `Kibi: the request said "<phrase>" and this session now changes source files. Record that rule in this change with one kb_upsert call; fill in this template:` followed by a `kb_upsert` payload | Fill in the requirement (one shall or must sentence, then the `## Context` and `## Source` sections of the body, the person's words as `origin.ref`, the file and function you changed as `implementedBy`) and send it with this change; kb_check then asks for a scenario and a test. Given once per session, and not after a `kb_upsert` write. |
| Stop | `Kibi: the person's request said "<phrase>", this session changed source files, and nothing was recorded in the knowledge base.` (or, with no rule-like request, `Kibi: this session changed source files and recorded nothing in the knowledge base.`) | Record the rule behind the phrase (or the decision the person stated) with `kb_upsert` as a requirement linked to its code before reporting the work done, or say in the final report why the phrase is not a rule. Asked once per session. |

The firm-edit prompt covers current requirements whose effective firmness is
`firm` and that the edited symbol (or, for a whole-file write, any symbol of
the file) implements. Superseded and retired requirements never ask. An
operator can turn the prompt off with `KIBI_CONFIRM_FIRM_EDITS=0`; that does
not make a firm rule negotiable.

`kb_check` with `sourceFiles` and `includeImpactDiagnostics: true` reports
`requirement_statement_unverified` (warning) for each current requirement a
changed behavioral symbol implements, quoting its statement and firmness.
Kibi never compares code with prose: you do. A change that no longer does what
the quote says is a conflict with a recorded rule.

## Effective firmness

| `firmness` | `origin.kind` | Effective |
| --- | --- | --- |
| `firm`, `default` or `exploratory` | any | as written |
| absent | `agent` | `default` |
| absent | `human`, `import`, `migration`, or no origin | `firm` |

`kb_search` answers and `kb_query` rows show the effective value. Hook
snippets label firm decisions `[firm: ask before changing]` and exploratory
ones `[exploratory]`; an unlabeled decision is `default`.

## Record a rule the person stated

Discover first (`kb_search`, `kb_query`). If a current requirement already
says it, link to it instead of restating it. Otherwise write the scenario
first, then the requirement (the requirement's write sends `specified_by`):

```json
{"type":"req","id":"REQ-billing-refund-approval","properties":{"title":"Refunds above 500 EUR need a finance approval","status":"open","priority":"must","firmness":"firm","required_evidence":"asserted","origin":{"kind":"agent","ref":"session request: \"from now on refunds above 500 EUR must be approved by finance\""}},"relationships":[{"type":"specified_by","from":"REQ-billing-refund-approval","to":"SCEN-billing-refund-approval"}],"document":{"body":"Refunds above 500 EUR need a finance approval.\n\n## Context\n\nThe person asked for this rule while changing the refund flow; reason not stated. No end-to-end test proves it yet.\n\n## Source\n\n> from now on refunds above 500 EUR must be approved by finance\n\nSession request."}}
```

Then link the enforcing symbol with `implements` (and its test with
`covered_by`). Preview with `dryRun: true` when unsure; a passing dry run is
validation, not the write.

- `origin.ref` is where the words are and the words themselves: a ticket URL,
  a document path with line, or the session request quoted. Kibi checks that a
  reference exists, not that it is genuine, so never write words nobody said.
- `kb_upsert` records `origin.kind: agent` when you omit `origin`; the explicit
  `firmness: firm` is what makes the rule the person's. Leave
  `origin.approved_by` to the person.
- A rule from a document, test or ticket a person wrote is `firm` too, with
  `origin.ref` to that source.
- `required_evidence: asserted` keeps an untested firm rule from failing
  the `evidence-floor` check while it is recorded. Drop it (the floor goes
  back to `tested`) once an end-to-end test with a proof contract and a
  passing `kibi prove` receipt covers the rule's scenario; never set it below
  `asserted` on a firm rule. A rule that a certificate kind checks (allowed
  values, transitions, a pattern, a rule over roles, a config, route or
  schema read) can instead be proved by a certificate test; see Certificate
  proof kinds in kibi-usage `resources/proof.md`.
- Your own choice is `default`; a guess is `exploratory`. Write the value
  explicitly whenever you record a decision.
- For strict modeling (claim keys, predicate facts) follow the `kibi-usage`
  resource `resources/second-agent-edits.md`, recipe 1.

## Supersede a rule

Only when the person said to change that rule (firm), or on evidence (default).
This recipe ran against a scratch knowledge base (`kibi init`, then each call
through `kibi record|upsert|check --input -`); the old rule is
`REQ-invitation-daily-cap-25`, the new one is `REQ-invitation-daily-cap-50`.

1. One `kb_upsert` creates the new requirement (a fresh id) with the
   `supersedes` link (new -> old), the section that says why, and their words
   as `origin.ref`. Do not start with `kb_record`: it writes the new
   requirement as a firm decision, and a later `kb_upsert` that adds the link
   and `## Why this changed` changes that firm source and is refused unless
   it cites new words. Leave `semantic_inventory` out (Kibi derives it from
   the prose; its subject step comes back in `nextActions`):

   ```json
   {"type":"req","id":"REQ-invitation-daily-cap-50","properties":{"title":"The invitation daily cap must be 50 per inviting user","status":"open","firmness":"firm","origin":{"kind":"human","ref":"raise the daily invite cap to 50, launch week showed 25 is too low"}},"why":"Organizers hit 25 during the launch week","relationships":[{"type":"supersedes","from":"REQ-invitation-daily-cap-50","to":"REQ-invitation-daily-cap-25"}],"document":{"body":"The invitation daily cap must be 50 per inviting user.\n\n## Context\n\nOrganizers hit 25 during the launch week.\n\n## Why this changed\n\nThe person asked to raise the cap from 25 to 50 per inviting user because the launch week showed that 25 was too low for organizers.\n\n## Source\n\n> raise the daily invite cap to 50, launch week showed 25 is too low\n"}}
   ```

   `## Why this changed` needs at least 12 words naming their instruction and
   answering the old reasoning. Link the code that now enforces it with a
   `kb_upsert` of its symbol (`implements`, symbol -> requirement). The
   write's warnings say which assumptions of the old rule the new one keeps
   (`rests_on`). Editing an existing firm requirement without `origin.ref`
   fails with `Entity validation failed: <ID> is a firm decision, so
   kb_upsert does not change its source in place` and writes nothing.
2. Send the steps the write's `nextActions` lists (the subject step, at level
   `test` the scenario and test steps).
3. Close the old requirement: its stored `title` and the new status (status
   and links stay editable on a firm decision). `{"properties":{"status":
   "closed"}}` alone fails validation: `title` is required.

   ```json
   {"type":"req","id":"REQ-invitation-daily-cap-25","properties":{"title":"The invitation daily cap must be 25 per inviting user","status":"closed"}}
   ```

4. Re-point or close the old scenario, and move `implements` links to the new
   requirement when the code now enforces it. Run `kb_check` with `changed:
   true`, fix every blocking finding on what you wrote, and re-run until
   `commitAllowed` is true.

When the person says an assumption of the old rule no longer holds, send
`rests_on` in step 1 with the assumptions that still hold, in their words, or
`[]` when they say none of them holds any more (an empty list clears it);
otherwise leave it out and the old ones are carried. The supersede warning
names what was dropped.

A preference ("this would be cleaner") is not evidence: propose it in the
report instead of superseding. An authored requirement is never deleted:
`kb_delete` (core MCP profile: CLI `kibi delete --input -`) returns `outcome: supersession_required`.

## Batch approvals

For a cleanup or a split, the person approves a list, and the list is the
record.

- One batch holds items of one kind (splits, sourced reasons, inferred
  reasons, retirements, bulk approval of agent-written requirements), about
  ten splits or thirty reasons, so it can be read.
- Each item shows exactly what will be written: the statement (verbatim
  parent sentences, new sentences marked new), or the reason and the source
  it came from. Before proposing a statement, read the code and confirm it
  does what the sentence says.
- A reason with no source goes in a separate batch headed as inferred, each
  item saying what it was inferred from. After approval the entity still
  says "inferred", and `origin.ref` says inferred, then approved.
- Their reply ("ok", or "ok except 3 and 7") is quoted with its date in
  `origin.ref` (appended, not replacing what is there) of the listed
  entities only. Set `approved_by` only on items the batch asked them to
  approve. An item they did not answer stays unapproved.
- Splitting a firm rule supersedes it: each child is `firm` with `origin.ref`
  to the approval of that split, and has a `## Why this changed` section that
  says why the behavior exists.

## Correct a firm rule in place

When the person asks for a correction that keeps the rule's meaning (a typo, a
clearer title), update the existing requirement with a new `origin.ref` citing
their words. Without new human words, Kibi refuses to change a firm decision's
title, statement (or an ADR's body) or to lower its firmness.

## What Kibi refuses or blocks

| Where | Code or message | Fix |
| --- | --- | --- |
| `kb_upsert`, `dryRun`, `kb_apply_plan` step | `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its <fields> in place.` | Ask the person; then cite their words in `origin.ref`, or supersede with a firm decision. |
| `kb_upsert` | `firmness: firm` without `origin.ref` (or `approval_ref` on a requirement) | Add the reference to the person's words. |
| `kb_upsert` | `firmness is only valid on req and adr entities` | Remove `firmness` from facts, scenarios, tests and symbols. |
| `kb_check` | `decision-firm-unreferenced` | As above. |
| `kb_check` | `decision-firm-superseded` | The superseding decision must be `firm` too. |
| `kb_check` | `decision-firm-edited` | A firm decision's claim changed in the working tree since `HEAD` without new words; revert, or cite their words. |
| `kb_check` | `supersedes-reason-missing` | Add `## Why this changed` (12+ words). |
| `kb_check` | `superseded-requirement-open` | Close the superseded requirement. |

## The kb_compile_intent review loop

`kb_compile_intent` (core MCP profile: CLI `kibi compile-intent --input -`) (`mode: "create"` or `"update"`, the complete intent,
`context` when creating) is read-only and returns a plan.

- `contradictionAnalysis.outcome`:
  - `no_conflict`: the check could decide and found none.
  - `conflict`: a witness or your own verdict says the intent contradicts a
    current requirement. The plan `status` is `blocked`.
  - `unresolved`: Kibi could not decide. `reasons` say why
    (`unmodeled_target`, `unmodeled_related`, `analysis_unavailable`). Never
    read it as consistent.
- `reviewCandidates[]`: up to five current requirements Kibi could not compare
  logically, each with `requirementId`, `title`, `sentence` (the closest
  sentence), `statement`, `score`, `modeled` and `review` (`pending`,
  `conflict` or `no_conflict`).
- Compare the intent with each candidate's `statement`, then compile again
  with the same input plus
  `conflictReviews: [{"requirementId": "...", "verdict": "conflict" | "no_conflict", "note": "..."}]`.
  A verdict may also name a requirement discovery did not rank.
- On `conflict`: ask the person which rule holds. Then supersede or change
  the requirement (as above), or change the intent, and compile again.
- Plan `status` is `ready`, `needs_resolution` (ambiguous or unmodeled
  propositions, missing targets), `needs_review` or `blocked`. Apply only a
  `ready` plan the person approved: `kb_apply_plan` with
  `{"approvedPlanHash": "<the plan's full planHash>"}` and nothing else, as the
  plan's `nextActions` shows. Kibi keeps the plan it compiled for seven days;
  do not copy the plan back. A hash that is unknown or expired fails and says
  to compile again.
- `needs_review`: an `update` would rewrite the statement of a firm
  requirement, which is the person's rule. `reasons` has
  `firm_requirement_change` naming it. Show the person the current statement
  and the new one and ask. Only with their agreement, supersede it as above;
  otherwise keep the statement and change the intent. The plan has no
  `nextActions`, and `kb_apply_plan` refuses it.
- A compiled plan records the new requirement as an agent's. When the intent
  is the person's stated rule, follow the apply with a `kb_upsert` that sets
  `firmness: firm` and `origin.ref` on that requirement.
