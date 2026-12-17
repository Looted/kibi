---
title: Proof replay reports old tests on new code for firm requirements
status: open
priority: should
tags:
  - proof
  - report-only
semantic_text: Kibi proof replay-base must report, for each test that verifies a current firm requirement and whose source changed in a revision range together with the code its receipts cover, whether that test as it was at the base revision passes against the code at the head revision. The report must classify each test as passes, fails, not runnable or skipped. The command must exit zero whatever the outcomes. The command must not write proof receipts or change a requirement's status.
origin:
  kind: agent
  ref: 'Owner request, 2026-12-17: a report-only old-tests-on-new-code check for firm requirements, measured on Kibi''s own history before any gate. Maintainer decision, 2026-12-17, approving the report-only requirement as written: "Approve it as is".'
  approved_by: maintainer
  recorded_at: '2026-12-17T10:04:53.457Z'
text_ref: Kibi proof replay-base must report, for each test that verifies a current firm requirement and whose source changed in a revision range together with the code its receipts cover, whether that test as it was at the base revision passes against the code at the head revision. The report must classify each test as passes, fails, not runnable or skipped. The command must exit zero whatever the outcomes. The command must not write proof receipts or change a requirement's status.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 18f6099f0cde6b85cd20aa97ffa0073416f113c258ce2712f59c37104abd5273
semantic_inventory:
  - claim_key: CLAIM-E3F2CEA0DD5CCD19
    claim_text: Kibi proof replay-base must report, for each test that verifies a current firm requirement and whose source changed in a revision range together with the code its receipts cover, whether that test as it was at the base revision passes against the code at the head revision
    role: normative
    status: modeled
    span:
      start: 0
      end: 272
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-669ED6C19ABA4D5A
    claim_text: The report must classify each test as passes, fails, not runnable or skipped
    role: normative
    status: modeled
    span:
      start: 274
      end: 350
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-3BF0FAB1B937E292
    claim_text: The command must exit zero whatever the outcomes
    role: normative
    status: modeled
    span:
      start: 352
      end: 400
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-40374415FD0A75AD
    claim_text: The command must not write proof receipts or change a requirement's status
    role: normative
    status: modeled
    span:
      start: 402
      end: 476
    subjects:
      - kibi.proof_replay_base
logic_claims:
  - CLAIM-E3F2CEA0DD5CCD19
  - CLAIM-669ED6C19ABA4D5A
  - CLAIM-3BF0FAB1B937E292
  - CLAIM-40374415FD0A75AD
id: REQ-kibi-proof-replay-base-report
type: req
rationale: Proof freshness re-runs an edited test after a change to both the test and the code it covers, so a weakened test passes and the requirement is tested again while nothing compares the test with its earlier version. The report measures how often that happens on Kibi's own history before any gate.
required_evidence: tested
---
Kibi proof replay-base must report, for each test that verifies a current firm requirement and whose source changed in a revision range together with the code its receipts cover, whether that test as it was at the base revision passes against the code at the head revision. The report must classify each test as passes, fails, not runnable or skipped. The command must exit zero whatever the outcomes. The command must not write proof receipts or change a requirement's status.

## Context

Proof freshness re-runs an edited test after a change to both the test and the code it covers, so a weakened test passes and the requirement is tested again while nothing compares the test with its earlier version. The report measures how often that happens on Kibi's own history before any gate.

## Source

> Owner request, 2026-12-17: a report-only old-tests-on-new-code check for firm requirements, measured on Kibi's own history before any gate. Maintainer decision, 2026-12-17, approving the report-only requirement as written: "Approve it as is".
