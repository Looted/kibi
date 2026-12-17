---
title: A kb_record call with its why inside properties is refused as missing a why
status: active
expects: rejection
tags:
  - negative-path
  - record
origin:
  kind: agent
  recorded_at: '2026-12-17T01:56:59.521Z'
id: SCEN-NEG-kb-record-reason-in-properties
type: scenario
---
Given a kb_record call that sends its why inside properties, when the reason is not read from there, the call is refused for a missing why, which fails the test's assertion that it records.