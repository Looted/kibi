---
title: An unchecked edit goes unreported or is reminded again
status: active
fact_kind: property_value
subject_key: kibi.agent_core.stop_reminder
property_key: unchecked_edited_files_not_reminded_exactly_once
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:58:50.819Z'
id: FACT-NEG-stop-reminder-edits-not-reminded-once
type: fact
---
An edited source file that no later successful impact check covered is missing from the reminder, or the same edit is reminded at every stop.