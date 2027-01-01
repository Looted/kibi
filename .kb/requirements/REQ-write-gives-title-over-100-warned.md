---
title: A requirement title over 100 characters is warned about
status: open
priority: must
firmness: firm
origin:
  kind: human
  ref: 'Owner''s decision on 2027-01-01 16:23Z (decision card "Let agents give kb_record a short title, so titles stop being whole sentences?", chosen "Yes, take a title and warn over 100", stated consequence: "Changes your Dec 13 rule that kb_record ignores title. Agents pass a short name, and a title over 100 characters gets a warning.")'
  approved_by: maintainer
  recorded_at: '2027-01-01T17:01:36.101Z'
semantic_text: A kb_record, kb_upsert or kb_supersede write that gives a requirement a title over 100 characters must be applied and warned about.
rationale: Titles that are whole sentences bloat every search result, and an agent can name a long rule that Kibi can't shorten without breaking it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c5aa324ebf4b8207ec5e67ac1de001ac4fb8b0de028ad63b1d066c9f4e413329
semantic_inventory:
  - claim_key: CLAIM-72E89A86D92AF96F
    claim_text: A kb_record, kb_upsert or kb_supersede write that gives a requirement a title over 100 characters must be applied and warned about
    role: normative
    status: modeled
    span:
      start: 0
      end: 130
    subjects:
      - kibi.write.quality_warnings
logic_claims:
  - CLAIM-72E89A86D92AF96F
id: REQ-write-gives-title-over-100-warned
type: req
required_evidence: tested
---
A kb_record, kb_upsert or kb_supersede write that gives a requirement a title over 100 characters must be applied and warned about.

## Context

Titles that are whole sentences bloat every search result, and an agent can name a long rule that Kibi can't shorten without breaking it.

## Source

> Owner's decision on 2027-01-01 16:23Z (decision card "Let agents give kb_record a short title, so titles stop being whole sentences?", chosen "Yes, take a title and warn over 100", stated consequence: "Changes your Dec 13 rule that kb_record ignores title. Agents pass a short name, and a title over 100 characters gets a warning.")
