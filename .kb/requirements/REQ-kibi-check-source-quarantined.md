---
title: kb_check and kb_status report every quarantined source as blocking
status: open
priority: must
required_evidence: tested
tags:
  - check
  - status
  - quarantine
firmness: default
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:14:50.499Z'
semantic_text: kb_check, kibi check, the staged gate and CI must report each quarantined source as a blocking violation of rule source-quarantined that names the source, its error code and its fix. kb_status must not report fresh while a quarantined source remains, and kibi doctor must list it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5256453e499aaeb82f73a8ce5343c0db6e6c786d46cd0da9f558a09936452c02
semantic_inventory:
  - claim_key: CLAIM-EA308B256FA478F1
    claim_text: kb_check, kibi check, the staged gate and CI must report each quarantined source as a blocking violation of rule source-quarantined that names the source, its error code and its fix. kb_status must not report fresh while a quarantined source remains, and kibi doctor must list it
    role: normative
    status: modeled
    span:
      start: 0
      end: 279
logic_claims:
  - CLAIM-EA308B256FA478F1
rationale: 'Sync no longer fails on a quarantined source, so something else has to stop work from moving on with a source missing from the store: check, the staged gate and CI block until it is fixed, status never says fresh, and doctor names it.'
id: REQ-kibi-check-source-quarantined
type: req
---
kb_check, kibi check, the staged gate and CI must report each quarantined source as a blocking violation of rule source-quarantined that names the source, its error code and its fix. kb_status must not report fresh while a quarantined source remains, and kibi doctor must list it.

## Context

Sync no longer fails on a quarantined source, so something else has to stop work from moving on with a source missing from the store: check, the staged gate and CI block until it is fixed, status never says fresh, and doctor names it.

## Why this changed

Sync no longer fails on a source it cannot compile, so the old statement that kb_check names each file sync cannot extract no longer covers a failed ingestion or a drifted pending source; the quarantine rule replaces it for every cause, and its tests prove the blocking and status behaviour.
