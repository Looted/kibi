---
title: A commit that restates a requirement anchors its code-change doubt
status: open
priority: should
firmness: default
tags:
  - firmness
  - search
  - hooks
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let''s do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".'
  recorded_at: '2026-12-08T17:21:12.537Z'
  approved_by: maintainer
rationale: In the Dec 8 2026 Qwen benchmark, Kibi showed a requirement in doubt because of the very commit that changed its code and restated it; the agent was told to distrust an accurate record.
semantic_text: When a commit restates a requirement's statement, Kibi must count that commit as the change the requirement records when it decides whether the requirement's code changed after that change.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3e96037930676d9fec64821dbf30fb6dd6990f8b29b9171b9f869d606cd237fe
semantic_inventory:
  - claim_key: CLAIM-109FFB0A1E0D0C3C
    status: modeled
    subjects:
      - kibi.requirement_code_change
    claim_text: When a commit restates a requirement's statement, Kibi must count that commit as the change the requirement records when it decides whether the requirement's code changed after that change
    role: condition
    span:
      start: 0
      end: 188
logic_claims:
  - CLAIM-109FFB0A1E0D0C3C
id: REQ-doubt-anchor-restated-statement
type: req
semantic_clauses:
  - When a commit restates a requirement's statement, Kibi must count that commit as the change the requirement records when it decides whether the requirement's code changed after that change.
---
When a commit restates a requirement's statement, Kibi must count that commit as the change the requirement records when it decides whether the requirement's code changed after that change.

## Context

In the Dec 8 2026 Qwen benchmark, Kibi showed a requirement in doubt because of the very commit that changed its code and restated it; the agent was told to distrust an accurate record.

## Source

> Maintainer decision, 2026-12-08, approving the proposed Kibi changes after the Qwen benchmark round: "Ok, let's do the no-brainer ones." Statement approved as written on 2026-12-08: "Approve all as written".
