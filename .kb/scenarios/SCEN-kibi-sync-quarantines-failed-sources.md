---
title: One failed requirement leaves the rest of the KB compiled
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:46.961Z'
id: SCEN-kibi-sync-quarantines-failed-sources
type: scenario
---
Given a workspace whose requirement fails proposition-complete ingestion beside valid sources, when kibi sync runs, then the failed requirement is quarantined and left out of the store, every other source compiles and is published, and a source that compiled before keeps its last compiled entities.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.