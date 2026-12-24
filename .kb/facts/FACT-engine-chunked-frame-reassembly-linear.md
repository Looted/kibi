---
title: Engine socket readers reassemble chunked frames linearly with validated runtime directory memoization
status: active
fact_kind: property_value
subject_key: kibi.engine.journal
property_key: accumulates_socket_frames_linearly
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-9B5F036CE7B8E8DB
claim_text: Engine socket frame readers must reassemble split multi-chunk frames without per-chunk buffer concatenation, reject frames larger than 64 MiB, and revalidate memoized runtime directories against directory ownership and mode
tags:
  - engine
  - socket
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:16:47.269Z'
id: FACT-engine-chunked-frame-reassembly-linear
type: fact
---
Engine socket readers reassemble chunked frames linearly with validated runtime directory memoization.

## Context

Per-chunk Buffer.concat reassembly scaled quadratically on multi-megabyte engine replies, and repeated runtimeDirectory probes executed redundant filesystem writes on every socket lookup.