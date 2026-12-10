---
title: kibi prove --expiring-within selects receipts that expire soon
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-09, approving a scheduled job that re-proves proof receipts before they expire: "Yes, please."'
  approved_by: maintainer
  recorded_at: '2026-12-09T14:08:22.010Z'
rationale: 'A proof receipt is current for seven days, so a test nobody touched turns the proof gate red once its receipt ages out, with no commit having changed anything. Selecting the receipts that expire soon lets them be re-proved before they do, without relaxing the age limit. Source: the maintainer''s approval of a scheduled receipt refresh, 2026-12-09.'
semantic_text: kibi prove --expiring-within <hours> must select every test whose passing receipt will have expired that many hours from now.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a87527cd080a4df94d5ade37549728eadfcbd1049233ec69908df2b279c2f49c
semantic_inventory:
  - claim_key: CLAIM-8EE7BB7675FFC578
    claim_text: kibi prove --expiring-within <hours> must select every test whose passing receipt will have expired that many hours from now
    role: normative
    status: modeled
    span:
      start: 0
      end: 124
    subjects:
      - kibi.cli.prove_expiring_within
logic_claims:
  - CLAIM-8EE7BB7675FFC578
id: REQ-kibi-prove-expiring-within-hours-select
type: req
required_evidence: tested
---
kibi prove --expiring-within <hours> must select every test whose passing receipt will have expired that many hours from now.

## Context

A proof receipt is current for seven days, so a test nobody touched turns the proof gate red once its receipt ages out, with no commit having changed anything. Selecting the receipts that expire soon lets them be re-proved before they do, without relaxing the age limit. Source: the maintainer's approval of a scheduled receipt refresh, 2026-12-09.
