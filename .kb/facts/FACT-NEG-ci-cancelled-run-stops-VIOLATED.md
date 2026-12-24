---
title: A cancelled run still starts another job or step
status: active
fact_kind: property_value
subject_key: kibi.ci.cancelled_runs
property_key: jobs_or_steps_started_besides_the_aggregate_check
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-24T13:49:56.554Z'
id: FACT-NEG-ci-cancelled-run-stops-VIOLATED
type: fact
---
A cancelled pull request run starts a job or step other than the required aggregate check.