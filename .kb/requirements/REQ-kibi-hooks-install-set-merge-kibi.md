---
title: kibi hooks install must set merge.kibi.driver only to a command that runs from the repository root, and kibi doctor must report a configured driver whose command does not run
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:16.001Z'
rationale: A driver pointing at a runner that is not installed at the root made every merge of .kb/symbols.yaml report a conflict.
semantic_text: kibi hooks install must set merge.kibi.driver only to a command that runs from the repository root, and kibi doctor must report a configured driver whose command does not run.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 33c1ecc7c3e3692150e0ed0ccd119a15a9d343da03276c6ecef6bea83f8657db
semantic_inventory:
  - claim_key: CLAIM-97F4E44C4CE772FC
    claim_text: kibi hooks install must set merge.kibi.driver only to a command that runs from the repository root
    role: normative
    status: modeled
    span:
      start: 0
      end: 98
    subjects:
      - kibi.git.merge_driver
  - claim_key: CLAIM-E5DE1053D1D76AB7
    claim_text: kibi doctor must report a configured driver whose command does not run
    role: normative
    status: modeled
    span:
      start: 104
      end: 174
    subjects:
      - kibi.git.merge_driver
logic_claims:
  - CLAIM-97F4E44C4CE772FC
  - CLAIM-E5DE1053D1D76AB7
id: REQ-kibi-hooks-install-set-merge-kibi
type: req
required_evidence: tested
---
kibi hooks install must set merge.kibi.driver only to a command that runs from the repository root, and kibi doctor must report a configured driver whose command does not run.

## Context

A driver pointing at a runner that is not installed at the root made every merge of .kb/symbols.yaml report a conflict.
