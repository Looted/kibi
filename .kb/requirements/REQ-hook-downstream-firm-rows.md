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
  ref: Owner's approval on 2026-12-12 ("Approve the reworded statement") of the statement "A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first." and that, when the code in view has no indexed terms at all, nothing is filtered.
  approved_by: maintainer
  recorded_at: '2026-12-12T10:07:00.000Z'
rationale: Code that imports a file carries firm requirements the reader of the file never sees, so an agent changing a shared module broke what its consumers promise; the hook named requirements only for the code itself, and a requirement a read row already named was then repeated by the edit note, or the reverse. Requirements of importers that share no term with the code in view filled the free row slots as noise, so only one that shares a meaningful term is shown; when the code in view has no terms at all, nothing is filtered.
semantic_text: A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.
logic_claims:
  - CLAIM-AF8E0B2A764EAAAB
  - CLAIM-5D5CF4FBD9481BA3
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_inventory:
  - claim_key: CLAIM-AF8E0B2A764EAAAB
    claim_text: A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited
    role: normative
    status: modeled
    span:
      start: 0
      end: 221
    subjects:
      - kibi.host.read_rows
  - claim_key: CLAIM-5D5CF4FBD9481BA3
    claim_text: within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first
    role: descriptive
    status: modeled
    span:
      start: 223
      end: 372
    subjects:
      - kibi.host.read_rows
semantic_source_hash: 93bf51eeb591fc9a6a455c3be22ba23b9fa5195d1b3ac7f8400c269bcf468730
id: REQ-hook-downstream-firm-rows
type: req
semantic_clauses:
  - A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited
  - within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first
---
A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first.

## Context

Code that imports a file carries firm requirements the reader of the file never sees, so an agent changing a shared module broke what its consumers promise; the hook named requirements only for the code itself, and a requirement a read row already named was then repeated by the edit note, or the reverse. Requirements of importers that share no term with the code in view filled the free row slots as noise, so only one that shares a meaningful term is shown; when the code in view has no terms at all, nothing is filtered.

## Source

> Owner's approval on 2026-12-12 ("Approve the reworded statement") of the statement "A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, when it shares at least one meaningful term with the code in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first." and that, when the code in view has no indexed terms at all, nothing is filtered.
