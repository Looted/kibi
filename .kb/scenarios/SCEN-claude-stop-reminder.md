---
title: One stop reminder for each unchecked edit
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T06:50:12.031Z'
id: SCEN-claude-stop-reminder
type: scenario
---
Given a source file edited with no later impact check, when the session stops twice, then the kibi-claude hooks remind the agent about that file at most once.

## Context

States the success case of the stop reminder that stays after the confirmation permission was dropped, as the person approved on the wording card of 2026-12-25.
