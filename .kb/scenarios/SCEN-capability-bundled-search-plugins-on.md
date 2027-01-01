---
title: A bundled search plugin is on until the project declines it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T19:31:53.319Z'
id: SCEN-capability-bundled-search-plugins-on
type: scenario
---
Given a project that names no search rerank provider, when the capability registry resolves search reranking, then the bundled plugin serves; given a project that declines it, then none does.