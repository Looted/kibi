---
title: An invalid or unlisted provider is not consulted
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:13.107Z'
id: SCEN-NEG-search-rerank-provider
type: scenario
---
Given a provider without rerank and status, or an operation other than kb_search, when the provider is resolved or asked, then it is refused.