---
title: kb_record refuses a code entry that names only a file and lists the file's declarations
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - capture
  - agent-writes
origin:
  kind: human
  ref: 'Owner-approved change relayed on 2026-12-13, after the approval of the four statements: "kb_record must refuse a code entry that names only a file, never linking it to a declaration it picked, and the refusal and its retry input must list that file''s declarations, even when the file has only one."'
  approved_by: maintainer
  recorded_at: '2026-12-13T17:53:00.000Z'
rationale: 'A file with one declaration is not evidence that the declaration implements the rule: the person or agent who knows the rule names the declaration.'
semantic_text: kb_record must refuse a code entry that names only a file, never linking it to a declaration it picked, and the refusal and its retry input must list that file's declarations, even when the file has only one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ee65c8f936bc3ef0138e121a56582aa387a3930580807a6889b357898bbc1202
semantic_inventory:
  - claim_key: CLAIM-B4B6E857B6A69D43
    claim_text: kb_record must refuse a code entry that names only a file, never linking it to a declaration it picked, and the refusal and its retry input must list that file's declarations, even when the file has only one
    role: normative
    status: modeled
    span:
      start: 0
      end: 207
logic_claims:
  - CLAIM-B4B6E857B6A69D43
id: REQ-kb-record-code-needs-symbol
type: req
---
kb_record must refuse a code entry that names only a file, never linking it to a declaration it picked, and the refusal and its retry input must list that file's declarations, even when the file has only one.

## Context

A file with one declaration is not evidence that the declaration implements the rule: the person or agent who knows the rule names the declaration.

## Source

> kb_record must refuse a code entry that names only a file, never linking it to a declaration it picked, and the refusal and its retry input must list that file's declarations, even when the file has only one.

Owner-approved code change, 2026-12-13, relayed by the coordinator.
