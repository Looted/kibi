---
title: A host's hook lets a guarded change through without warning the agent
status: active
fact_kind: property_value
subject_key: kibi.agent_hooks.guarded_change
property_key: hosts_without_agent_warning
operator: eq
value_type: int
tags:
  - negative-path
  - levels
value_int: 1
origin:
  kind: agent
  recorded_at: '2026-12-18T18:29:24.290Z'
id: FACT-NEG-agent-hosts-guarded-change-warns-every-host
type: fact
---
A guarded change reaches the agent with no warning from at least one host's hook.