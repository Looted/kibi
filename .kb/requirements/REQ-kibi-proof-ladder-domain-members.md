---
title: The proof ladder holds a domain-bound requirement to the members the code holds
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - proof
semantic_text: Kibi's proof ladder reports a requirement bound to a code-read domain as below tested while the code has a member its fact does not name, the domain cannot be read, or a named member has no case witness from a passing, fresh receipt.
rationale: A blocking check finding alone left kb_coverage calling a requirement tested while the code had a member nothing covered.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f4e9440ffb966189527f0c7862e80a5114d39318f15e97a5f6f48341faeee71a
semantic_inventory:
  - claim_key: CLAIM-BA4CBB09A4F269A5
    claim_text: Kibi's proof ladder reports a requirement bound to a code-read domain as below tested while the code has a member its fact does not name, the domain cannot be read, or a named member has no case witness from a passing, fresh receipt
    role: normative
    status: modeled
    span:
      start: 0
      end: 232
    subjects:
      - kibi.domain_proof_ladder
logic_claims:
  - CLAIM-BA4CBB09A4F269A5
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T18:37:33.507Z'
id: REQ-kibi-proof-ladder-domain-members
type: req
---
Kibi's proof ladder reports a requirement bound to a code-read domain as below tested while the code has a member its fact does not name, the domain cannot be read, or a named member has no case witness from a passing, fresh receipt.

## Context

A blocking check finding alone left kb_coverage, proofStatus and evidenceLevel calling a requirement tested while the code had a member nothing covered. The maintainer asked that the proof itself hold the requirement below tested. It refines REQ-kibi-check-domain-member-coverage.
