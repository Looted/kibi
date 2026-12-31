---
title: kb_upsert links implementing code from a requirement write
status: open
firmness: default
priority: must
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-30, choosing "Approve both" for the statement: "kb_upsert of a requirement must accept implementedBy entries that name a source file and a symbol, and record an implements link to the requirement from the symbol each entry resolves to. An implementedBy entry must resolve to exactly one declaration in that file that kb_upsert accepts as a granular symbol link. An entry that resolves to no symbol or to several must be refused with the candidate symbols, except an entry marked planned whose declaration is not written yet, which is recorded as a pending symbol. An implementedBy entry must never be recorded as a link from a whole file."'
  approved_by: maintainer
  recorded_at: '2026-12-30T05:46:43.588Z'
tags:
  - mutation
  - traceability
  - mcp
rationale: 'The maintainer chose "Approve both" to allow planned links for code that is not written yet, as REQ-kibi-planned-symbol-link requires: a requirement write may name a declaration before it exists, so that one entry is recorded as a pending symbol instead of being refused. Agents writing a requirement had to send a second kb_upsert per symbol to link the code, and in benchmark runs they often skipped it or linked whole files, which left requirements without implements links.'
semantic_text: kb_upsert of a requirement must accept implementedBy entries that name a source file and a symbol, and record an implements link to the requirement from the symbol each entry resolves to. An implementedBy entry must resolve to exactly one declaration in that file that kb_upsert accepts as a granular symbol link. An entry that resolves to no symbol or to several must be refused with the candidate symbols, except an entry marked planned whose declaration is not written yet, which is recorded as a pending symbol. An implementedBy entry must never be recorded as a link from a whole file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bc0c6a955608ca475077be97460df3aee6167b758ca551dcefc3ded6353f475c
semantic_inventory:
  - claim_key: CLAIM-17880F690040682E
    claim_text: kb_upsert of a requirement must accept implementedBy entries that name a source file and a symbol, and record an implements link to the requirement from the symbol each entry resolves to
    role: normative
    status: modeled
    span:
      start: 0
      end: 186
  - claim_key: CLAIM-307BAC8645B9F6A2
    claim_text: An implementedBy entry must resolve to exactly one declaration in that file that kb_upsert accepts as a granular symbol link
    role: normative
    status: modeled
    span:
      start: 188
      end: 312
  - claim_key: CLAIM-9F5AB73226992E08
    claim_text: An entry that resolves to no symbol or to several must be refused with the candidate symbols, except an entry marked planned whose declaration is not written yet, which is recorded as a pending symbol
    role: exception
    status: modeled
    span:
      start: 314
      end: 514
  - claim_key: CLAIM-8E62FF757DE7638F
    claim_text: An implementedBy entry must never be recorded as a link from a whole file
    role: normative
    status: modeled
    span:
      start: 516
      end: 589
logic_claims:
  - CLAIM-17880F690040682E
  - CLAIM-307BAC8645B9F6A2
  - CLAIM-9F5AB73226992E08
  - CLAIM-8E62FF757DE7638F
id: REQ-kb-upsert-implemented-by-v2
type: req
---
kb_upsert of a requirement must accept implementedBy entries that name a source file and a symbol, and record an implements link to the requirement from the symbol each entry resolves to. An implementedBy entry must resolve to exactly one declaration in that file that kb_upsert accepts as a granular symbol link. An entry that resolves to no symbol or to several must be refused with the candidate symbols, except an entry marked planned whose declaration is not written yet, which is recorded as a pending symbol. An implementedBy entry must never be recorded as a link from a whole file.

## Why this changed

The maintainer chose "Approve both" to allow planned links for code that is not written yet, as REQ-kibi-planned-symbol-link requires: a requirement write may name a declaration before it exists, so that one entry is recorded as a pending symbol instead of being refused. Agents writing a requirement had to send a second kb_upsert per symbol to link the code, and in benchmark runs they often skipped it or linked whole files, which left requirements without implements links.

## Context

Recording a requirement and linking the code that implements it were separate writes, so agents paid an extra round trip per symbol and often stopped after the requirement. implementedBy lets the requirement write name the file and symbol directly. Each entry must resolve to one granular declaration through the same check kb_upsert applies to symbol links, and a miss is refused with the candidates so one resend fixes it. Whole-file links stay impossible, as everywhere else in Kibi.

## Source

> Maintainer decision, 2026-12-30, choosing "Approve both" for the statement: "kb_upsert of a requirement must accept implementedBy entries that name a source file and a symbol, and record an implements link to the requirement from the symbol each entry resolves to. An implementedBy entry must resolve to exactly one declaration in that file that kb_upsert accepts as a granular symbol link. An entry that resolves to no symbol or to several must be refused with the candidate symbols, except an entry marked planned whose declaration is not written yet, which is recorded as a pending symbol. An implementedBy entry must never be recorded as a link from a whole file."
