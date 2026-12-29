---
title: Kibi session brief names the three steps of a change and the conflict rule
status: open
priority: must
required_evidence: tested
semantic_text: The Kibi session brief must tell the agent to search for recorded intent before changing behaviour, to record the person's decisions with their reason, and to run the commit check before finishing. The Kibi session brief must say that a request that would make a recorded requirement or decision false is the person's decision, to be taken as the agent recommends, recorded as an assumption and put to them before the pull request.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." Each host wrote its own session-start text, so a Claude Code agent, a Codex agent and an agent on a plain MCP client were told different things, and none of them was told all three steps that keep the knowledge base true. One short brief with the three steps and the conflict rule is the policy every surface shares; host lines add only what differs per host.'
tags:
  - agent-hosts
  - session-brief
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: af7faaa14cd5053c0e21690f8a3082e3a086be7d07b493455337ed125e2cdeb4
semantic_inventory:
  - claim_key: CLAIM-CE38AF4C57C98CA5
    claim_text: The Kibi session brief must tell the agent to search for recorded intent before changing behaviour, to record the person's decisions with their reason, and to run the commit check before finishing
    role: normative
    status: modeled
    span:
      start: 0
      end: 196
  - claim_key: CLAIM-5C0066CF8F75B42B
    claim_text: The Kibi session brief must say that a request that would make a recorded requirement or decision false is the person's decision, to be taken as the agent recommends, recorded as an assumption and put to them before the pull request
    role: normative
    status: modeled
    span:
      start: 198
      end: 430
logic_claims:
  - CLAIM-CE38AF4C57C98CA5
  - CLAIM-5C0066CF8F75B42B
id: REQ-agent-core-session-brief
type: req
firmness: firm
---
The Kibi session brief must tell the agent to search for recorded intent before changing behaviour, to record the person's decisions with their reason, and to run the commit check before finishing. The Kibi session brief must say that a request that would make a recorded requirement or decision false is the person's decision, to be taken as the agent recommends, recorded as an assumption and put to them before the pull request.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." Each host wrote its own session-start text, so a Claude Code agent, a Codex agent and an agent on a plain MCP client were told different things, and none of them was told all three steps that keep the knowledge base true. One short brief with the three steps and the conflict rule is the policy every surface shares; host lines add only what differs per host.

## Why this changed

The brief told the agent to stop on a conflicting request; unattended work must carry on and the person decides before the pull request.

## Source

> Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.
