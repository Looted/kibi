---
title: The search confidence label must name its band by two fixed thresholds on one no-answer probability
status: open
firmness: firm
required_evidence: tested
origin:
  kind: human
  approved_by: maintainer
  recorded_at: '2026-12-31T17:22:06.730Z'
  ref: 'Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three". Reworded on 2027-01-01 without a new sign-off, under the maintainer''s standing rule that wording sign-offs aren''t needed when a wording only makes a rule match what the code already does.'
semantic_text: 'The search confidence label must turn its score features into one probability that no card answers, and name the band, before any code-link raise, by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between.'
rationale: The label is advisory and has three bands, so one probability that no card answers, cut at two frozen points, says which band an answer is in.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f29f597e0c815ff6b5ceea702f464072380255fa61bcaa6cff32fb2c902624e1
semantic_inventory:
  - claim_key: CLAIM-4AC5899A76DDB47B
    claim_text: 'The search confidence label must turn its score features into one probability that no card answers, and name the band, before any code-link raise, by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between'
    role: normative
    status: modeled
    span:
      start: 0
      end: 255
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-4AC5899A76DDB47B
id: REQ-kb-search-confidence-two-thresholds
type: req
---
The search confidence label must turn its score features into one probability that no card answers, and name the band, before any code-link raise, by two fixed thresholds on it: governing below the lower, low confidence at or above the upper, weak between.

## Why

The label is advisory and has three bands, so one probability that no card answers, cut at two frozen points, says which band an answer is in.

## Why this changed

The code already cuts the probability at the two thresholds first, and the code links of the leading cards may raise that band afterwards, so the thresholds name the band before the raise. Reworded on 2027-01-01 without a new sign-off, under the maintainer's standing rule that wording sign-offs aren't needed when a wording only makes a rule match what the code already does.

## Context

bandFeatures reads how the best score compares with the null scores and the tail, linearLogit and absentProbability turn them into one probability with the fitted coefficients, and bandOf cuts it at t_low and t_high of the shipped parameter file, 0.2768 and 0.8274. bandLabel names the lowest band `low confidence`. The code-link raise that may follow is the parent requirement's.

## Source

> Maintainer decision, 2026-12-31, on the card "Approve splitting the in-domain band rule into three narrower rules?": "Approve all three".
