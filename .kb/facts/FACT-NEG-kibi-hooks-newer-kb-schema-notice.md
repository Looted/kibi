---
title: An agent hook keeps building snippets from a newer knowledge base
status: active
fact_kind: property_value
subject_key: kibi.agent_hooks.newer_kb_notice
property_key: hooks_giving_upgrade_message
operator: eq
value_type: set
value_set:
  - unguarded_hook
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T12:53:53.266Z'
id: FACT-NEG-kibi-hooks-newer-kb-schema-notice
type: fact
---
A hook meets a knowledge base with a newer schema and still shows snippets built from it, or never says to upgrade.