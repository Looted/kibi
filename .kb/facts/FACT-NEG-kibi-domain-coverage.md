---
title: kibi check lets a domain member go uncovered
status: active
fact_kind: property_value
subject_key: kibi.domain_coverage
property_key: uncovered_member_findings
operator: eq
value_type: set
value_set:
  - silent_pass
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:51:44.592Z'
id: FACT-NEG-kibi-domain-coverage
type: fact
---
Opposing assumption for the negative scenario of REQ-kibi-check-domain-member-coverage: the code gains a member and nothing is reported.
