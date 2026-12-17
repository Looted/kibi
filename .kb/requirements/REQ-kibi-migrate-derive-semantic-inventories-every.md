---
title: kibi migrate must derive semantic inventories for every requirement that the HEAD commit does not…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-16T23:49:43.692Z'
rationale: Requirements added since the last commit were migrated without inventories, so the first sync after the upgrade failed on them.
semantic_text: kibi migrate must derive semantic inventories for every requirement that the HEAD commit does not contain, as well as for those whose content demands one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 05d16b50a7723c497c8250825fa01cfe74560835e62f59f226ae11cbaa7db7a7
semantic_inventory:
  - claim_key: CLAIM-006B01B48EC5AAA7
    claim_text: kibi migrate must derive semantic inventories for every requirement that the HEAD commit does not contain, as well as for those whose content demands one
    role: normative
    status: modeled
    span:
      start: 0
      end: 153
    subjects:
      - kibi.migration.inventory_derivation
logic_claims:
  - CLAIM-006B01B48EC5AAA7
id: REQ-kibi-migrate-derive-semantic-inventories-every
type: req
required_evidence: tested
---
kibi migrate must derive semantic inventories for every requirement that the HEAD commit does not contain, as well as for those whose content demands one.

## Context

Requirements added since the last commit were migrated without inventories, so the first sync after the upgrade failed on them.
