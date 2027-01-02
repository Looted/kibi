---
title: Comparing a schema across two Git trees uses the base tree's plugins
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2027-01-01, on how the commit check reads and compares a schema: "Approve both rules"'
  recorded_at: '2027-01-01T10:12:49.277Z'
rationale: A change must not pick the reader that judges it, and a change in one database's definition must not hide behind another's.
semantic_text: A comparison of a schema across two Git trees must use the plugins the base tree lists, or those of the changed tree when the base lists none. The hash of a schema object must cover its definition in every kibi.schemas entry that runs its file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7fa66f03aa4af3250a6149e616e6aede89e6020abfb00a970e90d55d292dfddf
semantic_inventory:
  - claim_key: CLAIM-DC563F424583CFB1
    claim_text: A comparison of a schema across two Git trees must use the plugins the base tree lists, or those of the changed tree when the base lists none
    role: normative
    status: modeled
    span:
      start: 0
      end: 141
    subjects:
      - kibi.schema_tree
  - claim_key: CLAIM-56D083CCC2EF6183
    claim_text: The hash of a schema object must cover its definition in every kibi.schemas entry that runs its file
    role: normative
    status: modeled
    span:
      start: 143
      end: 243
    subjects:
      - kibi.schema_tree
logic_claims:
  - CLAIM-DC563F424583CFB1
  - CLAIM-56D083CCC2EF6183
id: REQ-comparison-schema-across-two-git-trees
type: req
required_evidence: tested
---
A comparison of a schema across two Git trees must use the plugins the base tree lists, or those of the changed tree when the base lists none. The hash of a schema object must cover its definition in every kibi.schemas entry that runs its file.

## Context

A change must not pick the reader that judges it, and a change in one database's definition must not hide behind another's.
