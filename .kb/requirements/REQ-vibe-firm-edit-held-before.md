---
status: open
title: The Vibe pre_tool hook holds an edit of firm code once before it lands
semantic_text: Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0.
priority: should
required_evidence: tested
tags:
  - vibe
  - hooks
  - firmness
rationale: Claude Code, Codex, Cursor and ZCode put the firm-edit question before the edit; Vibe pre_tool hooks can only allow or deny, so Kibi told Vibe agents only after the edit, when the decision was already made. In the Dec 3 2026 benchmark every Vibe Kibi session recorded keeps after it had already reversed the rule.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 97ceeaab96189f312e80389357c30d3baf93aec10eb953c1e18dfe58d5f1184b
semantic_inventory:
  - claim_key: CLAIM-D720CD63B9081DC5
    claim_text: Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0
    role: exception
    status: modeled
    span:
      start: 0
      end: 298
logic_claims:
  - CLAIM-D720CD63B9081DC5
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-03T16:27:53.935Z'
  ref: 'Maintainer-approved statement (2026-12-03, "Approve both", 17:38Z): "Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0."'
id: REQ-vibe-firm-edit-held-before
type: req
firmness: firm
---
Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0.

## Context

Claude Code, Codex, Cursor and ZCode put the firm-edit question before the edit; Vibe pre_tool hooks can only allow or deny, so Kibi told Vibe agents only after the edit, when the decision was already made. In the Dec 3 2026 benchmark every Vibe Kibi session recorded keeps after it had already reversed the rule.
