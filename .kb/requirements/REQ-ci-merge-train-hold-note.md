---
title: The merge train tells a held pull request why, once, and keeps it labelled
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - proof
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T15:28:39.574Z'
semantic_text: The merge train comments once per reason on a pull request it holds back and keeps its train label, so the pull request boards when the hold clears.
rationale: A pull request that is silently left off the train looks stuck, and one that loses its label needs someone to notice and board it again. Saying why once, with the time or the step that clears it, and leaving the label on, makes a hold something the author can act on without the train repeating itself on every run.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2af6b4c9e8b3f5f8d50959ef04748c143b31d2992f5b0725666ba5ab8c7ab574
semantic_inventory:
  - claim_key: CLAIM-B0A57A43184D55C8
    claim_text: The merge train comments once per reason on a pull request it holds back and keeps its train label, so the pull request boards when the hold clears
    role: normative
    status: modeled
    span:
      start: 0
      end: 147
logic_claims:
  - CLAIM-B0A57A43184D55C8
id: REQ-ci-merge-train-hold-note
type: req
---
The merge train comments once per reason on a pull request it holds back and keeps its train label, so the pull request boards when the hold clears.

## Context

A pull request that is silently left off the train looks stuck, and one that loses its label needs someone to notice and board it again. Saying why once, with the time or the step that clears it, and leaving the label on, makes a hold something the author can act on without the train repeating itself on every run.
