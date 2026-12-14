---
title: Check, status and doctor report the quarantined source
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:52.943Z'
id: SCEN-kibi-check-source-quarantined
type: scenario
---
Given a quarantined source, when kibi check, the staged gate, kb_status or kibi doctor runs, then check blocks with a source-quarantined violation naming the source, its code and its fix, status is not fresh, and doctor lists it.

packages/cli/tests/commands/check-staged-quarantine.test.ts, packages/cli/tests/public-coverage/operations/source-quarantine.test.ts exercise it.