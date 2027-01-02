---
title: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt
status: closed
firmness: firm
priority: must
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer, 2026-12-18: "The agent should generally warned when doing something like this, and only commit gate should block it. Otherwise I cannot leave a session overnight."'
  approved_by: maintainer
  recorded_at: '2026-12-18T16:31:54.713Z'
tags:
  - claude-code
  - firmness
  - historical-status:superseded
  - hooks
rationale: The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.
semantic_text: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt. After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fe341d51ae044b40b303de67a333a63032fc4ca3d38132cb6408aa25b290c7d3
semantic_inventory:
  - claim_key: CLAIM-2772F0D991A0644C
    claim_text: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol
    role: normative
    status: modeled
    span:
      start: 0
      end: 183
  - claim_key: CLAIM-663DF35DC5DD143D
    claim_text: the requirement, and must not ask the person to confirm the call
    role: normative
    status: modeled
    span:
      start: 188
      end: 252
  - claim_key: CLAIM-1AB71DC967D955C2
    claim_text: the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt
    role: descriptive
    status: modeled
    span:
      start: 254
      end: 370
  - claim_key: CLAIM-C3E4247AADDF273A
    claim_text: After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session
    role: normative
    status: modeled
    span:
      start: 372
      end: 496
logic_claims:
  - CLAIM-2772F0D991A0644C
  - CLAIM-663DF35DC5DD143D
  - CLAIM-1AB71DC967D955C2
  - CLAIM-C3E4247AADDF273A
id: REQ-firm-edit-warns-agent-commit-gate-blocks
type: req
---
Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt. After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session.

## Why this changed

The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.

## Context

The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.

## Source

> Maintainer, 2026-12-18: "The agent should generally warned when doing something like this, and only commit gate should block it. Otherwise I cannot leave a session overnight."
