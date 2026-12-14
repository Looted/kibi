---
title: kibi sync names each quarantined source and exits 0
status: open
priority: must
required_evidence: tested
tags:
  - sync
  - quarantine
firmness: default
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:14:46.442Z'
semantic_text: kibi sync must list each quarantined source with its error code, its error message and the command or edit that fixes it. It must exit 0 when it published with quarantined sources, and must carry a quarantined list and count in its JSON result.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9f7b9241759a894fbf3edc4b3ebe412fc8791cc90f71a3d13030c23970e8e582
semantic_inventory:
  - claim_key: CLAIM-81284F3839BE1E4E
    claim_text: kibi sync must list each quarantined source with its error code, its error message and the command or edit that fixes it
    role: normative
    status: modeled
    span:
      start: 0
      end: 120
  - claim_key: CLAIM-A1B7B483B625F9C8
    claim_text: It must exit 0 when it published with quarantined sources, and must carry a quarantined list and count in its JSON result
    role: normative
    status: modeled
    span:
      start: 122
      end: 243
logic_claims:
  - CLAIM-81284F3839BE1E4E
  - CLAIM-A1B7B483B625F9C8
rationale: A quarantined source is only useful if the person can see what failed and how to fix it. Sync is the last command of the post-checkout hook, so a nonzero exit would make git checkout look failed and hooks already installed cannot be updated; the block is check, the staged gate and CI.
id: REQ-kibi-sync-names-quarantine
type: req
---
kibi sync must list each quarantined source with its error code, its error message and the command or edit that fixes it. It must exit 0 when it published with quarantined sources, and must carry a quarantined list and count in its JSON result.

## Context

A quarantined source is only useful if the person can see what failed and how to fix it. Sync is the last command of the post-checkout hook, so a nonzero exit would make git checkout look failed and hooks already installed cannot be updated; the block is check, the staged gate and CI.
