---
title: A test obligation is accepted as covered without stated values
status: active
fact_kind: predicate
predicate_name: acceptance_rule
predicate_args:
  - kibi.proof.test_obligation
  - covered_only_by_a_scenario_stating_its_values
polarity: deny
canonical_key: acceptance_rule(kibi.proof.test_obligation,covered_only_by_a_scenario_stating_its_values)#deny
origin:
  kind: agent
  recorded_at: '2026-12-23T09:24:21.913Z'
id: FACT-kibi-test-obligation-unstated-values-accepted
type: fact
subject_key: kibi.proof.test_obligation
---
The case the coverage rule forbids, stated so that the scenario that rejects it can assume it. It is not a claim of any requirement.