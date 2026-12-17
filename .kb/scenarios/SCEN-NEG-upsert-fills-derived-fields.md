---
title: A value REQ-upsert-fills-derived-fields forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:56.215Z'
id: SCEN-NEG-upsert-fills-derived-fields
type: scenario
---
Given a write whose claim is marked modeled with no grounding link, a firm requirement edited in place, a misspelled implementedBy symbol or a requirement with an unreviewed related pair, when kb_upsert runs, then it is refused as before even though Kibi derives the other fields, and a create without a title is still refused. The upsert validation, firm decision, implementedBy and pair review suites exercise it.