---
title: The commit check reports, and signoff lists, an implemented requirement nobody approved
status: open
priority: must
required_evidence: tested
semantic_text: For a change that touches a current must requirement an agent wrote that production symbols implement and that no person approved more than 14 days after it was created, the commit check (kibi check --staged) must report it without blocking the commit. Kibi signoff must list such a requirement as open.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 68e0e217f13a9b78d4dc301c411fdc61320e494854ba51c76841fafaeb324b66
semantic_inventory:
  - claim_key: CLAIM-164A6A8A46F3F692
    claim_text: For a change that touches a current must requirement an agent wrote that production symbols implement and that no person approved more than 14 days after it was created, the commit check (kibi check --staged) must report it without blocking the commit
    role: normative
    status: modeled
    span:
      start: 0
      end: 251
  - claim_key: CLAIM-2B5AF2441DBCC712
    claim_text: Kibi signoff must list such a requirement as open
    role: normative
    status: modeled
    span:
      start: 253
      end: 302
logic_claims:
  - CLAIM-164A6A8A46F3F692
  - CLAIM-2B5AF2441DBCC712
id: REQ-kibi-unapproved-implemented-commit-warns
type: req
semantic_clauses:
  - For a change that touches a current must requirement an agent wrote that production symbols implement and that no person approved more than 14 days after it was created, the commit check (kibi check --staged) must report it without blocking the commit
  - Kibi signoff must list such a requirement as open
---
For a change that touches a current must requirement an agent wrote that production symbols implement and that no person approved more than 14 days after it was created, the commit check (kibi check --staged) must report it without blocking the commit. Kibi signoff must list such a requirement as open.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."
