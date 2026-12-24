---
title: A cancelled run starts only its required aggregate check
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-24T13:48:33.747Z'
id: SCEN-ci-cancelled-run-stops
type: scenario
---
A newer push cancels the running pull request CI. Every job and step that has not started stays unstarted, except the required aggregate check, so the newer run does not wait for them.