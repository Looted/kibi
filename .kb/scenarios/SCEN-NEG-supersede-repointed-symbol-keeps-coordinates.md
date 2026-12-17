---
title: A re-pointed symbol loses its source coordinates
status: active
expects: rejection
tags:
  - negative-path
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T01:57:33.271Z'
id: SCEN-NEG-supersede-repointed-symbol-keeps-coordinates
type: scenario
---
Given a symbol that implements the replaced requirement, when re-pointing it drops its source coordinates, the test's assertion on the symbol record fails.