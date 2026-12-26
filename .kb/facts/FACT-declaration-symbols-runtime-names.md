---
title: Names known only at run time make the file partial
status: active
fact_kind: property_value
subject_key: kibi.plugin.declaration_symbols
property_key: reports_runtime_named_declarations_as_partial
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: kibi.plugin.declaration_symbols:reports_runtime_named_declarations_as_partial
claim_key: CLAIM-82F1AFD313B612AD
claim_text: Where Lua, Elixir or PowerShell code declares something whose name is only known at run time, Kibi must report the file as partly analyzed and name the place
origin:
  kind: agent
  recorded_at: '2026-12-25T13:16:21.123Z'
id: FACT-declaration-symbols-runtime-names
type: fact
---
