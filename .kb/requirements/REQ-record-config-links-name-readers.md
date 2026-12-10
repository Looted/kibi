---
title: A requirement linked only to configuration names the functions that read it
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - capture
  - symbols
semantic_text: When kb_record or kb_upsert leaves a requirement linked only to symbols in configuration files, its result must list the functions that read those settings and ask in nextActions that the one applying the rule be linked too.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a7f66734c17a5bb09b71b0436cc1113cab2fed77447a29f56f3f2be3619d6a09
semantic_inventory:
  - claim_key: CLAIM-029C48AA084647F5
    claim_text: When kb_record or kb_upsert leaves a requirement linked only to symbols in configuration files, its result must list the functions that read those settings and ask in nextActions that the one applying the rule be linked too
    role: condition
    status: modeled
    span:
      start: 0
      end: 223
    subjects:
      - kibi.requirement.code_links
logic_claims:
  - CLAIM-029C48AA084647F5
origin:
  kind: agent
  recorded_at: '2026-12-09T23:00:54.778Z'
  ref: 'Statement approved as written on 2026-12-10: "Approve all as written".'
  approved_by: maintainer
rationale: A requirement linked only to a settings object says what a limit is, not where it is applied, so the reader of the code that applies the setting is never told about the rule; naming the functions that read the settings lets the one that applies it be linked.
id: REQ-record-config-links-name-readers
type: req
---
When kb_record or kb_upsert leaves a requirement linked only to symbols in configuration files, its result must list the functions that read those settings and ask in nextActions that the one applying the rule be linked too.

## Context

A requirement linked only to a settings object says what a limit is, not where it is applied, so the reader of the code that applies the setting is never told about the rule; naming the functions that read the settings lets the one that applies it be linked.
