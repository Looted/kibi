---
title: The held-out command refuses a root bound to another host or CLI version
status: active
fact_kind: property_value
subject_key: kibi.skillopt.held_out_host
property_key: refuses_root_bound_to_other_host_or_version
canonical_key: req.req_skillopt_held_out_host_neutral.refuses_root_bound_to_other_host_or_version.eq.true
operator: eq
value_type: bool
value_bool: true
polarity: require
claim_key: CLAIM-E17710D1285AA6A0
claim_text: It must refuse an artifact root already bound to another host or CLI version before any cell runs
tags:
  - strict-lane
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:54:01.244Z'
id: FACT-prop-skillopt-held-out-host-c03
type: fact
---
