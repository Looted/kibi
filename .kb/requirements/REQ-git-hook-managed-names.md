---
title: Kibi-managed git hooks and block marker
status: open
priority: must
firmness: default
semantic_text: 'A Kibi-managed hook block shall open with # BEGIN kibi-managed. A Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite, pre-commit, pre-merge-commit or pre-push.'
semantic_clauses:
  - 'A Kibi-managed hook block shall open with # BEGIN kibi-managed.'
  - A Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite, pre-commit, pre-merge-commit or pre-push.
tags:
  - proof
origin:
  kind: agent
  ref: 'Adds pre-merge-commit and pre-push to the managed hooks, which the approved assumption rule needs. Earlier wording: maintainer decision 2026-10-27 on provable structural claims; the maintainer has not seen this added wording.'
  recorded_at: '2026-12-25T18:52:04.549Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b19aceae84b5e621c17f5bdcaf2302960248a6331814b34fb27a48158e153bd8
semantic_inventory:
  - claim_key: CLAIM-BD8967BCDC356469
    claim_text: 'A Kibi-managed hook block shall open with # BEGIN kibi-managed'
    role: normative
    status: modeled
    span:
      start: 0
      end: 62
  - claim_key: CLAIM-4F9B9F095F103D8B
    claim_text: A Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite, pre-commit, pre-merge-commit or pre-push
    role: normative
    status: modeled
    span:
      start: 64
      end: 178
    subjects:
      - kibi.git_hooks.managed
logic_claims:
  - CLAIM-BD8967BCDC356469
  - CLAIM-4F9B9F095F103D8B
id: REQ-git-hook-managed-names
type: req
required_evidence: tested
---
A Kibi-managed hook block shall open with # BEGIN kibi-managed. A Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite, pre-commit, pre-merge-commit or pre-push.

## Context

packages/cli/src/commands/init-helpers.ts names the hooks REQ-git-hook-effective-install installs into the effective hooks directory and the line that opens Kibi's managed block, so a re-install replaces only that block. Both are stated here so they are proved against the constants.

## Source

Maintainer decision, 2026-10-27, approving requirement rewrites and splits that let structural claims be proved: "Please work towards full proof." Restated 2026-10-28: "Can we do more than 7? Kibi doesn't have a UI, so it should be possible to proove more?"

## Why this changed

Kibi's git hooks refuse a merge commit made on the default branch, or a push to it, while an assumption is open (REQ-assumption-on-contested-firm-requirement, approved by the owner). That needs the pre-merge-commit and pre-push hooks, so kibi init manages them too.