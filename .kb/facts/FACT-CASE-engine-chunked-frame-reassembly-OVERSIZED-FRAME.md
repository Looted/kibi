---
title: Engine socket readers accept frames above 64 MiB or reuse invalidated runtime directories
status: active
fact_kind: property_value
subject_key: kibi.engine.journal
property_key: accumulates_socket_frames_linearly
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
  - engine
  - socket
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:16:50.239Z'
id: FACT-CASE-engine-chunked-frame-reassembly-OVERSIZED-FRAME
type: fact
---
Engine socket readers accept frames above 64 MiB or reuse invalidated runtime directories.

## Context

Negative-path witness for REQ-engine-chunked-frame-reassembly.