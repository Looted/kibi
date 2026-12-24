---
title: A cancelled run starts nothing besides the required aggregate check
status: active
fact_kind: property_value
subject_key: kibi.ci.cancelled_runs
property_key: jobs_or_steps_started_besides_the_aggregate_check
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-B592DD29AFC3FB13
claim_text: A cancelled pull request run of the Kibi CI workflows must start no further job or step except the required aggregate check
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-24T13:48:29.551Z'
id: FACT-ci-cancelled-run-stops
type: fact
---
Counts the jobs and steps other than the required aggregate check that a cancelled pull request run still starts; zero means the run stops.