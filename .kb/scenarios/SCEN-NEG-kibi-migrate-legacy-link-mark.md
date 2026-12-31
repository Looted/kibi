---
title: A planned link gets no legacy excuse, so a later coarse link is still refused
status: active
expects: rejection
tags:
  - migration
  - symbols
origin:
  kind: agent
  recorded_at: '2026-12-30T12:30:54.023Z'
id: SCEN-NEG-kibi-migrate-legacy-link-mark
type: scenario
---
## Given
- A pending symbol that `kibi migrate --yes` ran over
- Its declaration was written, a coordinate refresh made it active, and the declaration was then renamed so that the link is coarse

## When
- `kibi check --staged` judges the change

## Then
- It exits non-zero with symbol_granularity_violation, because migrate wrote no granularity_reason on the planned link