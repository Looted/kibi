---
title: Codex, Cursor and ZCode pre-edit hooks have the agent record a verdict, and an assumption, on firm code
status: open
semantic_text: Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4947f8abb6fa6966da735876d1aa24261aa7cabc0cdf020df9364509b2c7fa0a
semantic_inventory:
  - claim_key: CLAIM-4E792F86FA9367BF
    claim_text: Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request
    role: normative
    status: modeled
    span:
      start: 0
      end: 335
logic_claims:
  - CLAIM-4E792F86FA9367BF
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
priority: should
required_evidence: tested
tags:
  - hooks
  - codex
  - cursor
  - zcode
  - capture
id: REQ-agent-hosts-firm-edit-ask
type: req
semantic_clauses:
  - Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request
firmness: firm
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." '
---
Before an edit changes code that implements a current firm requirement, the Codex, Cursor and ZCode pre-edit hooks must tell the agent, once per requirement per session, to record its verdict with kb_review_firm_edit and, if the edit breaks the rule, to record the edit as an assumption for the person to settle before the pull request.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." 

## Why this changed

The hooks told the agent to ask the person before the edit, which stopped unattended work.

## Source

> Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.
