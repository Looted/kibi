---
title: A server is planned without opt-in or from outside the project
status: active
fact_kind: property_value
subject_key: kibi.agent_core.mcp_launch_plan
property_key: launch_plans_outside_the_project_installation_or_opt_in
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:58:56.220Z'
id: FACT-NEG-mcp-launch-plans-outside-project
type: fact
---
The workspace has no `.kb/manifest.json`, or only an installation outside the project exists; a plan there would start a Kibi server the project never adopted or installed.