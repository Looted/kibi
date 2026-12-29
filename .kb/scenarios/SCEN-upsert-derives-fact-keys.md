---
title: kb_upsert derives omitted or mismatched claim_key and canonical_key and reports them in derivedFields
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T09:35:43.635Z'
id: SCEN-upsert-derives-fact-keys
type: scenario
expects: success
---
Given a grounding fact with claim_text or a predicate fact with predicate_name and predicate_args, when kb_upsert runs with an omitted or stale claim_key or canonical_key, then Kibi derives or replaces the key deterministically and reports it in derivedFields.