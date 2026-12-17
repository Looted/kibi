---
title: The plugin drops a path the user listed
status: active
fact_kind: property_value
subject_key: kibi.opencode.skills_registration
property_key: user_listed_skill_paths_removed
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:11:18.348Z'
id: FACT-NEG-opencode-user-skill-paths-removed
type: fact
---
The config hook replaces the user's skills setting instead of adding to it, so the user's own skill folders disappear from OpenCode.