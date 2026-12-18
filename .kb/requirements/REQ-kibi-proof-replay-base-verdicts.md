---
title: Proof replay-base gives each replayed test a verdict a gate could block on
status: open
priority: should
tags:
  - proof
  - report-only
semantic_text: 'Kibi proof replay-base must give each replayed test one verdict: passes, expected_change, possible_weakening, behaviour_changed, not_runnable or skipped. The command must give a failing old test the verdict possible_weakening only when the revision range leaves the requirements of the test alone and the head test has strictly fewer or looser checks than the base test. The command must report a failure that names the environment, or that the head test also shows in the same replay tree, as not_runnable and not as a failure. The command must run a failing replay a second time before it classifies it.'
required_evidence: tested
origin:
  kind: agent
  ref: 'Owner request, 2026-12-17: make the replay-base output precise enough that a future gate could block on one verdict class, and measure it on Kibi''s own history before any gate. Maintainer decision, 2026-12-17, approving the replay verdicts requirement as written: "Approve it as is".'
  approved_by: maintainer
  recorded_at: '2026-12-17T15:21:15.256Z'
rationale: 'Owner request, 2026-12-17: make the replay-base output precise enough that a future gate could block on one verdict class, and measure it on Kibi''s own history before any gate.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0f88c856be259a147a848a5767d2c9b7c151a5a3271b94e10b6c751cd4095708
semantic_inventory:
  - claim_key: CLAIM-CBA54ED2899165E8
    claim_text: 'Kibi proof replay-base must give each replayed test one verdict: passes, expected_change, possible_weakening, behaviour_changed, not_runnable or skipped'
    role: normative
    status: modeled
    span:
      start: 0
      end: 152
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-10F98EFB33BA59BE
    claim_text: The command must give a failing old test the verdict possible_weakening only when the revision range leaves the requirements of the test alone and the head test has strictly fewer or looser checks than the base test
    role: normative
    status: modeled
    span:
      start: 154
      end: 369
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-D8A58DBDBE7D93C1
    claim_text: The command must report a failure that names the environment, or that the head test also shows in the same replay tree, as not_runnable and not as a failure
    role: normative
    status: modeled
    span:
      start: 371
      end: 527
    subjects:
      - kibi.proof_replay_base
  - claim_key: CLAIM-1D84118C01D80B26
    claim_text: The command must run a failing replay a second time before it classifies it
    role: normative
    status: modeled
    span:
      start: 529
      end: 604
    subjects:
      - kibi.proof_replay_base
logic_claims:
  - CLAIM-CBA54ED2899165E8
  - CLAIM-10F98EFB33BA59BE
  - CLAIM-D8A58DBDBE7D93C1
  - CLAIM-1D84118C01D80B26
id: REQ-kibi-proof-replay-base-verdicts
type: req
---
Kibi proof replay-base must give each replayed test one verdict: passes, expected_change, possible_weakening, behaviour_changed, not_runnable or skipped. The command must give a failing old test the verdict possible_weakening only when the revision range leaves the requirements of the test alone and the head test has strictly fewer or looser checks than the base test. The command must report a failure that names the environment, or that the head test also shows in the same replay tree, as not_runnable and not as a failure. The command must run a failing replay a second time before it classifies it.

## Context

Owner request, 2026-12-17: make the replay-base output precise enough that a future gate could block on one verdict class, and measure it on Kibi's own history before any gate.

## Source

> Owner request, 2026-12-17: make the replay-base output precise enough that a future gate could block on one verdict class, and measure it on Kibi's own history before any gate. Maintainer decision, 2026-12-17, approving the replay verdicts requirement as written: "Approve it as is".
