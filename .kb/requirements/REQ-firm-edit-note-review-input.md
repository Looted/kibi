---
title: Firm-edit notes in every harness hand the agent the kb_review_firm_edit input for the touched symbols
status: open
priority: should
required_evidence: tested
tags:
  - hooks
  - firmness
  - cost
semantic_text: When a pre-edit hook in any harness tells the agent that an edit changes code implementing a current firm requirement, the note must include the kb_review_firm_edit input for each touched symbol (requirement id, source file, symbol; at most four spelled out, the rest counted), with the verdict, the note and the statement version left for the agent to fill in.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-01, approving the write-path cost statements as worded: "Approve both as worded" (decision card, 21:19Z). Requested as: "if we can reduce the cost by being smart about doing things, that''s fine. But if we are cutting cost while also cutting precision, then I would be careful there."'
  recorded_at: '2026-12-01T21:31:40.208Z'
rationale: 'In the Nov 26 benchmark rerun, 11 of 35 first kb_review_firm_edit calls failed and were retried: in 7 the agent guessed the input shape because the tool schema was not loaded yet, in 3 it named the enclosing function instead of the symbol the requirement is linked to, and in 1 it put requestQuote outside the review entry. Each retry cost a full turn, and turns drive the cost of a work step. The note now names the exact requirement, file and symbol. The verdict and the note stay the agent''s judgment, so the receipt means what it meant before.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0a37afef1a28602af39a705279ebbfe70138f42a7f33cc78b7e91a526294cd9c
semantic_inventory:
  - claim_key: CLAIM-494C9C6E08E69D31
    claim_text: When a pre-edit hook in any harness tells the agent that an edit changes code implementing a current firm requirement, the note must include the kb_review_firm_edit input for each touched symbol (requirement id, source file, symbol
    role: condition
    status: modeled
    span:
      start: 0
      end: 231
    subjects:
      - kibi.firm_edit_review
  - claim_key: CLAIM-700812E026990F6A
    claim_text: at most four spelled out, the rest counted), with the verdict, the note and the statement version left for the agent to fill in
    role: descriptive
    status: modeled
    span:
      start: 233
      end: 360
    subjects:
      - kibi.firm_edit_review
logic_claims:
  - CLAIM-494C9C6E08E69D31
  - CLAIM-700812E026990F6A
id: REQ-firm-edit-note-review-input
type: req
---
When a pre-edit hook in any harness tells the agent that an edit changes code implementing a current firm requirement, the note must include the kb_review_firm_edit input for each touched symbol (requirement id, source file, symbol; at most four spelled out, the rest counted), with the verdict, the note and the statement version left for the agent to fill in.

## Context

In the Nov 26 benchmark rerun, 11 of 35 first kb_review_firm_edit calls failed and were retried: in 7 the agent guessed the input shape because the tool schema was not loaded yet, in 3 it named the enclosing function instead of the symbol the requirement is linked to, and in 1 it put requestQuote outside the review entry. Each retry cost a full turn, and turns drive the cost of a work step. The note now names the exact requirement, file and symbol. The verdict and the note stay the agent's judgment, so the receipt means what it meant before. Since 2026-12-02 each entry also leaves statementVersion for the agent: a keeps review must carry the version Kibi shows beside the requirement's full statement (REQ-firm-edit-keeps-attests-statement), so the note never pre-fills it.

## Source

> Maintainer decision, 2026-12-01, approving the write-path cost statements as worded: "Approve both as worded" (decision card, 21:19Z). Requested as: "if we can reduce the cost by being smart about doing things, that's fine. But if we are cutting cost while also cutting precision, then I would be careful there."
