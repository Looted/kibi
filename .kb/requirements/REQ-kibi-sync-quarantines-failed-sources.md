---
title: kibi sync quarantines a failed source and compiles every other source
status: open
priority: must
required_evidence: tested
tags:
  - sync
  - quarantine
firmness: firm
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:14:42.131Z'
semantic_text: 'kibi sync must compile and publish every authored source it can compile when other sources fail. A source that fails extraction, proposition-complete ingestion, or a pending-source check (file edited outside Kibi, or missing) must be quarantined: its entities and relationships are left out of the compiled store (a source that compiled before keeps its last compiled entities, marked quarantined), and no other source is refused because of it.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 41ec3b5033df82b15aec8a8060076d5cf3b114b5c8f959d6f70af215c10476df
semantic_inventory:
  - claim_key: CLAIM-937F1D76CCBB3A37
    claim_text: kibi sync must compile and publish every authored source it can compile when other sources fail
    role: normative
    status: modeled
    span:
      start: 0
      end: 95
  - claim_key: CLAIM-20A3C029C7BF685D
    claim_text: 'A source that fails extraction, proposition-complete ingestion, or a pending-source check (file edited outside Kibi, or missing) must be quarantined: its entities and relationships are left out of the compiled store (a source that compiled before keeps its last compiled entities, marked quarantined), and no other source is refused because of it'
    role: normative
    status: modeled
    span:
      start: 97
      end: 443
logic_claims:
  - CLAIM-937F1D76CCBB3A37
  - CLAIM-20A3C029C7BF685D
rationale: 'One source that failed, for example INVENTORY_INGESTION_FAILED for a requirement or PENDING_SOURCE_HASH_DRIFT for one untracked file, made kibi sync throw, so nothing was published: a fresh clone stayed empty, new writes were never compiled and nobody could work until every file was fixed.'
id: REQ-kibi-sync-quarantines-failed-sources
type: req
---
kibi sync must compile and publish every authored source it can compile when other sources fail. A source that fails extraction, proposition-complete ingestion, or a pending-source check (file edited outside Kibi, or missing) must be quarantined: its entities and relationships are left out of the compiled store (a source that compiled before keeps its last compiled entities, marked quarantined), and no other source is refused because of it.

## Context

One source that failed, for example INVENTORY_INGESTION_FAILED for a requirement or PENDING_SOURCE_HASH_DRIFT for one untracked file, made kibi sync throw, so nothing was published: a fresh clone stayed empty, new writes were never compiled and nobody could work until every file was fixed.
