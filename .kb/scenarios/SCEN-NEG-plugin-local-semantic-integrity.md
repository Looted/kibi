---
title: '@getkibi/plugin-local-semantic vetoes cross-dimension property merges and rejects unknown choices'
status: active
expects: rejection
tags:
  - negative-path
  - plugins
  - local-semantic
origin:
  kind: agent
  recorded_at: '2026-12-21T22:20:35.351Z'
id: SCEN-NEG-plugin-local-semantic-integrity
type: scenario
---
## Context

Neural property-alignment models can assign high cosine similarity to distinct physical quantities that share wording (for example, cache duration in seconds versus payload cap in bytes). This negative scenario exists so SWI-Prolog convergence never receives a dimension-incompatible merge or an invented property key from the local neural runtime. Requested by the maintainer when approving the KLSM v3 local semantic plugin.