---
title: Counts the host-specific values (locale, home directory, run paths) that reach t
status: active
fact_kind: property_value
subject_key: kibi.ci.differential_gate
property_key: host_state_reaching_compared_output
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-9B1C6DC2BF6201F9
claim_text: The differential runner must run each hunt-corpus scenario in an isolated environment with no locale, kill any program that outlives its timeout, and compare only output normalised for paths, versions, times and process ids
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T15:24:55.468Z'
id: FACT-differential-runner-isolation-property
type: fact
---
Counts the host-specific values (locale, home directory, run paths) that reach the compared output; zero means none do.
