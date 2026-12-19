---
title: A probe that edits a file and puts it back is not an edit
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T16:58:49.670Z'
id: SCEN-shell-edit-undone-not-counted
type: scenario
---
Given src/a.ts implements a firm requirement, when one shell command copies src/a.ts to a backup, appends a timing line to it, runs the tests, and after a semicolon copies the backup back over src/a.ts, then no host hook counts src/a.ts as edited, so the agent gets no firm-edit warning for it. The same command without the restore, or with the restore after && so a failing test skips it, still counts as an edit of src/a.ts.