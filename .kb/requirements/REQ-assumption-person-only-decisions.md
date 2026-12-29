---
title: An agent records its recommended action on a person-only decision as an assumption
status: open
priority: must
required_evidence: tested
semantic_text: "Besides a firm requirement the code contradicts, an agent may record the action it recommends as an assumption, in the same record and under the same rules, when: an edit makes part of a current firm requirement false (verdict changes); a change moves the Kibi level or lowers a requirement's required_evidence; or the agent would supersede or restate a firm requirement without the person's words. The assumption names what it changes, the side the agent took, the question for the person and the commits that carry the work, so that the work can be rolled back. It never changes or supersedes a firm requirement, never approves a level or evidence change, and closes only as the approved rule says: when the person's words confirm it, or when the work it names is reversed. The PR gate, the default-branch guard and the signoff listing treat it as any other open assumption."
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a1fe51d78b31a52c1a771e8ff16d4c196c0a73cc16ebca9a2151d95ef6b6710d
semantic_inventory:
  - claim_key: CLAIM-2DC1CD7023C04C97
    claim_text: "Besides a firm requirement the code contradicts, an agent may record the action it recommends as an assumption, in the same record and under the same rules, when: an edit makes part of a current firm requirement false (verdict changes); a change moves the Kibi level or lowers a requirement's required_evidence; or the agent would supersede or restate a firm requirement without the person's words"
    role: normative
    status: modeled
    span:
      start: 0
      end: 397
  - claim_key: CLAIM-612EE5C22C7BD1A1
    claim_text: The assumption names what it changes, the side the agent took, the question for the person and the commits that carry the work, so that the work can be rolled back
    role: rationale
    status: nonlogical
    span:
      start: 399
      end: 562
  - claim_key: CLAIM-C23B36AFCF4C1005
    claim_text: "It never changes or supersedes a firm requirement, never approves a level or evidence change, and closes only as the approved rule says: when the person's words confirm it, or when the work it names is reversed"
    role: normative
    status: modeled
    span:
      start: 564
      end: 774
  - claim_key: CLAIM-E168530B4DBAF1E2
    claim_text: The PR gate, the default-branch guard and the signoff listing treat it as any other open assumption
    role: descriptive
    status: modeled
    span:
      start: 776
      end: 875
logic_claims:
  - CLAIM-2DC1CD7023C04C97
  - CLAIM-C23B36AFCF4C1005
  - CLAIM-E168530B4DBAF1E2
id: REQ-assumption-person-only-decisions
type: req
semantic_clauses:
  - "Besides a firm requirement the code contradicts, an agent may record the action it recommends as an assumption, in the same record and under the same rules, when: an edit makes part of a current firm requirement false (verdict changes); a change moves the Kibi level or lowers a requirement's required_evidence; or the agent would supersede or restate a firm requirement without the person's words"
  - The assumption names what it changes, the side the agent took, the question for the person and the commits that carry the work, so that the work can be rolled back
  - "It never changes or supersedes a firm requirement, never approves a level or evidence change, and closes only as the approved rule says: when the person's words confirm it, or when the work it names is reversed"
  - The PR gate, the default-branch guard and the signoff listing treat it as any other open assumption
---
Besides a firm requirement the code contradicts, an agent may record the action it recommends as an assumption, in the same record and under the same rules, when: an edit makes part of a current firm requirement false (verdict changes); a change moves the Kibi level or lowers a requirement's required_evidence; or the agent would supersede or restate a firm requirement without the person's words. The assumption names what it changes, the side the agent took, the question for the person and the commits that carry the work, so that the work can be rolled back. It never changes or supersedes a firm requirement, never approves a level or evidence change, and closes only as the approved rule says: when the person's words confirm it, or when the work it names is reversed. The PR gate, the default-branch guard and the signoff listing treat it as any other open assumption.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."
