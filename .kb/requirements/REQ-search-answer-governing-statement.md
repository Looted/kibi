---
title: The search answer gives each governing requirement's statement
status: open
priority: must
required_evidence: tested
tags:
  - progressive-disclosure
  - search
semantic_text: 'Each governing requirement in a kb_search answer must carry its statement: its semantic_text, else the statement its body derives.'
origin:
  kind: agent
  ref: 'Maintainer request, 2026-11-16: give the statement and the recorded reason in the first search and edit layer. The length clause (cut to at most 300 characters) was removed to follow REQ-search-answer-statement-length, approved as written on 2026-12-16 ("Fix both, rerun Kibi x3"): "A governing requirement''s statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole."'
  approved_by: maintainer
  recorded_at: '2026-12-16T12:34:20.545Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ea4ba5867a66c0c125c4869c86f44953817e97423e0f02514e30686317f66a19
semantic_inventory:
  - claim_key: CLAIM-2F97A5505C2AF9B8
    claim_text: 'Each governing requirement in a kb_search answer must carry its statement: its semantic_text, else the statement its body derives'
    role: normative
    status: modeled
    span:
      start: 0
      end: 129
logic_claims:
  - CLAIM-2F97A5505C2AF9B8
id: REQ-search-answer-governing-statement
type: req
---
Each governing requirement in a kb_search answer must carry its statement: its semantic_text, else the statement its body derives.

## Why

An agent searching for prior intent got the governing requirement's id, title and links, but not what the requirement says: the statement was only reachable through a second kb_query. On Kibi's own KB the search answer for a why question ran to 22k to 35k characters and still held no statement.

## Source

> Maintainer request, 2026-11-16: give the statement and the recorded reason in the first search and edit layer. The length clause (cut to at most 300 characters) was removed to follow REQ-search-answer-statement-length, approved as written on 2026-12-16 ("Fix both, rerun Kibi x3"): "A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters; a longer one is cut with a marker naming the kb_query call that shows it whole."
