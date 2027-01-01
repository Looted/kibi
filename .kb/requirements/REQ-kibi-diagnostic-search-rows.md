---
title: Diagnostic kb_search rows record what the search returned
status: open
origin:
  kind: agent
  ref: diagnostic kb_search rows
  recorded_at: '2027-01-01T10:19:57.800Z'
  approved_by: maintainer
rationale: The rows are training and evaluation data for search ranking, and the result count alone cannot say which rules a search returned.
semantic_text: With diagnostic mode on, every successful kb_search usage row must list the returned entity ids in rank order. With diagnostic mode on, every kb_search usage row must record the Git commit that was searched. A kb_search result must be the same with diagnostic mode on as with it off. With diagnostic mode on, every usage row must name the run kind KIBI_DIAGNOSTIC_RUN_KIND gives, normal when it gives none.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d6d7defaf34316982ab9cef33a3914883083a43db6197e258c728674c40aaee2
semantic_inventory:
  - claim_key: CLAIM-8B0391F645ED159B
    claim_text: With diagnostic mode on, every successful kb_search usage row must list the returned entity ids in rank order
    role: normative
    status: modeled
    span:
      start: 0
      end: 109
    subjects:
      - kibi.diagnostic_usage_log
  - claim_key: CLAIM-B644E7F343749053
    claim_text: With diagnostic mode on, every kb_search usage row must record the Git commit that was searched
    role: normative
    status: modeled
    span:
      start: 111
      end: 206
    subjects:
      - kibi.diagnostic_usage_log
  - claim_key: CLAIM-7F9654024FA53071
    claim_text: A kb_search result must be the same with diagnostic mode on as with it off
    role: normative
    status: modeled
    span:
      start: 208
      end: 282
    subjects:
      - kibi.diagnostic_usage_log
  - claim_key: CLAIM-74243040B3AA2591
    claim_text: With diagnostic mode on, every usage row must name the run kind KIBI_DIAGNOSTIC_RUN_KIND gives, normal when it gives none
    role: normative
    status: modeled
    span:
      start: 284
      end: 405
    subjects:
      - kibi.diagnostic_usage_log
logic_claims:
  - CLAIM-8B0391F645ED159B
  - CLAIM-B644E7F343749053
  - CLAIM-7F9654024FA53071
  - CLAIM-74243040B3AA2591
id: REQ-kibi-diagnostic-search-rows
type: req
required_evidence: tested
approval_ref: 'Maintainer reply to the plan that search rows also record which rules the search returned: "Ok, do the PR. I think we should just extended the diagnostic mode variables."'
---
With diagnostic mode on, every successful kb_search usage row must list the returned entity ids in rank order. With diagnostic mode on, every kb_search usage row must record the Git commit that was searched. A kb_search result must be the same with diagnostic mode on as with it off. With diagnostic mode on, every usage row must name the run kind KIBI_DIAGNOSTIC_RUN_KIND gives, normal when it gives none.

## Context

The rows are training and evaluation data for search ranking, and the result count alone cannot say which rules a search returned.
