---
title: A value REQ-upsert-reads-manifest-relationship-shape forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:55.962Z'
id: SCEN-NEG-upsert-reads-manifest-relationship-shape
type: scenario
---
Given a {type, target} row that the upserted entity cannot start, when kb_upsert runs, then nothing is written and the refusal carries a retry in the {from, to, type} shape instead of recording the link from the wrong end; a row that already names from or to is not read as a manifest row. upsert-input.test.ts exercises it.