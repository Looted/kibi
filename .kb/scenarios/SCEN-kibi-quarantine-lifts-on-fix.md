---
title: A fixed source leaves quarantine on the next sync
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:55.874Z'
id: SCEN-kibi-quarantine-lifts-on-fix
type: scenario
---
Given a quarantined source that was then edited, staged with git add or rewritten with kb_upsert so it compiles, when kibi sync runs, then the source compiles and the quarantine and the relationships that pointed at its entities are asserted again.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.