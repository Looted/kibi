---
title: The main mutation lane mutates each unit of its gate in exactly one CI job
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - mutation
  - testing
text_ref: stryker.conf.mjs
semantic_text: The main mutation lane must mutate each unit of its gate in exactly one CI job.
rationale: A job that outgrows the 240-minute timeout is cancelled and writes no report, so its survivors are never measured; the partition must neither drop a unit nor mutate one twice.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6236a13a5035ce97a4f37d1591becf156b2dda2099949c81a9615ca7bfc04ab3
semantic_inventory:
  - claim_key: CLAIM-C32E14C05BE890EB
    claim_text: The main mutation lane must mutate each unit of its gate in exactly one CI job
    role: normative
    status: modeled
    span:
      start: 0
      end: 78
logic_claims:
  - CLAIM-C32E14C05BE890EB
origin:
  kind: human
  ref: 'Maintainer decision, 2026-12-20: Approve as worded (requirement for the main mutation lane job split).'
  approved_by: maintainer
  recorded_at: '2026-12-20T06:30:19.194Z'
id: REQ-mutation-lane-job-partition
type: req
semantic_clauses:
  - The main mutation lane must mutate each unit of its gate in exactly one CI job.
approval_ref: 'Dec 20 2026 decision: Approve as worded'
firmness: default
---
The main mutation lane must mutate each unit of its gate in exactly one CI job.

## Context

A job that outgrows the 240-minute timeout is cancelled and writes no report, so its survivors are never measured; the partition must neither drop a unit nor mutate one twice.
