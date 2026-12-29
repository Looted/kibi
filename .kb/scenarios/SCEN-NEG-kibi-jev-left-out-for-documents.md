---
title: Leaving Jev out for prose documents is rejected
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T23:12:26.577Z'
id: SCEN-NEG-kibi-jev-left-out-for-documents
type: scenario
---
Given a set-up project with five prose documents and neither plugin configured, when kibi status runs, then a status that leaves Jev out of its offers is rejected.