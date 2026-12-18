---
title: Every Kibi agent hook gives the upgrade message
status: active
fact_kind: property_value
subject_key: kibi.agent_hooks.newer_kb_notice
property_key: hooks_giving_upgrade_message
operator: eq
value_type: set
value_set:
  - claude
  - codex
  - cursor
  - zcode
  - antigravity
  - opencode
  - vibe
claim_text: In a workspace whose knowledge base uses a newer schema than it supports, every Kibi agent hook gives the agent the upgrade message at session start, or at the first prompt when the session start could not, and adds nothing else built from the knowledge base
text_ref: packages/agent-core/src/kb-schema.ts
origin:
  kind: agent
  recorded_at: '2026-12-18T12:53:50.830Z'
claim_key: CLAIM-A42AAF1F361B6563
id: FACT-PROP-kibi-hooks-newer-kb-schema-notice
type: fact
---
The hook of each harness gives the agent the upgrade message at session start, or at the first prompt when the session start could not, and builds nothing else from the knowledge base.