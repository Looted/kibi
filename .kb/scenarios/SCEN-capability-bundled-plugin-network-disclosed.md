---
title: The bundled reranker declares its network use
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T19:32:10.616Z'
id: SCEN-capability-bundled-plugin-network-disclosed
type: scenario
---
Given the shipped configuration, when the bundled reranker is resolved, then its provider stamp says network and its README says that the first search downloads files.