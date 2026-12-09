---
title: Requirement links follow a renamed declaration when kibi syncs
status: active
expects: success
priority: should
tags:
  - sync
  - symbols
origin:
  kind: agent
  recorded_at: '2026-12-09T22:30:11.754Z'
id: SCEN-symbol-links-follow-rename
type: scenario
---
Given a commit that renames a linked function and its helper without otherwise changing their definitions, optionally together with the move of their file, when kibi sync runs, then each symbol record takes the new name and file, keeps its id and links, and the sync output names every record it moved; a rename that also changes the definition, or that two new names fit equally, is left alone. packages/cli/tests/commands/sync/symbol-renames.test.ts exercises it in a temporary Git repository, and packages/cli/tests/consumer/sync-rename-links.test.ts through the real CLI: a sed rename committed after kibi sync leaves one record, its links and a passing staged check.
