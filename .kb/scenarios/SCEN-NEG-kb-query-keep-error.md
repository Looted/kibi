---
title: A kb_query failure hides the error underneath (rejected)
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:33.024Z'
tags:
  - negative-path
id: SCEN-NEG-kb-query-keep-error
type: scenario
---
Given a kb_query call whose query engine throws, where the failure would be wrapped without its cause or a coded error would lose its code, when it is reported, then Kibi rejects that and keeps the cause and the code.