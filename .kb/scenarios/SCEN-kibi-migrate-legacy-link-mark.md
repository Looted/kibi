---
title: kibi migrate marks an inherited coarse symbol link and leaves a planned one
status: active
expects: success
tags:
  - migration
  - symbols
origin:
  kind: agent
  recorded_at: '2026-12-30T12:16:51.204Z'
id: SCEN-kibi-migrate-legacy-link-mark
type: scenario
---
## Given
- A committed symbols manifest with a symbol linking a class whose methods are narrower behavioral symbols, without a granularity_reason
- A pending symbol, planned in an existing source file, with a traceability link and no granularity_reason

## When
- `kibi migrate --yes` runs

## Then
- The coarse class link gets `granularity_reason: legacy-link`
- The pending symbol keeps status pending and gets no granularity_reason