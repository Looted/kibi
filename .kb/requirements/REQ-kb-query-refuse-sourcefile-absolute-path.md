---
title: kb_query must refuse a sourceFile that is an absolute path outside the workspace with VALIDATION_FAILED, not retryable
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T12:54:13.601Z'
rationale: The KB records only workspace files, so an outside path can never match; an empty answer read as 'nothing is recorded for this file'.
semantic_text: kb_query must refuse a sourceFile that is an absolute path outside the workspace with VALIDATION_FAILED, not retryable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 807a4e1fdf4ac442bcb7b15eb38a3a594ba48eb946d10b50b722b9b9fba1e5ef
semantic_inventory:
  - claim_key: CLAIM-6BA23C97EAE980B7
    claim_text: kb_query must refuse a sourceFile that is an absolute path outside the workspace with VALIDATION_FAILED, not retryable
    role: normative
    status: modeled
    span:
      start: 0
      end: 118
    subjects:
      - kibi.query.source_file_outside_workspace
logic_claims:
  - CLAIM-6BA23C97EAE980B7
id: REQ-kb-query-refuse-sourcefile-absolute-path
type: req
required_evidence: tested
---
kb_query must refuse a sourceFile that is an absolute path outside the workspace with VALIDATION_FAILED, not retryable.

## Context

The KB records only workspace files, so an outside path can never match; an empty answer read as 'nothing is recorded for this file'.
