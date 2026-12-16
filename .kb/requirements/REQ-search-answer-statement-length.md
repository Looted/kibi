---
title: A governing requirement's statement in the search answer is shown whole up to 1,200 characters
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - search
  - answer
semantic_text: A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole.
rationale: In a benchmark run kb_search cut a governing requirement's statement at 300 characters with only an ellipsis, which hid the clause that mattered and gave the agent no way to tell what was lost or how to read it. The owner approved showing a statement whole up to 1,200 characters, the length already allowed for a reason, and marking a longer one with the exact kb_query call that shows it whole. Five statements and five reasons of 1,200 characters stay near 12,000 characters, and when the answer must shrink the trim still cuts a reason, then a statement, last (REQ-search-answer-cuts-governing-last). Rows that do not govern keep their own limits.
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-16: "Fix both, rerun Kibi x3". Statement: "A governing requirement''s statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole."'
  approved_by: maintainer
  recorded_at: '2026-12-16T12:34:17.665Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e6c5ba27e00984d0133ce9f4aebb6117b1e22272e02d10cc213eb773940158c4
semantic_inventory:
  - claim_key: CLAIM-FB47BF5AB55E85A8
    claim_text: A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
  - claim_key: CLAIM-DCE8F44FB3697AA5
    claim_text: a longer one is cut with a marker naming the kb_query call that shows it whole
    role: descriptive
    status: modeled
    span:
      start: 118
      end: 196
logic_claims:
  - CLAIM-FB47BF5AB55E85A8
  - CLAIM-DCE8F44FB3697AA5
id: REQ-search-answer-statement-length
type: req
---
A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole.

## Context

In a benchmark run kb_search cut a governing requirement's statement at 300 characters with only an ellipsis, which hid the clause that mattered and gave the agent no way to tell what was lost or how to read it. The owner approved showing a statement whole up to 1,200 characters, the length already allowed for a reason (REQ-search-answer-reason-length), and marking a longer one with the exact kb_query call that shows it whole. Five statements and five reasons of 1,200 characters stay near 12,000 characters, and when the answer must shrink the trim still cuts a reason, then a statement, last (REQ-search-answer-cuts-governing-last). Only governing requirements carry a statement in the answer; look-alike, superseded and related rows keep their own limits. This replaces the 300-character clause of REQ-search-answer-governing-statement.

## Source

> Statement approved as written on 2026-12-16: "Fix both, rerun Kibi x3". Statement: "A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole."
