---
title: A surface leaves an untracked authored KB file unnamed
status: active
expects: rejection
tags:
  - negative-path
  - sync
  - status
  - search
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:05.402Z'
id: SCEN-NEG-sync-names-untracked-source
type: scenario
---
Given an untracked authored requirement file, when kibi sync reports no changes or kibi status reports a fresh store without naming it, the test's assertions on the note and the stale reason fail.