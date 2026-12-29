---
title: 'Consumer test: the question about contradicted code reaches the person'
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T11:20:06.005Z'
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-contradiction-question
      target: default
  success_policy: all_required_first_attempt
id: TEST-contradiction-question-reaches-person
type: test
---
Records a contradicted review with its question through the installed CLI, commits the agent's edit, then reads kibi check, kibi signoff and the Claude Code stop hook.