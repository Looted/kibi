---
title: Session state is kept in the user's own temporary directory
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:02.275Z'
id: SCEN-shared-session-state-private
type: scenario
---
Hook processes of one session record edits, some at the same time; the state lands in a directory of the current user's temporary directory that only that user can enter, and every record is kept.