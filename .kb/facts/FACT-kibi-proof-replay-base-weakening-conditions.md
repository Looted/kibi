---
title: A possible weakening needs a failing old test, a requirement the range left alone and fewer or looser checks in the head test
status: active
fact_kind: property_value
subject_key: kibi.proof_replay_base
property_key: possible_weakening_requires
operator: eq
value_type: set
value_set:
  - old_test_fails_on_head_code
  - requirement_not_restated
  - head_test_has_fewer_or_looser_checks
claim_key: CLAIM-10F98EFB33BA59BE
claim_text: The command must give a failing old test the verdict possible_weakening only when the revision range leaves the requirements of the test alone and the head test has strictly fewer or looser checks than the base test
origin:
  kind: agent
  recorded_at: '2026-12-17T15:21:48.294Z'
id: FACT-kibi-proof-replay-base-weakening-conditions
type: fact
---
