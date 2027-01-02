---
title: Modeled claim values that differ only in symbols must get different fact ids, and a value of letters, digits, spaces, dots, underscores and hyphens must keep its id
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T09:49:22.047Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: Two facts with one id overwrite each other, and ids already minted for ordinary values must stay where stored facts and links point.
semantic_text: Modeled claim values that differ only in symbols must get different fact ids, and a value of letters, digits, spaces, dots, underscores and hyphens must keep its id.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bc5229fef7e0f97f73d44ae58acb2157192915f21032e3557859a3a1193d8301
semantic_inventory:
  - claim_key: CLAIM-B92F2216E830481D
    claim_text: Modeled claim values that differ only in symbols must get different fact ids, and a value of letters, digits, spaces, dots, underscores and hyphens must keep its id
    role: normative
    status: modeled
    span:
      start: 0
      end: 164
    subjects:
      - kibi.modeling.value_token
logic_claims:
  - CLAIM-B92F2216E830481D
id: REQ-modeled-claim-values-differ-only-symbols
type: req
required_evidence: tested
---
Modeled claim values that differ only in symbols must get different fact ids, and a value of letters, digits, spaces, dots, underscores and hyphens must keep its id.

## Context

Two facts with one id overwrite each other, and ids already minted for ordinary values must stay where stored facts and links point.
