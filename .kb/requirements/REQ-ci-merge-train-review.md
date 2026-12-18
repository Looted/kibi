---
title: The merge train boards a pull request only with a recorded review of its current head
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
  recorded_at: '2026-12-18T15:28:31.066Z'
semantic_text: When review is required, the merge train boards a pull request, other than a receipt refresh, only when a repository owner, member or collaborator recorded a passing review of its current head, or of an earlier head whose later commits only merge the base branch or refresh test receipts.
rationale: None of the 16 pull requests examined after a pre-release bug hunt had a review on record, and a fresh reader found 14 defects in five of them within 90 minutes. The author's own tests share the author's assumptions, so one reader with fresh context has to look at every pull request before it lands. A review of an old head says nothing about later code, so only merges of the base branch and receipt refreshes, which add no reviewed content, keep it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7528cd9a138db39f1d666c4a72eb935b33ddd4eba537cc0a173e0ea26ccc1fcd
semantic_inventory:
  - claim_key: CLAIM-974AED10108DDA5F
    claim_text: When review is required, the merge train boards a pull request, other than a receipt refresh, only when a repository owner, member or collaborator recorded a passing review of its current head, or of an earlier head whose later commits only merge the base branch or refresh test receipts
    role: condition
    status: modeled
    span:
      start: 0
      end: 287
logic_claims:
  - CLAIM-974AED10108DDA5F
id: REQ-ci-merge-train-review
type: req
---
When review is required, the merge train boards a pull request, other than a receipt refresh, only when a repository owner, member or collaborator recorded a passing review of its current head, or of an earlier head whose later commits only merge the base branch or refresh test receipts.

## Context

None of the 16 pull requests examined after a pre-release bug hunt had a review on record, and a fresh reader found 14 defects in five of them within 90 minutes. The author's own tests share the author's assumptions, so one reader with fresh context has to look at every pull request before it lands. A review of an old head says nothing about later code, so only merges of the base branch and receipt refreshes, which add no reviewed content, keep it.
