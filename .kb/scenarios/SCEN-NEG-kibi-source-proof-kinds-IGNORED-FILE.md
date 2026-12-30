---
title: A changed Git-ignored file ages the source receipt that read it
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T10:23:48.571Z'
id: SCEN-NEG-kibi-source-proof-kinds-IGNORED-FILE
type: scenario
---
Given a passing source proof whose read touched a Git-ignored file, when only that file changes, then the receipt is stale and the claim is not proved, although the workspace snapshot is the one the receipt was proven on.