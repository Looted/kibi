---
title: Kibi must read back a numeric entity property as the number that was written, including a negative one, and must refuse NaN and the infinities with an error that names the value
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:49:29.593Z'
rationale: SWI-Prolog lexes =- as one operator and reads NaN and Infinity as variables, so a number written without this either fails to store or is not the number that was sent.
semantic_text: Kibi must read back a numeric entity property as the number that was written, including a negative one, and must refuse NaN and the infinities with an error that names the value.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e8d665c215770bf306ccd4fbc86d0ec2d76c08ee2d5135b194f64abbbe450b35
semantic_inventory:
  - claim_key: CLAIM-D81B2765074B7A08
    claim_text: Kibi must read back a numeric entity property as the number that was written, including a negative one, and must refuse NaN and the infinities with an error that names the value
    role: normative
    status: modeled
    span:
      start: 0
      end: 177
    subjects:
      - kibi.store.numeric_property
logic_claims:
  - CLAIM-D81B2765074B7A08
id: REQ-kibi-read-back-numeric-entity-property
type: req
required_evidence: tested
approved_by: maintainer
---
Kibi must read back a numeric entity property as the number that was written, including a negative one, and must refuse NaN and the infinities with an error that names the value.

## Context

SWI-Prolog lexes =- as one operator and reads NaN and Infinity as variables, so a number written without this either fails to store or is not the number that was sent.
