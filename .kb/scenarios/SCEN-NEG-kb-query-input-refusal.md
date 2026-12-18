---
title: A kb_query input it cannot answer fails as an uncoded error (rejected)
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:24.959Z'
tags:
  - negative-path
id: SCEN-NEG-kb-query-input-refusal
type: scenario
---
Given a kb_query call whose input cannot be answered, where the operation would throw a plain Error, when it runs, then Kibi rejects it with VALIDATION_FAILED and a message that names the field to change.