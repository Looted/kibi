---
title: Latest knowledge base schema version
status: open
priority: must
firmness: default
semantic_text: The latest knowledge base schema version shall be 21.
semantic_clauses:
  - The latest knowledge base schema version shall be 21.
tags:
  - proof
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn''t have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-25, approving the Kibi level statements, whose statement 4 adds the schema 20 upgrade: "Approve all as written". Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let''s do the no-brainer ones."'
  recorded_at: '2026-12-08T17:17:59.718Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0ac7ac5e6031340f4617d932c23eabfb0bae84874cdca37e7468cdd2a479a09f
semantic_inventory:
  - claim_key: CLAIM-0E6E3040E714EF10
    claim_text: The latest knowledge base schema version shall be 21
    role: normative
    status: modeled
    span:
      start: 0
      end: 52
logic_claims:
  - CLAIM-0E6E3040E714EF10
id: REQ-kibi-latest-kb-schema-version
type: req
required_evidence: tested
rationale: packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.
---
The latest knowledge base schema version shall be 21.

## Context

packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.

## Source

Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?"
