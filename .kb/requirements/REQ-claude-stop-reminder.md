---
title: kibi-claude reminds once at stop about unchecked edits
status: open
priority: must
required_evidence: tested
semantic_text: At session stop, kibi-claude hooks must remind the agent at most once about each edited source file that lacks a later impact check.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." The reminder names each edited file that no later impact check covered, and the firm-edit ask is left to the person. What the kibi-claude package ships (its manifest, skills, MCP configuration and lifecycle hooks) is stated in REQ-claude-plugin-package, where each claim is proved from the package files. This requirement keeps the runtime behaviour of the hooks and the MCP endpoint.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d3867f663b4d5b0d578e84aa00ebefaad6b0ac105e04d441bf83682208d184b2
semantic_inventory:
  - claim_key: CLAIM-6BD137F24FF5D674
    claim_text: At session stop, kibi-claude hooks must remind the agent at most once about each edited source file that lacks a later impact check
    role: normative
    status: modeled
    span:
      start: 0
      end: 131
logic_claims:
  - CLAIM-6BD137F24FF5D674
id: REQ-claude-stop-reminder
type: req
---
At session stop, kibi-claude hooks must remind the agent at most once about each edited source file that lacks a later impact check.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." The reminder names each edited file that no later impact check covered, and the firm-edit ask is left to the person. What the kibi-claude package ships (its manifest, skills, MCP configuration and lifecycle hooks) is stated in REQ-claude-plugin-package, where each claim is proved from the package files. This requirement keeps the runtime behaviour of the hooks and the MCP endpoint.

## Why this changed

The permission to ask the person to confirm a firm-code edit is dropped: asking mid-work stops unattended work.
