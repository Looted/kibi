---
title: The staged gate must use a projection cache only when it is valid, and fall back to a full projection otherwise
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-18, approving the staged gate projection cache requirements: "Approved"'
  approved_by: maintainer
  recorded_at: '2026-12-18T17:09:43.210Z'
tags:
  - check
  - staged
  - performance
rationale: A cache of another key, or one that is missing, damaged, partial or mismatched, would give a scratch store that differs from a fresh projection and so a wrong check result. The cache is keyed by the Prolog core sources, SWI-Prolog, the Kibi package versions and the projection version, and its files are written atomically so an interrupted run never leaves a half-written cache that a later run would trust. They sit in a directory private to the user (mode 0700, not a symbolic link, owned by that user) under the per-user Kibi cache, outside the branch store; a directory that is not private is no place for a cache and the gate projects in full without one.
semantic_text: The staged gate must use a cached projection snapshot only when it was written for the same SWI-Prolog, Kibi version, Prolog core and cache version and is present, readable, complete and matches its manifest, must write the cache files atomically, and must otherwise fall back to a full projection and rewrite the cache.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 737aee9e5e548e67f981fa9cbac54936833545548d38f5e0eff32372e6119379
semantic_inventory:
  - claim_key: CLAIM-1F601B007EEF00FD
    claim_text: The staged gate must use a cached projection snapshot only when it was written for the same SWI-Prolog, Kibi version, Prolog core and cache version and is present, readable, complete and matches its manifest, must write the cache files atomically, and must otherwise fall back to a full projection and rewrite the cache
    role: normative
    status: modeled
    span:
      start: 0
      end: 319
logic_claims:
  - CLAIM-1F601B007EEF00FD
id: REQ-staged-gate-projection-cache-validity
type: req
required_evidence: tested
---
The staged gate must use a cached projection snapshot only when it was written for the same SWI-Prolog, Kibi version, Prolog core and cache version and is present, readable, complete and matches its manifest, must write the cache files atomically, and must otherwise fall back to a full projection and rewrite the cache.

## Context

A cache of another key, or one that is missing, damaged, partial or mismatched, would give a scratch store that differs from a fresh projection and so a wrong check result. The cache is keyed by the Prolog core sources, SWI-Prolog, the Kibi package versions and the projection version, and its files are written atomically so an interrupted run never leaves a half-written cache that a later run would trust. They sit in a directory private to the user (mode 0700, not a symbolic link, owned by that user) under the per-user Kibi cache, outside the branch store; a directory that is not private is no place for a cache and the gate projects in full without one.

## Source

> Maintainer decision, 2026-12-18, approving the staged gate projection cache requirements: "Approved"
