---
title: An ADR's evidence level comes from its scenario receipts and claim certificates
status: open
priority: should
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:24:44.686Z'
rationale: A decision that states an invariant is only worth trusting when something re-checks it, so a link to a scenario or a test must not count as evidence.
semantic_text: Kibi must grade an ADR as tested only when every scenario that specifies it has fresh passing end-to-end receipts. Kibi must grade an ADR as proved only when it is tested and a derived certificate binding decides every applicable claim. An ADR without required_evidence must default to tested when it is firm and to unverified otherwise. Kibi must keep the claim fields, the exemption fields, required_evidence and the traceability links of an ADR through sync and upsert.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 45fbe5383af273d3d4dceaa78f1e3bd6a6ab97316224a204cbe35ff7afe0b81e
semantic_inventory:
  - claim_key: CLAIM-08C162A70F5685AF
    claim_text: Kibi must grade an ADR as tested only when every scenario that specifies it has fresh passing end-to-end receipts
    role: normative
    status: modeled
    span:
      start: 0
      end: 113
    subjects:
      - kibi.adr_evidence
  - claim_key: CLAIM-EA5C0FDFC1B91835
    claim_text: Kibi must grade an ADR as proved only when it is tested and a derived certificate binding decides every applicable claim
    role: normative
    status: modeled
    span:
      start: 115
      end: 235
    subjects:
      - kibi.adr_evidence
  - claim_key: CLAIM-D7956FEA59DD097D
    claim_text: An ADR without required_evidence must default to tested when it is firm and to unverified otherwise
    role: normative
    status: modeled
    span:
      start: 237
      end: 336
    subjects:
      - kibi.adr_evidence
  - claim_key: CLAIM-8DB6586A9EFBC908
    claim_text: Kibi must keep the claim fields, the exemption fields, required_evidence and the traceability links of an ADR through sync and upsert
    role: normative
    status: modeled
    span:
      start: 338
      end: 471
    subjects:
      - kibi.adr_evidence
logic_claims:
  - CLAIM-08C162A70F5685AF
  - CLAIM-EA5C0FDFC1B91835
  - CLAIM-D7956FEA59DD097D
  - CLAIM-8DB6586A9EFBC908
id: REQ-kibi-adr-evidence-ladder
type: req
approved_by: maintainer
required_evidence: tested
---
Kibi must grade an ADR as tested only when every scenario that specifies it has fresh passing end-to-end receipts. Kibi must grade an ADR as proved only when it is tested and a derived certificate binding decides every applicable claim. An ADR without required_evidence must default to tested when it is firm and to unverified otherwise. Kibi must keep the claim fields, the exemption fields, required_evidence and the traceability links of an ADR through sync and upsert.

## Context

A decision that states an invariant is only worth trusting when something re-checks it, so a link to a scenario or a test must not count as evidence.
