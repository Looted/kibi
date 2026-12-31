---
title: The staged check blocks a commit while a planned symbol is pending
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:39:20.418Z'
id: SCEN-kibi-staged-check-blocks-pending-symbol
type: scenario
---
## Given
- A requirement recorded with a planned implementedBy entry whose declaration does not exist yet, so .kb/symbols.yaml holds a symbol with status pending

## When
- `kibi check --staged` judges the staged change

## Then
- It exits non-zero with a blocking `pending_symbol_unresolved` diagnostic that names the symbol and its source file
- After the declaration is written and `kibi sync --refresh-symbol-coordinates` promotes the symbol to active, the diagnostic is gone
