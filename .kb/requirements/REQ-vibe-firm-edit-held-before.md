---
status: open
title: The Vibe pre_tool hook holds an edit of firm code once before it lands
semantic_text: Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt or an assumption recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0.
priority: should
required_evidence: tested
tags:
  - vibe
  - hooks
  - firmness
rationale: Claude Code, Codex, Cursor and ZCode put the firm-edit question before the edit; Vibe pre_tool hooks can only allow or deny, so Kibi told Vibe agents only after the edit, when the decision was already made. In the Dec 3 2026 benchmark every Vibe Kibi session recorded keeps after it had already reversed the rule.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e90df42410e3433a883e4ae79938b3f9c1e43520d9034405051b6e3d4ce1d3ca
semantic_inventory:
  - claim_key: CLAIM-544E2D538BD6FC58
    claim_text: Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt or an assumption recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0
    role: exception
    status: modeled
    span:
      start: 0
      end: 315
logic_claims:
  - CLAIM-544E2D538BD6FC58
origin:
  kind: human
  approved_by: Piotr
  ref: 'Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement: "edits, commits, merges on other branches and pushes to other branches are never refused for one". The assumption release added here applies those words to this rule; this exact sentence was not shown to him separately.'
  recorded_at: '2026-12-25T21:44:12.610Z'
id: REQ-vibe-firm-edit-held-before
type: req
firmness: firm
---
Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt or an assumption recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0.

## Context

Claude Code, Codex, Cursor and ZCode put the firm-edit question before the edit; Vibe pre_tool hooks can only allow or deny, so Kibi told Vibe agents only after the edit, when the decision was already made. In the Dec 3 2026 benchmark every Vibe Kibi session recorded keeps after it had already reversed the rule.

## Why this changed

Piotr approved that an agent goes ahead on a contested firm requirement as a recorded assumption and decides nothing for them: it may make the requested change, and edits are never refused for an open assumption. kb_review_firm_edit now refuses keeps where the person has to decide, so a hold that only a keeps receipt released would have stopped a Vibe agent mid-work. An assumption recorded after the denial releases it too.

## Source

> Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement: "edits, commits, merges on other branches and pushes to other branches are never refused for one". The assumption release added here applies those words to this rule; this exact sentence was not shown to him separately.
