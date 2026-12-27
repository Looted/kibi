---
title: Assumed activation check with its own server lookup
status: active
fact_kind: property_value
subject_key: kibi.vscode.mcp_provider
property_key: missing_server_warning_source
operator: neq
value_type: string
value_string: provider_resolver
origin:
  kind: agent
  recorded_at: '2026-12-24T08:09:32.363Z'
id: FACT-assume-vscode-mcp-warning-own-lookup
type: fact
---
Assumed input where the activation warning comes from a lookup of its own, such as PATH alone, instead of the provider's resolver.
