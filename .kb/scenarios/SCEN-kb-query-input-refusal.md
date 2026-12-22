---
title: 'Scenario: kb_query refuses an input it cannot answer with the error code VALIDATION_FAILED'
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:23.572Z'
tags:
  - kb-refusal
id: SCEN-kb-query-input-refusal
type: scenario
---
Given a kb_query call whose input cannot be answered (an unknown type, includeBody without an id, a typed fact filter that does not apply, or a limit or offset that is not a non-negative number), when the operation runs, then it fails with VALIDATION_FAILED and a message that names the field to change.