---
title: A planned link waits only for an unwritten declaration
status: open
priority: should
required_evidence: tested
semantic_text: kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name; kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending.
semantic_clauses:
  - kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name
  - kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending
rationale: A link to code not written yet must not hide a wrong or ambiguous name, and only the extractor can say that the code now exists.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6f8c4a05e0ed7ed46b8dc119addaebe6d2daa13096ef89a0ac8b9f7749bee14c
semantic_inventory:
  - claim_key: CLAIM-7FD1FA202B587524
    claim_text: kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name
    role: normative
    status: modeled
    span:
      start: 0
      end: 284
  - claim_key: CLAIM-769B55369A3FD5FC
    claim_text: kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending
    role: normative
    status: modeled
    span:
      start: 286
      end: 566
logic_claims:
  - CLAIM-7FD1FA202B587524
  - CLAIM-769B55369A3FD5FC
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-29T21:12:17.442Z'
  ref: 'Maintainer decision, 2026-12-30, choosing "Approve both" for the statement: "kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name; kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending."'
id: REQ-kibi-planned-symbol-link
type: req
---
kb_upsert must record an implementedBy entry marked planned as a pending symbol only when its source file, inside the workspace and outside .kb/, does not exist yet and a symbol extractor reads that file type, or exists and its extractor reads it and finds no declaration of that name; kibi sync --refresh-symbol-coordinates must make a pending symbol active only when it gets coordinates and the extractor resolves its name to a declaration that an implements link may name, so a name that several declarations share, or that only the file text holds, stays pending.

## Context

A link to code not written yet must not hide a wrong or ambiguous name, and only the extractor can say that the code now exists.
