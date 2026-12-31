---
title: kb_upsert leaves observation and meta facts keyless and rejects malformed facts without deriving keys
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T09:35:46.497Z'
id: SCEN-NEG-upsert-derives-fact-keys
type: scenario
expects: rejection
tags:
  - negative-path
---
Given an observation or meta fact carrying claim_text, when kb_upsert runs, then Kibi does not assign a claim_key and leaves derivedFields empty for claim_key.