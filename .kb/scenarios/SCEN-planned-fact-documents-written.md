---
title: kb_upsert with plannedFacts writes each planned fact's document together with the fact
status: active
expects: success
tags:
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-17T01:59:14.145Z'
id: SCEN-planned-fact-documents-written
type: scenario
---
Given a kb_upsert call whose plannedFacts carry documents, when the batch is written, every planned fact's document is written together with the fact.