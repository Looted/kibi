---
title: The no-answer probability names one of three bands
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T17:22:03.074Z'
id: SCEN-search-confidence-two-thresholds
type: scenario
expects: success
---
Given score features and the frozen thresholds, when an answer is labelled, then a probability below the lower threshold is governing, one at or above the upper is low confidence and one between is weak.