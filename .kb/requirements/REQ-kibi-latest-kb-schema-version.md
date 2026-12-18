---
title: Latest knowledge base schema version
status: open
priority: must
firmness: default
semantic_text: The latest knowledge base schema version shall be 23.
semantic_clauses:
  - The latest knowledge base schema version shall be 23.
tags:
  - proof
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn''t have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-25, approving the Kibi level statements, whose statement 4 adds the schema 20 upgrade: "Approve all as written". Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let''s do the no-brainer ones." Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so every Kibi on a project upgrades together. Maintainer rule relayed in the session task, 2026-12-18: a change to the shape of the records ships with a KB schema bump and a hard rollout, here schema 23 for the domain_source field of a set fact.'
  recorded_at: '2026-12-18T14:57:06.272Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bcb70a31561a7fa59d88828786375cb2406b069ea334042a161c9316fb9db9e7
semantic_inventory:
  - claim_key: CLAIM-B99449B4A68C8D41
    claim_text: The latest knowledge base schema version shall be 23
    role: normative
    status: modeled
    span:
      start: 0
      end: 52
logic_claims:
  - CLAIM-B99449B4A68C8D41
id: REQ-kibi-latest-kb-schema-version
type: req
required_evidence: tested
rationale: packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.
---
The latest knowledge base schema version shall be 23.

## Context

packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.

## Source

> Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-25, approving the Kibi level statements, whose statement 4 adds the schema 20 upgrade: "Approve all as written". Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let's do the no-brainer ones." Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so every Kibi on a project upgrades together. Maintainer rule relayed in the session task, 2026-12-18: a change to the shape of the records ships with a KB schema bump and a hard rollout, here schema 23 for the domain_source field of a set fact.
