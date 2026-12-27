---
title: Latest knowledge base schema version
status: open
priority: must
firmness: default
semantic_text: The latest knowledge base schema version shall be 24.
semantic_clauses:
  - The latest knowledge base schema version shall be 24.
tags:
  - proof
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn''t have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-25, approving the Kibi level statements, whose statement 4 adds the schema 20 upgrade: "Approve all as written". Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let''s do the no-brainer ones." Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so every Kibi on a project upgrades together. Maintainer decision, 2026-12-18, approving schema 23 for the domain_source field of a set fact, so the domain coverage check rolls out hard: "Approve schema 23". Maintainer decision, 2026-12-26, approving schema 24, which reports claims grounded on undefined or archived subjects, and the subject hygiene requirements: "Approve schema 24 and the 4 rules"'
  approved_by: maintainer
  recorded_at: '2026-12-26T18:20:53.000Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0212b8bfedac974de496d20c4865f34bcb152d6756df020c445b5aa4a125320e
semantic_inventory:
  - claim_key: CLAIM-4BC5203ABDC34F25
    claim_text: The latest knowledge base schema version shall be 24
    role: normative
    status: modeled
    span:
      start: 0
      end: 52
logic_claims:
  - CLAIM-4BC5203ABDC34F25
id: REQ-kibi-latest-kb-schema-version
type: req
required_evidence: tested
rationale: packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.
---
The latest knowledge base schema version shall be 24.

## Context

packages/cli/src/utils/schema-version.ts holds the schema version kibi migrate brings a knowledge base to. It is stated here so it is proved against the constant.

## Source

> Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?" Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-25, approving the Kibi level statements, whose statement 4 adds the schema 20 upgrade: "Approve all as written". Maintainer decision, 2026-12-08, approving schema 21, which lets a requirement record what it rests on: "Ok, let's do the no-brainer ones." Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so every Kibi on a project upgrades together. Maintainer decision, 2026-12-18, approving schema 23 for the domain_source field of a set fact, so the domain coverage check rolls out hard: "Approve schema 23". Maintainer decision, 2026-12-26, approving schema 24, which reports claims grounded on undefined or archived subjects, and the subject hygiene requirements: "Approve schema 24 and the 4 rules"
