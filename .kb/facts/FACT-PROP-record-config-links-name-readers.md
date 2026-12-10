---
title: A requirement linked only to configuration names the functions that read it
status: active
fact_kind: property_value
subject_key: kibi.requirement.code_links
property_key: config_only_links_name_readers
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-029C48AA084647F5
claim_text: When kb_record or kb_upsert leaves a requirement linked only to symbols in configuration files, its result must list the functions that read those settings and ask in nextActions that the one applying the rule be linked too
text_ref: packages/cli/src/operations/mutation/config-links.ts
origin:
  kind: agent
  recorded_at: '2026-12-09T22:46:01.841Z'
id: FACT-PROP-record-config-links-name-readers
type: fact
---
