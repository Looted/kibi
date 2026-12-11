---
title: Read and pre-edit hooks show firm requirements of code that imports the file
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - hooks
  - read-rows
origin:
  kind: human
  ref: 'Owner''s approval on 2026-12-11 of the statement "A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.": "Approve as written".'
  approved_by: maintainer
  recorded_at: '2026-12-11T17:55:00.000Z'
rationale: Code that imports a file carries firm requirements the reader of the file never sees, so an agent changing a shared module broke what its consumers promise; the hook named requirements only for the code itself, and a requirement a read row already named was then repeated by the edit note, or the reverse.
semantic_text: A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.
logic_claims:
  - CLAIM-C73F53087FB4C354
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_inventory:
  - claim_key: CLAIM-C73F53087FB4C354
    claim_text: A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first
    role: normative
    status: modeled
    span:
      start: 0
      end: 289
    subjects:
      - kibi.host.read_rows
semantic_source_hash: c439f9a190f1931d80dc353e916f0675dfd070fc82cf719ce57956ce55a3cec1
id: REQ-hook-downstream-firm-rows
type: req
---
A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.

## Context

Code that imports a file carries firm requirements the reader of the file never sees, so an agent changing a shared module broke what its consumers promise; the hook named requirements only for the code itself, and a requirement a read row already named was then repeated by the edit note, or the reverse.

## Source

> Owner's approval on 2026-12-11 of the statement "A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.": "Approve as written".
