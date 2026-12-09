---
title: A rewritten reason that drops a stopgap sentence is warned
status: active
expects: success
priority: should
tags:
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-08T23:33:21.101Z'
id: SCEN-stopgap-reason-drop-warns
type: scenario
---
Given REQ-ship-cap with the reason 'Carriers bill per parcel. Fine for now since only one warehouse ships orders.' and no rests_on, when an agent upserts it with the reason 'Carriers bill per parcel and cap the weight.', then the write warns, quoting 'Fine for now since only one warehouse ships orders.', that it belongs in rests_on or must be cited as no longer holding. A reason that keeps the sentence, or a requirement with rests_on, gets no warning. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.
