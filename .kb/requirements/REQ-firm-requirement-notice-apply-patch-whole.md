---
title: The firm-requirement notice for an apply_patch or a whole-file write must name only the symbols whose lines the patch hunks or the changed content touch, as it does for Edit, and treat a patch that adds, deletes or moves a file, or whose lines cannot be found, as touching the whole file
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:09:58.743Z'
rationale: An apply_patch inside a function with no rule told the agent to review the firm rules of every other function in the file.
semantic_text: The firm-requirement notice for an apply_patch or a whole-file write must name only the symbols whose lines the patch hunks or the changed content touch, as it does for Edit, and treat a patch that adds, deletes or moves a file, or whose lines cannot be found, as touching the whole file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1b21cabc71599dc7d12975a8e2cecf13eb31efd92958752b4d57678ebb6694b9
semantic_inventory:
  - claim_key: CLAIM-A34CCC11D53F7903
    claim_text: The firm-requirement notice for an apply_patch or a whole-file write must name only the symbols whose lines the patch hunks or the changed content touch, as it does for Edit
    role: normative
    status: modeled
    span:
      start: 0
      end: 173
    subjects:
      - kibi.firm_requirement_notice.touched_symbols
  - claim_key: CLAIM-BA2AACC3C374A183
    claim_text: treat a patch that adds, deletes or moves a file, or whose lines cannot be found, as touching the whole file
    role: normative
    status: modeled
    span:
      start: 179
      end: 287
    subjects:
      - kibi.firm_requirement_notice.touched_symbols
logic_claims:
  - CLAIM-A34CCC11D53F7903
  - CLAIM-BA2AACC3C374A183
id: REQ-firm-requirement-notice-apply-patch-whole
type: req
required_evidence: tested
---
The firm-requirement notice for an apply_patch or a whole-file write must name only the symbols whose lines the patch hunks or the changed content touch, as it does for Edit, and treat a patch that adds, deletes or moves a file, or whose lines cannot be found, as touching the whole file.

## Context

An apply_patch inside a function with no rule told the agent to review the firm rules of every other function in the file.
