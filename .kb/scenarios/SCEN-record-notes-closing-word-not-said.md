---
title: A statement that closes a list the person left open gets a note and is still written
status: active
expects: success
tags:
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-11T07:32:00.000Z'
id: SCEN-record-notes-closing-word-not-said
type: scenario
---
Given an agent upserts REQ-hook-payload with the statement 'The webhook payload must carry only ids, names and dates.' and cites the person's words 'Names, ids and dates are fine to send.', then the write succeeds and its warnings and nextActions carry a note that the statement says "only" and the person's words do not, quoting their words. packages/cli/tests/consumer/upsert-assumptions.test.ts and packages/cli/tests/operations-mutation/mutation/closing-words.test.ts exercise it.