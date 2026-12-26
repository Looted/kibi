# Quantified claims: model the dimension

When a claim says every, each, all, any, only, at least, at most, exactly, a
role, a status or a count, ground it on what varies, never on `= true`: an int
count or bound (`role_count eq 1`, `uninstrumented_loaded_files eq 0`), a set,
or a typed rule with a `forall` variable. Keep `value_type: bool` for genuinely
binary properties (a flag is on). A `shadow_analysis` cue from `kb_model` (core MCP profile: CLI `kibi model --input -`)
(`mode: "analyze"`) with `kind: quantifier` or `numeric` and `represented:
false` means the planned grounding hides the dimension. When
`mode: "predicates"` finds no schema for such a claim, do not stop at the
ontology-gap observation: call `kb_model` with `mode: "requirement"` and an
int `subjectKey`/`propertyKey`/`operator`/`value` for the count, and keep the
gap only when no count, set or rule expresses the claim. Name the count after
the member and the property that varies (subject `proof.gold_question`,
property `asked_outside_built_cli_count`), and reuse a `property_key` the
subject already has when one fits.

Specify the requirement with scenarios that carry their inputs. Each scenario
sets `expects` and `assumes` its own `property_value` fact: same `subject_key`
and `property_key` as the grounding, with the scenario's value. These
assumed-value facts are linked only by the scenario's `assumes`, never by the
requirement, so a forbidden value does not contradict the grounding; it is
what makes the scenario a rejection. Write at least:

- a success scenario assuming an allowed value (`expects: success`);
- a rejection scenario assuming a forbidden value (`expects: rejection`, or
  `error`); a scenario that only describes the refusal in prose, without
  `expects` and `assumes`, does not count;
- for a quantified claim, cases at zero, one and many when they differ.

```json
{"type":"fact","id":"FACT-member-role-count-2","properties":{"title":"Member holds two roles","status":"active","fact_kind":"property_value","subject_key":"organization.member","property_key":"role_count","operator":"eq","value_type":"int","value_int":2}}
{"type":"scenario","id":"SCEN-member-two-roles-rejected","properties":{"title":"A member with two roles is rejected","status":"active","expects":"rejection"},"relationships":[{"type":"assumes","from":"SCEN-member-two-roles-rejected","to":"FACT-member-role-count-2"}]}
```

Then send `specified_by` to every scenario in the requirement's write.
Details: `resources/fact-lanes.md`, Model the Dimension, Not the Verdict.

## A claim that names members of a domain the code defines

When the members a claim lists (hosts, operations, routes, statuses) are
whatever the code says they are, state that on the set fact: `value_type: set`
with the current members in `value_set`, and `domain_source: SYM-<symbol>`, the
symbol whose export holds the domain (the export is the symbol's title; add
`domain_field: <name>` when the export is a list of records and the field names
each member). Kibi reads the export from the code. `kb_check` (and the commit
gate, `kibi check --staged`) then reports `domain-member-uncovered` when the
code gains a member the fact does not name, when the fact names one the code
dropped, or when no passing test of the requirement records a case witness for
a member. A commit that adds the member to the code is refused until the fact
names it and a test witnesses it, even though no requirement changed. The
proof holds the requirement to the same witnesses: while a member the fact
names has none (`domain_member_unwitnessed`), or the code has one the fact does
not name (`domain_member_unnamed`), `kb_coverage` shows the requirement as not
tested or proved.

Witness each member from a test the requirement's scenarios reach: for each
member call `recordCaseWitness({ version: "kibi.case-witness.v1", test_id,
subject, property, value: member, outcome: "success" })` (`subject` and
`property` are the fact's `subject_key` and `property_key`; `value` may be an
array of members), then run `kibi prove --test`. Witnesses on receipts older
than the code defer the check until the next `kibi prove`; `kibi check
--fresh-evidence` does not defer. Do not drop a member from the fact to clear
the finding unless the code no longer has it.
