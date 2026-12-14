---
title: A failed source does not refuse the whole sync
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:48.389Z'
id: SCEN-NEG-kibi-sync-quarantines-failed-sources-WHOLE-REFUSAL
type: scenario
---
Given a requirement that omits a proposition, an untracked source edited outside Kibi or one whose file is gone, when kibi sync runs, then the sync is not refused as a whole and no healthy source is left out of the store.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.