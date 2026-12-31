---
title: A rule is linked to a policy the migrations leave behind
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T10:09:00.324Z'
id: SCEN-kibi-schema-object-link
type: scenario
---
Given migrations that create a policy, when the agent links a requirement to that policy by name, then the link is recorded on the migration that last changed it, and a misspelled name is refused with the nearest names.
