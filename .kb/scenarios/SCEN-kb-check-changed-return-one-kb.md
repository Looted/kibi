---
title: kb_check with changed returns one review input that covers every unreviewed firm edit.
status: active
priority: must
expects: success
tags:
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-16T14:12:27.029Z'
id: SCEN-kb-check-changed-return-one-kb
type: scenario
---
Given edits under two firm requirements that no review covers, when kb_check runs with changed, then firmEditReviewPlan holds one input with a review for each, a blank note and a blank statementVersion, and a review that recorded changes for a third requirement is not in it.