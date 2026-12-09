---
title: Receipts are refreshed before they expire
status: active
expects: success
tags:
  - ci
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-09T13:52:36.209Z'
id: SCEN-receipt-refresh-workflow-re-prove-develop
type: scenario
---
Three days after the last full proof of develop, the daily job runs `kibi prove --all --expiring-within 48`, re-proves the tests whose receipts would expire within two days, and opens one pull request into develop with `.kb/tests/<id>.md` files only, labelled for the merge train. The next run finds that pull request open and ends without proving.
