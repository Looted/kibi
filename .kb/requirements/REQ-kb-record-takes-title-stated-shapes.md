---
title: kb_record accepts near-miss input shapes and uses a title the caller passes
status: open
firmness: firm
priority: must
required_evidence: tested
origin:
  kind: human
  ref: 'Owner''s decision on 2027-01-01 16:23Z (decision card "Let agents give kb_record a short title, so titles stop being whole sentences?", chosen "Yes, take a title and warn over 100", stated consequence: "Changes your Dec 13 rule that kb_record ignores title. Agents pass a short name, and a title over 100 characters gets a warning.")'
  approved_by: maintainer
  recorded_at: '2027-01-01T16:54:33.091Z'
tags:
  - capture
  - agent-writes
rationale: Agents called kb_record with code as a path string, as one object, or with origin.ref and rationale for quote and why; each call failed and cost a retry. Agents can name a long rule that Kibi can't shorten without breaking it, and whole-sentence titles bloat every search result.
semantic_text: kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type and tags, which it derives itself, and use a title the caller passes, trimmed, instead of the derived one. Its result must show the canonical input it recorded.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ffce8b596a8ef50cc74c17bb6a83b13bd42814b8477a68d05bdc51867121d51b
semantic_inventory:
  - claim_key: CLAIM-9CACA74DAC7F21B8
    claim_text: kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type and tags, which it derives itself, and use a title the caller passes, trimmed, instead of the derived one
    role: normative
    status: modeled
    span:
      start: 0
      end: 361
  - claim_key: CLAIM-50A55B19BDEE1ED9
    claim_text: Its result must show the canonical input it recorded
    role: normative
    status: modeled
    span:
      start: 363
      end: 415
logic_claims:
  - CLAIM-9CACA74DAC7F21B8
  - CLAIM-50A55B19BDEE1ED9
id: REQ-kb-record-takes-title-stated-shapes
type: req
---
kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type and tags, which it derives itself, and use a title the caller passes, trimmed, instead of the derived one. Its result must show the canonical input it recorded.

## Why this changed

Agents called kb_record with code as a path string, as one object, or with origin.ref and rationale for quote and why; each call failed and cost a retry. Agents can name a long rule that Kibi can't shorten without breaking it, and whole-sentence titles bloat every search result.

## Context

Agents called kb_record with code as a path string, as one object, or with origin.ref and rationale for quote and why; each call failed and cost a retry. Agents can name a long rule that Kibi can't shorten without breaking it, and whole-sentence titles bloat every search result.

## Source

> Owner's decision on 2027-01-01 16:23Z (decision card "Let agents give kb_record a short title, so titles stop being whole sentences?", chosen "Yes, take a title and warn over 100", stated consequence: "Changes your Dec 13 rule that kb_record ignores title. Agents pass a short name, and a title over 100 characters gets a warning.")
