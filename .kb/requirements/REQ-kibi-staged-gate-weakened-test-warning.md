---
title: The commit gate warns when a test of a firm requirement lost a check
status: open
priority: should
required_evidence: tested
tags:
  - proof
  - report-only
  - commit-gate
origin:
  kind: agent
  ref: 'Owner decision, 2026-12-17: "Warn at commit first". The pre-commit hook prints possible-weakening warnings without blocking; after about 40 more merges the warning''s precision is checked, and only then may it become a hard gate, which needs the owner''s approval. Maintainer decision, 2026-12-17, approving the commit-time warning requirement as written: "Approve it as is".'
  approved_by: maintainer
  recorded_at: '2026-12-17T17:45:44.003Z'
rationale: 'Owner decision, 2026-12-17: "Warn at commit first". The pre-commit hook prints possible-weakening warnings without blocking; after about 40 more merges the warning''s precision is checked, and only then may it become a hard gate, which needs the owner''s approval.'
semantic_text: The commit gate kibi check --staged must warn without blocking the commit when a test that verifies a current firm requirement loses or loosens a check in the same commit as the code it covers, the commit leaves the requirement alone, and the test as it is at HEAD fails on the staged code. The gate must keep its exit code, and write no proof receipt, requirement status or knowledge file, when it warns. The gate must replay a test only when the comparison of its checks finds a lost or loosened check, and must bound the replay in time. The gate must list the warning as a non-blocking advisory in its JSON output.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 45b9bcfcf2b84e6a4125c1bc2c685bab613cf97f412cdcb434790b2ca1f4b540
semantic_inventory:
  - claim_key: CLAIM-3E4D52D50EDEC7A6
    claim_text: The commit gate kibi check --staged must warn without blocking the commit when a test that verifies a current firm requirement loses or loosens a check in the same commit as the code it covers, the commit leaves the requirement alone, and the test as it is at HEAD fails on the staged code
    role: normative
    status: modeled
    span:
      start: 0
      end: 289
  - claim_key: CLAIM-40404FF1E902A5CC
    claim_text: The gate must keep its exit code, and write no proof receipt, requirement status or knowledge file, when it warns
    role: normative
    status: modeled
    span:
      start: 291
      end: 404
  - claim_key: CLAIM-E0928B9B71652526
    claim_text: The gate must replay a test only when the comparison of its checks finds a lost or loosened check, and must bound the replay in time
    role: normative
    status: modeled
    span:
      start: 406
      end: 538
  - claim_key: CLAIM-894F891786D15462
    claim_text: The gate must list the warning as a non-blocking advisory in its JSON output
    role: normative
    status: modeled
    span:
      start: 540
      end: 616
logic_claims:
  - CLAIM-3E4D52D50EDEC7A6
  - CLAIM-40404FF1E902A5CC
  - CLAIM-E0928B9B71652526
  - CLAIM-894F891786D15462
id: REQ-kibi-staged-gate-weakened-test-warning
type: req
---
The commit gate kibi check --staged must warn without blocking the commit when a test that verifies a current firm requirement loses or loosens a check in the same commit as the code it covers, the commit leaves the requirement alone, and the test as it is at HEAD fails on the staged code. The gate must keep its exit code, and write no proof receipt, requirement status or knowledge file, when it warns. The gate must replay a test only when the comparison of its checks finds a lost or loosened check, and must bound the replay in time. The gate must list the warning as a non-blocking advisory in its JSON output.

## Context

Owner decision, 2026-12-17: "Warn at commit first". The pre-commit hook prints possible-weakening warnings without blocking; after about 40 more merges the warning's precision is checked, and only then may it become a hard gate, which needs the owner's approval.

## Source

> Owner decision, 2026-12-17: "Warn at commit first". The pre-commit hook prints possible-weakening warnings without blocking; after about 40 more merges the warning's precision is checked, and only then may it become a hard gate, which needs the owner's approval. Maintainer decision, 2026-12-17, approving the commit-time warning requirement as written: "Approve it as is".
