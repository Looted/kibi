---
title: The search confidence label must name its band by two fixed thresholds on one no-answer probability
status: open
firmness: firm
required_evidence: tested
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".'
  recorded_at: '2026-12-31T17:22:06.730Z'
semantic_text: 'The search confidence label must turn its score features into one probability that no card answers, and name the band by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between.'
rationale: The label is advisory and has three bands, so one probability that no card answers, cut at two frozen points, says which band an answer is in.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ba6148726b819885543bf088036b79df611624c6ec278ec014caf19ee85a6be4
semantic_inventory:
  - claim_key: CLAIM-29B60B1679CDEB98
    claim_text: 'The search confidence label must turn its score features into one probability that no card answers, and name the band by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between'
    role: normative
    status: modeled
    span:
      start: 0
      end: 226
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-29B60B1679CDEB98
id: REQ-kb-search-confidence-two-thresholds
type: req
---
The search confidence label must turn its score features into one probability that no card answers, and name the band by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between.

## Why

The label is advisory and has three bands, so one probability that no card answers, cut at two frozen points, says which band an answer is in.

## Context

bandFeatures reads how the best score compares with the null scores and the tail, linearLogit and absentProbability turn them into one probability with the fitted coefficients, and bandOf cuts it at t_low and t_high of the shipped parameter file, 0.2768 and 0.8274. bandLabel names the lowest band `low confidence`. The code-link raise that may follow is the parent requirement's.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".
