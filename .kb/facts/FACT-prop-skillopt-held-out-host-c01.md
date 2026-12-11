---
title: With any registered SkillOpt host selected, the held-out command must run the skill's held-out cohort on that host
status: active
fact_kind: property_value
subject_key: kibi.skillopt.held_out_host
property_key: runs_cohort_on_selected_host_through_shared_guards
canonical_key: req.req_skillopt_held_out_host_neutral.runs_cohort_on_selected_host_through_shared_guards.eq.true
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-CB27A138CF5B70C5
claim_text: With any registered SkillOpt host selected, the held-out command must run the skill's held-out cohort on that host through the shared reservation, execution lease, completeness check and terminal receipt
tags:
  - strict-lane
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:53:57.506Z'
id: FACT-prop-skillopt-held-out-host-c01
type: fact
---
