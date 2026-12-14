---
title: 'REQ-upsert-reads-manifest-relationship-shape: happy path'
status: active
expects: success
priority: must
tags:
  - mutation
  - modeling
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:53.987Z'
id: SCEN-upsert-reads-manifest-relationship-shape
type: scenario
---
Given a symbol upserted with relationships [{type: implements, target: REQ-x}] and a test upserted with [{type: verified_by, target: REQ-x}], when kb_upsert runs, then the first is recorded as {from: the symbol, to: REQ-x, type: implements} and lists the rewrite in aliasesApplied, and the second is refused with a retry whose relationship is {from: REQ-x, to: the test, type: verified_by}; a symbol with verified_by is refused with a retry that names the source as a placeholder. upsert-input.test.ts, implemented-by.test.ts and input-recovery.test.ts exercise it.