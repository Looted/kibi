---
title: kibi migrate leaves an uncommitted requirement without an inventory
status: active
expects: rejection
tags:
  - negative-path
  - migrate
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:35.001Z'
id: SCEN-NEG-migrate-derives-inventories-new-requirements
type: scenario
---
Given a requirement HEAD does not contain, when kibi migrate skips it because the workspace compiled it, the first commit is refused by the staged gate and the test's assertion on the derived inventory fails.