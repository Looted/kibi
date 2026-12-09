---
title: A stopgap reason with nothing in rests_on is written without a word
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:10.655Z'
id: SCEN-NEG-stopgap-reason-rests-on-note
type: scenario
---
Given an agent writes REQ-member-cap with the reason 'It is fine for now since nobody is on the enterprise plan.' and no rests_on, when the write would return without a note, then Kibi refuses that outcome and quotes the sentence in a warning; once rests_on is set, the note is gone. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.