---
title: A planned fact's document is dropped from the batch
status: active
expects: rejection
tags:
  - negative-path
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-17T01:59:15.216Z'
id: SCEN-NEG-planned-fact-documents-written
type: scenario
---
Given a kb_upsert call whose plannedFacts carry documents, when a planned fact is written without its document, the test's assertion on the fact's body fails.