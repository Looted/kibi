---
title: A governing requirement's reason in the search answer is shown whole up to 1,200 characters
status: open
priority: must
required_evidence: tested
firmness: default
tags:
  - search
  - answer
  - rationale
semantic_text: A governing requirement's reason in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole.
rationale: In a benchmark run kb_search cut a long reason, carried parts included, to about its first sentence, and the agent never saw the rest and could not tell it was cut. The owner approved showing a reason whole up to 1,200 characters and marking a longer cut with the sentences left out and the call that shows it whole. The earlier 280-character limit was chosen to hold the answer under its 16 KB budget across up to five governing requirements; that concern still holds, so five reasons of 1,200 characters (at most about 6,000) fit it and the byte-budget trim still cuts a reason, with a note, before dropping a requirement.
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-16: "Approve the 1,200 rule". Statement: "A governing requirement''s reason in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole."'
  approved_by: maintainer
  recorded_at: '2026-12-16T09:16:50.888Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6e40060dee4cf3225fe91042a65bbf65cb6cba8294df694c5f048e9e6181f9b3
semantic_inventory:
  - claim_key: CLAIM-A81768E884694B73
    claim_text: A governing requirement's reason in the kb_search answer shall be shown whole when it is at most 1,200 characters
    role: normative
    status: modeled
    span:
      start: 0
      end: 113
  - claim_key: CLAIM-12DF2B7161CF6FA9
    claim_text: a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole
    role: normative
    status: modeled
    span:
      start: 115
      end: 292
logic_claims:
  - CLAIM-A81768E884694B73
  - CLAIM-12DF2B7161CF6FA9
id: REQ-search-answer-reason-length
type: req
---
A governing requirement's reason in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole.

## Context

In a benchmark run kb_search cut a long reason, carried parts included, to about its first sentence, and the agent never saw the rest and could not tell it was cut. The owner approved showing a reason whole up to 1,200 characters and marking a longer cut with the sentences left out and the call that shows it whole. The earlier 280-character limit was chosen to hold the answer under its 16 KB budget across up to five governing requirements; that concern still holds, so five reasons of 1,200 characters (at most about 6,000) fit it and the byte-budget trim still cuts a reason, with a note, before dropping a requirement.

## Source

> Statement approved as written on 2026-12-16: "Approve the 1,200 rule". Statement: "A governing requirement's reason in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole."
