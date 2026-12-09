---
title: kibi prove expiring-within selection
status: active
fact_kind: subject
subject_key: kibi.cli.prove_expiring_within
canonical_key: kibi_cli_prove_expiring_within
origin:
  kind: agent
  recorded_at: '2026-12-09T13:50:32.133Z'
id: FACT-SUBJECT-kibi-cli-prove-expiring-within
type: fact
---
How `kibi prove --expiring-within <hours>` narrows the tests a selector picked to those without a current passing receipt as of a later clock, so receipts about to age out are re-proved before they do.
