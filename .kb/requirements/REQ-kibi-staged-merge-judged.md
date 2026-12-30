---
title: The staged check judges the links a merge commit breaks or drops
status: open
priority: should
tags:
  - check
  - staged
  - merge
semantic_text: kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding. kibi check --staged must report an implements or covered_by link that a merge commit drops.
semantic_clauses:
  - kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding.
  - kibi check --staged must report an implements or covered_by link that a merge commit drops.
rationale: A merge with a dangling link crashed the staged check, and a merge that dropped a firm requirement's code link passed it.
origin:
  kind: agent
  ref: 'Defects reproduced on 2026-12-29: kibi check --staged stopped with an operational error on a merge with a missing link endpoint, and passed a merge that dropped a firm requirement''s code link. Proposed with the fixes. Approved by the owner on 2026-12-29: "Approve both rules".'
  recorded_at: '2026-12-29T04:59:15.429Z'
  approved_by: 'Looted (2026-12-29 chat: Approve both rules)'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fd06dc5fb2d782478acd1f1e1302006f386ef5622347e298d60542d144426efb
semantic_inventory:
  - claim_key: CLAIM-25390C1013867E2D
    claim_text: kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding
    role: normative
    status: modeled
    span:
      start: 0
      end: 99
    subjects:
      - kibi.staged_check.dangling_link_report
  - claim_key: CLAIM-1C20824D0C45AAA3
    claim_text: kibi check --staged must report an implements or covered_by link that a merge commit drops
    role: normative
    status: modeled
    span:
      start: 101
      end: 191
    subjects:
      - kibi.staged_check.merge_dropped_code_link
logic_claims:
  - CLAIM-25390C1013867E2D
  - CLAIM-1C20824D0C45AAA3
id: REQ-kibi-staged-merge-judged
type: req
required_evidence: tested
---
kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding. kibi check --staged must report an implements or covered_by link that a merge commit drops.

## Why

A merge with a dangling link crashed the staged check, and a merge that dropped a firm requirement's code link passed it. Whatever can be enforced at commit is enforced there.

## Source

> Defects reproduced on 2026-12-29: kibi check --staged stopped with an operational error on a merge with a missing link endpoint, and passed a merge that dropped a firm requirement's code link. Proposed with the fixes. Approved by the owner on 2026-12-29: "Approve both rules".
