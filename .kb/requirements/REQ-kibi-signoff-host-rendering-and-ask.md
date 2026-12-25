---
title: Host integrations render the signoff view and their stop hooks ask for it once after a requirement write
status: open
semantic_text: The Kibi Claude Code, OpenCode and VS Code integrations must show a fenced signoff view as rendered text instead of a raw code block. While no assumption is open, the Kibi Claude Code, Codex, Cursor and ZCode stop hooks must ask once for the signoff view when a session wrote a requirement after the last kibi signoff run.
semantic_clauses:
  - The Kibi Claude Code, OpenCode and VS Code integrations must show a fenced signoff view as rendered text instead of a raw code block
  - While no assumption is open, the Kibi Claude Code, Codex, Cursor and ZCode stop hooks must ask once for the signoff view when a session wrote a requirement after the last kibi signoff run
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 566c9790b03ede7186926659412303e5413de556c81e609782971845a5347412
semantic_inventory:
  - claim_key: CLAIM-1BE21B0FB39D22F2
    claim_text: The Kibi Claude Code, OpenCode and VS Code integrations must show a fenced signoff view as rendered text instead of a raw code block
    role: normative
    status: modeled
    span:
      start: 0
      end: 132
  - claim_key: CLAIM-17CC4173DE9A8151
    claim_text: While no assumption is open, the Kibi Claude Code, Codex, Cursor and ZCode stop hooks must ask once for the signoff view when a session wrote a requirement after the last kibi signoff run
    role: normative
    status: modeled
    span:
      start: 134
      end: 321
    subjects:
      - kibi.signoff_views
logic_claims:
  - CLAIM-1BE21B0FB39D22F2
  - CLAIM-17CC4173DE9A8151
origin:
  kind: agent
  ref: Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-25T13:42:21.731Z'
priority: should
firmness: default
required_evidence: tested
tags:
  - cli
  - signoff
  - hosts
id: REQ-kibi-signoff-host-rendering-and-ask
type: req
---
The Kibi Claude Code, OpenCode and VS Code integrations must show a fenced signoff view as rendered text instead of a raw code block. While no assumption is open, the Kibi Claude Code, Codex, Cursor and ZCode stop hooks must ask once for the signoff view when a session wrote a requirement after the last kibi signoff run.

## Context

Hosts that can render the view show it as text, and a session that wrote a requirement is asked once for signoff before it ends, never repeatedly.

Signoff is where a person reads what a change does to the recorded requirements before agreeing, so the view must be complete, readable wherever it lands, and offered when requirements were written.

## Source

> Maintainer decision, 2026-11-05, approving the behavior splits of broad requirements in the KB gold-standard review (split batch 4): "ok"

## Why this changed

Piotr approved that no stop hook asks for a signoff view or offers a one-line approval while an assumption the person has not answered is open.