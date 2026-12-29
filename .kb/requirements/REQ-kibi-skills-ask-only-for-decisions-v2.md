---
title: The skills have the agent ask only for decisions, at the end of the work
status: open
priority: must
required_evidence: tested
semantic_text: The kibi-usage and kibi-decisions skills must tell the agent to ask the person only for a decision. The kibi-usage and kibi-decisions skills must say that a rule the person stated is approved by their own words. The skills must tell the agent to put each decision to the person at the end of the work, before the pull request, and to carry on meanwhile with the option it recommends, recorded as an assumption; never to stop the work and wait for an answer.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." People should make only the big decisions. In the pilot benchmark the agent asked the person 30 questions on 63 ordinary work steps, against 5 for the closest other setup, and 27 of them were about Kibi''s own workflow: confirming the wording of a rule the person had just typed, approving the agent''s own keeps verdicts, giving a name for approved_by, or permission for a step a Kibi result had listed.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f42d4dba3f401bf5c9f181d158cfd263447ee16e9bdab726544ef5db2eedea77
semantic_inventory:
  - claim_key: CLAIM-BAEE08A47C1BF54B
    claim_text: The kibi-usage and kibi-decisions skills must tell the agent to ask the person only for a decision
    role: normative
    status: modeled
    span:
      start: 0
      end: 98
  - claim_key: CLAIM-5E0F0535A817910C
    claim_text: The kibi-usage and kibi-decisions skills must say that a rule the person stated is approved by their own words
    role: normative
    status: modeled
    span:
      start: 100
      end: 210
  - claim_key: CLAIM-245B5BB0087EB17B
    claim_text: The skills must tell the agent to put each decision to the person at the end of the work, before the pull request, and to carry on meanwhile with the option it recommends, recorded as an assumption; never to stop the work and wait for an answer
    role: normative
    status: modeled
    span:
      start: 212
      end: 456
logic_claims:
  - CLAIM-BAEE08A47C1BF54B
  - CLAIM-5E0F0535A817910C
  - CLAIM-245B5BB0087EB17B
id: REQ-kibi-skills-ask-only-for-decisions-v2
type: req
semantic_clauses:
  - The kibi-usage and kibi-decisions skills must tell the agent to ask the person only for a decision
  - The kibi-usage and kibi-decisions skills must say that a rule the person stated is approved by their own words
  - The skills must tell the agent to put each decision to the person at the end of the work, before the pull request, and to carry on meanwhile with the option it recommends, recorded as an assumption; never to stop the work and wait for an answer
tags:
  - skills
  - agent-guidance
  - approvals
---
The kibi-usage and kibi-decisions skills must tell the agent to ask the person only for a decision. The kibi-usage and kibi-decisions skills must say that a rule the person stated is approved by their own words. The skills must tell the agent to put each decision to the person at the end of the work, before the pull request, and to carry on meanwhile with the option it recommends, recorded as an assumption; never to stop the work and wait for an answer.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." People should make only the big decisions. In the pilot benchmark the agent asked the person 30 questions on 63 ordinary work steps, against 5 for the closest other setup, and 27 of them were about Kibi's own workflow: confirming the wording of a rule the person had just typed, approving the agent's own keeps verdicts, giving a name for approved_by, or permission for a step a Kibi result had listed.

## Why this changed

The skills told the agent to stop and wait for an answer. The person wants unattended work to carry on and the decision to be taken at the end.
