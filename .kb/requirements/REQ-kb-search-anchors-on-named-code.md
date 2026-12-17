---
title: A kb_search question that names recorded code is searched with that code's files as sourceLocations
status: open
priority: should
required_evidence: tested
tags:
  - search
semantic_text: A kb_search question that names a symbol the knowledge base records, or a file a recorded symbol lives in, and passes no sourceLocations, shall be searched with the files those names resolve to as its sourceLocations. A kb_search question that names a recorded symbol living in several files, with none of those files named, shall resolve to no file. A kb_search result shall list the files its question resolved to in queryAnalysis.inferredSourceLocations.
rationale: A question that named a function but passed no file was ranked by its words alone, so the requirements linked to the function's file were named as governing only when the file was passed as sourceLocations.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: da1d8efc3b497b1c1789c6a56d0b4cfcbf422ed5bb94a40074bb35245a2f00e2
semantic_inventory:
  - claim_key: CLAIM-4375F1A3563DCE16
    claim_text: A kb_search question that names a symbol the knowledge base records, or a file a recorded symbol lives in, and passes no sourceLocations, shall be searched with the files those names resolve to as its sourceLocations
    role: normative
    status: modeled
    span:
      start: 0
      end: 216
  - claim_key: CLAIM-41DBA46E7E457993
    claim_text: A kb_search question that names a recorded symbol living in several files, with none of those files named, shall resolve to no file
    role: normative
    status: modeled
    span:
      start: 218
      end: 349
  - claim_key: CLAIM-CD06F6A8D9ECB89F
    claim_text: A kb_search result shall list the files its question resolved to in queryAnalysis.inferredSourceLocations
    role: normative
    status: modeled
    span:
      start: 351
      end: 456
logic_claims:
  - CLAIM-4375F1A3563DCE16
  - CLAIM-41DBA46E7E457993
  - CLAIM-CD06F6A8D9ECB89F
origin:
  kind: agent
  ref: 'Statement approved as written on 2026-12-11: "Approve both as written".'
  approved_by: maintainer
  recorded_at: '2026-12-11T14:51:22.329Z'
id: REQ-kb-search-anchors-on-named-code
type: req
---
A kb_search question that names a symbol the knowledge base records, or a file a recorded symbol lives in, and passes no sourceLocations, shall be searched with the files those names resolve to as its sourceLocations. A kb_search question that names a recorded symbol living in several files, with none of those files named, shall resolve to no file. A kb_search result shall list the files its question resolved to in queryAnalysis.inferredSourceLocations.

## Context

A question that named a function but passed no file was ranked by its words alone, so the requirements linked to the function's file were named as governing only when the file was passed as sourceLocations.

## Source

> A question that named a function but passed no file was ranked by its words alone, so the requirements linked to the function's file were named as governing only when the file was passed as sourceLocations.
