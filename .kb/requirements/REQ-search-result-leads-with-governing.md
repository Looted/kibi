---
title: A kb_search result leads with what governs
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - search
  - answer
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-16: "Approve both, no switch", reworded on "Reword: answer flag only". Statement: "A kb_search result leads with what governs. The answer layer comes first in the result, before the ranked cards and the query analysis. Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow. The answer is marked truncated only when a governing requirement''s statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged. The result''s own truncated flag keeps saying that more ranked rows exist. Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole."'
  approved_by: maintainer
  recorded_at: '2026-12-16T10:03:46.590Z'
semantic_text: A kb_search result leads with what governs. The answer layer comes first in the result, before the ranked cards and the query analysis. Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow. The answer is marked truncated only when a governing requirement's statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged. The result's own truncated flag keeps saying that more ranked rows exist. Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole.
semantic_clauses:
  - A kb_search result leads with what governs.
  - The answer layer comes first in the result, before the ranked cards and the query analysis.
  - Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow.
  - The answer is marked truncated only when a governing requirement's statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged.
  - The result's own truncated flag keeps saying that more ranked rows exist.
  - Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole.
rationale: A design review found that the kb_search result opened with the ranked cards and the query analysis and put the answer layer after them, and that its truncated flag was set on about 70% of searches, so an agent that reads only the first few thousand characters of a result saw neither what governs nor whether a governing rule was cut.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e4b2f732758232a2454de06356596cf888a3bcca39048ae491ee6260aaacfa20
semantic_inventory:
  - claim_key: CLAIM-09E8A0BA47CF2615
    claim_text: A kb_search result leads with what governs
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 42
  - claim_key: CLAIM-4C7777FE84EBE846
    claim_text: The answer layer comes first in the result, before the ranked cards and the query analysis
    role: normative
    status: modeled
    span:
      start: 44
      end: 134
  - claim_key: CLAIM-1A13309B1AB393E4
    claim_text: Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow
    role: descriptive
    status: modeled
    span:
      start: 136
      end: 283
  - claim_key: CLAIM-1B2FB716DBDBE064
    claim_text: The answer is marked truncated only when a governing requirement's statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged
    role: normative
    status: modeled
    span:
      start: 285
      end: 467
  - claim_key: CLAIM-EF8905CD57DDE224
    claim_text: The result's own truncated flag keeps saying that more ranked rows exist
    role: descriptive
    status: modeled
    span:
      start: 469
      end: 541
  - claim_key: CLAIM-228A798E8EBBD7F8
    claim_text: Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole
    role: descriptive
    status: modeled
    span:
      start: 543
      end: 659
logic_claims:
  - CLAIM-09E8A0BA47CF2615
  - CLAIM-4C7777FE84EBE846
  - CLAIM-1A13309B1AB393E4
  - CLAIM-1B2FB716DBDBE064
  - CLAIM-EF8905CD57DDE224
  - CLAIM-228A798E8EBBD7F8
id: REQ-search-result-leads-with-governing
type: req
---
A kb_search result leads with what governs. The answer layer comes first in the result, before the ranked cards and the query analysis. Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow. The answer is marked truncated only when a governing requirement's statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged. The result's own truncated flag keeps saying that more ranked rows exist. Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole.

## Context

A design review found that the kb_search result opened with the ranked cards and the query analysis and put the answer layer after them, and that its truncated flag was set on about 70% of searches, so an agent that reads only the first few thousand characters saw neither what governs nor whether a governing rule was cut. The result's own `truncated` flag stays the paging flag; the answer's `truncated` follows this requirement.

## Source

> Statement approved as written on 2026-12-16: "Approve both, no switch", reworded on "Reword: answer flag only". Statement: "A kb_search result leads with what governs. The answer layer comes first in the result, before the ranked cards and the query analysis. Inside it, the governing requirements come first, each opening with its id, title, statement and reason; evidence, look-alike rows and notes follow. The answer is marked truncated only when a governing requirement's statement or reason was shortened or a governing requirement was left out; dropped evidence is counted, not flagged. The result's own truncated flag keeps saying that more ranked rows exist. Every cut reason carries its marker directly after the reason text, with the exact kb_query call that shows it whole."
