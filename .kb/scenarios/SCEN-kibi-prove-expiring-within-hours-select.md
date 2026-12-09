---
title: A receipt about to age out is selected
status: active
expects: success
tags:
  - ci
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:10.274Z'
id: SCEN-kibi-prove-expiring-within-hours-select
type: scenario
---
A test's passing receipt was recorded six days ago. `kibi prove --all --list` selects nothing, but `kibi prove --all --expiring-within 48 --list` lists the test, and with `--shard` or another selector it lists it only when the test is in that part. A test with a receipt recorded a day ago is not listed.
