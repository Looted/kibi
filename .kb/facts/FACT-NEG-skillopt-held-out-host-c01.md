---
title: A held-out run skips the shared reservation, lease, completeness check or receipt
status: active
fact_kind: property_value
subject_key: kibi.skillopt.held_out_host
property_key: runs_cohort_on_selected_host_through_shared_guards
canonical_key: req.req_skillopt_held_out_host_neutral.runs_cohort_on_selected_host_through_shared_guards.eq.false
operator: eq
value_type: bool
value_bool: false
polarity: require
tags:
  - strict-lane
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T20:20:24.501Z'
id: FACT-NEG-skillopt-held-out-host-c01
type: fact
---
