---
title: A guarded edit is warned about and an unrecorded change is reminded once
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T02:35:56.278Z'
id: SCEN-pi-decision-reminders
type: scenario
---
Given a Kibi workspace, when a Pi session edits code that implements a firm requirement and ends without recording, then the edit's result carries the notice, and the run continues once with a reminder.