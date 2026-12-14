---
title: A commit that does not touch the source is still blocked
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:54.380Z'
id: SCEN-NEG-kibi-check-source-quarantined-UNTOUCHED-COMMIT
type: scenario
---
Given a quarantined source and a staged commit that does not touch it, when the staged gate runs, then the commit is blocked until the source is fixed.

packages/cli/tests/commands/check-staged-quarantine.test.ts, packages/cli/tests/public-coverage/operations/source-quarantine.test.ts exercise it.