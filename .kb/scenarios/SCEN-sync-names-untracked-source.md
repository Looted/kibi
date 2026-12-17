---
title: kibi sync, kibi status and kb_search name an authored KB file git does not track and say to stage it
status: active
expects: success
tags:
  - sync
  - status
  - search
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:04.215Z'
id: SCEN-sync-names-untracked-source
type: scenario
---
Given a hand-written requirement file that git does not track and no pending-source receipt covers, when the person runs kibi sync, kibi status or kb_search, each names the file and says to run git add for it.