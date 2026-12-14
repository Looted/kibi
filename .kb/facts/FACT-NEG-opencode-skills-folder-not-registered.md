---
title: The plugin's skills folder is left out of the skills configuration
status: active
fact_kind: property_value
subject_key: kibi.opencode.skills_registration
property_key: shipped_skills_folder_in_skills_config
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:11:15.119Z'
id: FACT-NEG-opencode-skills-folder-not-registered
type: fact
---
The config hook leaves the bundled skills out, so an OpenCode agent only finds them by calling kb_skills.