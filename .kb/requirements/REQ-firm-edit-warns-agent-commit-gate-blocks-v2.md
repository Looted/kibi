---
title: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt, unless an open assumption covers that requirement and symbol
status: open
priority: must
required_evidence: tested
semantic_text: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt, unless an open assumption covers that requirement and symbol. After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
tags:
  - hooks
  - claude-code
  - firmness
rests_on:
  - The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a54ca8dbf7fa3986a090d058a6775f11432a89327917248cd40028ad2c21fcaa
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
  - claim_key: CLAIM-84CBDE210187A770
    claim_text: the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt, unless an open assumption covers that requirement and symbol
    role: exception
    status: modeled
    span:
      start: 254
      end: 432
  - claim_key: CLAIM-C3E4247AADDF273A
    claim_text: After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session
    role: normative
    status: modeled
    span:
      start: 434
      end: 558
logic_claims:
  - CLAIM-2772F0D991A0644C
  - CLAIM-663DF35DC5DD143D
  - CLAIM-84CBDE210187A770
  - CLAIM-C3E4247AADDF273A
id: REQ-firm-edit-warns-agent-commit-gate-blocks-v2
type: req
---
Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol and the requirement, and must not ask the person to confirm the call; the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt, unless an open assumption covers that requirement and symbol. After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." The maintainer asked that the agent be warned and only the commit gate block such an edit, because a permission prompt for every firm edit stops a session nobody is watching, so it cannot be left to run overnight.

## Why this changed

Piotr approved section B on 2026-12-25 ("Approve as worded"): decision_unapproved and firm_edit_breaks_rule warn at commit when an open assumption covers them, so work carries on and the person decides before the pull request. The statement that the commit is blocked without that exception became false; nothing else changes.
