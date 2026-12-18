---
title: kibi check reports a domain member a requirement does not cover
status: active
fact_kind: property_value
subject_key: kibi.domain_coverage
property_key: uncovered_member_findings
operator: eq
value_type: set
value_set:
  - member_not_named_by_fact
  - member_without_test_witness
  - name_not_in_domain
claim_key: CLAIM-1AF2053FFCEE182A
claim_text: 'A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member'
text_ref: packages/cli/src/public/operations/domain-coverage.ts
origin:
  kind: agent
  recorded_at: '2026-12-18T14:51:33.317Z'
id: FACT-PROP-kibi-domain-coverage
type: fact
---
The three ways a requirement fails to cover its domain: the code has a member the fact does not name, no passing test of the requirement records a case witness for a member, or the fact names a member the code no longer has.
