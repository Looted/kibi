---
title: CI differential gate
status: active
fact_kind: subject
subject_key: kibi.ci.differential_gate
canonical_key: kibi.ci.differential_gate
text_ref: scripts/differential/main.ts
origin:
  kind: agent
  recorded_at: '2026-12-18T15:00:27.176Z'
id: FACT-ci-differential-gate-subject
type: fact
---
The CI check that runs the hunt corpus with the last published release and with the branch's build and compares the two normalized outputs, together with the changeset markers that declare intended differences. It is separate from the unit suites that test its code.
