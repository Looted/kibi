---
title: A firm requirement in doubt leads the firm-edit review, before keeps
status: open
priority: should
required_evidence: tested
firmness: firm
tags:
  - firmness
  - hooks
semantic_text: When the firm-edit review or the Vibe pre-edit hold shows a firm requirement that is in doubt, the doubt and the instruction to record contradicted when the code before the edit already says otherwise must come before any instruction to record keeps.
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-03T21:40:00.000Z'
  ref: 'Maintainer-approved statement (2026-12-03, "Approve all", 21:32Z): "When the firm-edit review or the Vibe pre-edit hold shows a firm requirement that is in doubt, the doubt and the instruction to record contradicted when the code before the edit already says otherwise must come before any instruction to record keeps."'
rationale: In the Dec 3 2026 benchmark with Mistral Vibe, the Vibe hold opened with 'if the edit keeps every part of it, record keeps'; an edit that restores what a stale record says keeps its words, so a low-thinking model took that branch and never reached the contradicted instruction.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2d2bce44ef44a6724e0076546cbb6abce9401ef65e5d62afc096c55bcab02e03
semantic_inventory:
  - claim_key: CLAIM-41C3DDA0EB62492E
    claim_text: When the firm-edit review or the Vibe pre-edit hold shows a firm requirement that is in doubt, the doubt
    role: condition
    status: modeled
    span:
      start: 0
      end: 104
  - claim_key: CLAIM-2038314EC46070F3
    claim_text: the instruction to record contradicted when the code before the edit already says otherwise must come before any instruction to record keeps
    role: normative
    status: modeled
    span:
      start: 109
      end: 249
logic_claims:
  - CLAIM-41C3DDA0EB62492E
  - CLAIM-2038314EC46070F3
id: REQ-firm-edit-doubt-leads
type: req
---
When the firm-edit review or the Vibe pre-edit hold shows a firm requirement that is in doubt, the doubt and the instruction to record contradicted when the code before the edit already says otherwise must come before any instruction to record keeps.

## Context

In the Dec 3 2026 benchmark with Mistral Vibe, the Vibe hold opened with 'if the edit keeps every part of it, record keeps'; an edit that restores what a stale record says keeps its words, so a low-thinking model took that branch and never reached the contradicted instruction.

## Source

> Maintainer-approved statement (2026-12-03, "Approve all", 21:32Z): "When the firm-edit review or the Vibe pre-edit hold shows a firm requirement that is in doubt, the doubt and the instruction to record contradicted when the code before the edit already says otherwise must come before any instruction to record keeps."
