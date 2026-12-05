---
title: A keeps receipt is accepted only for the firm requirement's current statement, shown in full
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - firmness
  - hooks
  - check
semantic_text: kb_review_firm_edit must refuse a keeps verdict unless the review carries the version of the requirement's current statement, and its refusal must show the full current statement with that version. A firm-edit note in any harness, and the commit gate's firm-edit finding, must show the full current statement of each firm requirement they name with its version, and say that keeps means the code after the edit does everything the statement says.
rationale: In the Dec 2 2026 benchmark wrong-record arc, agents that went straight to the edit filed keeps receipts against a firm requirement the code already contradicted, because the edit note never showed them that requirement's statement.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer-approved statement (2026-12-02, decision card "Approve the new firm rule for keeps receipts as worded?", option "Approve as worded", 12:01Z): "kb_review_firm_edit must refuse a keeps verdict unless the review carries the version of the requirement''s current statement, and its refusal must show the full current statement with that version. A firm-edit note in any harness, and the commit gate''s firm-edit finding, must show the full current statement of each firm requirement they name with its version, and say that keeps means the code after the edit does everything the statement says."'
  recorded_at: '2026-12-02T12:13:22.957Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 287d8379d31e62883d30ab0f80295d9c40a383639388c442b125b831fdedd566
semantic_inventory:
  - claim_key: CLAIM-114C372AAB98BDBD
    claim_text: kb_review_firm_edit must refuse a keeps verdict unless the review carries the version of the requirement's current statement
    role: exception
    status: modeled
    span:
      start: 0
      end: 124
  - claim_key: CLAIM-4AA6FD6DF69D8B86
    claim_text: its refusal must show the full current statement with that version
    role: normative
    status: modeled
    span:
      start: 130
      end: 196
  - claim_key: CLAIM-B0C6B4DB13DAE1AE
    claim_text: A firm-edit note in any harness, and the commit gate's firm-edit finding, must show the full current statement of each firm requirement they name with its version, and say that keeps means the code after the edit does everything the statement says
    role: normative
    status: modeled
    span:
      start: 198
      end: 445
logic_claims:
  - CLAIM-114C372AAB98BDBD
  - CLAIM-4AA6FD6DF69D8B86
  - CLAIM-B0C6B4DB13DAE1AE
id: REQ-firm-edit-keeps-attests-statement
type: req
---
kb_review_firm_edit must refuse a keeps verdict unless the review carries the version of the requirement's current statement, and its refusal must show the full current statement with that version. A firm-edit note in any harness, and the commit gate's firm-edit finding, must show the full current statement of each firm requirement they name with its version, and say that keeps means the code after the edit does everything the statement says.

## Context

In the Dec 2 2026 benchmark drift run, one arc gave every arm a firm requirement that was out of date: it still said a default webhook secret stays in place, while the code, its tests and the repository's changeset said the default had been removed. Agents that searched the knowledge base before editing raised the stale record in every attempt. Agents that went straight to the edit got the firm-edit note, which quoted only the lead requirement's claims, so they never saw the stale statement; they filed keeps receipts with notes about their own diff ("doc string only; schema unchanged") against a requirement the code contradicted, and the stale record stayed. A keeps verdict now means the code after the edit does everything the statement says, every part, and not only that the edit left the rule's code alone. The version is the first eight hex digits of the statement hash a receipt is already bound to; a review can carry it only after Kibi showed the agent the full statement (in a firm-edit note, the commit gate's finding, or the refusal itself), so a receipt always attests text the agent was shown. When this edit makes any part of the statement false, the verdict is changes, and the agent names the part to the person and proposes superseding the requirement. When the code before the edit already said otherwise, the record may be stale, and the agent records that with the contradicted verdict instead (REQ-firm-requirement-contradicted). The version is case-insensitive and surrounding spaces are ignored; a changes verdict needs none.

## Source

> Maintainer-approved statement (2026-12-02, decision card "Approve the new firm rule for keeps receipts as worded?", option "Approve as worded", 12:01Z): "kb_review_firm_edit must refuse a keeps verdict unless the review carries the version of the requirement's current statement, and its refusal must show the full current statement with that version. A firm-edit note in any harness, and the commit gate's firm-edit finding, must show the full current statement of each firm requirement they name with its version, and say that keeps means the code after the edit does everything the statement says."
