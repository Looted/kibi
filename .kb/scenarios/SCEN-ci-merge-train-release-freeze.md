---
title: The merge train keeps feature pull requests off the train during a release freeze
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:14.039Z'
id: SCEN-ci-merge-train-release-freeze
type: scenario
---
A feature pull request carries the train label and its checks passed while a release freeze announced in the base branch's freeze file is in force or about to start. The merge train does not board it, comments once on the pull request with the time it can board, and boards it after the freeze ends. A pull request labelled as a release fix, the release pull request and a receipt refresh board as usual.