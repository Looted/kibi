---
title: Context built from a newer knowledge base
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: gives_only_upgrade_notice_for_newer_kb
value_bool: false
value_type: bool
operator: eq
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:29.050Z'
id: FACT-NEG-dsh-newer-kb-used
type: fact
---
Opposing assumption for the negative scenario of REQ-dsh-session-upkeep: it assumes the value of kibi.dsh_plugin.gives_only_upgrade_notice_for_newer_kb that REQ-dsh-session-upkeep forbids.
