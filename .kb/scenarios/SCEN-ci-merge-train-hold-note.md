---
title: A held pull request is told why once and boards when the hold clears
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-18T14:50:07.039Z'
id: SCEN-ci-merge-train-hold-note
type: scenario
---
A labelled pull request with passing checks is held by a release freeze. The merge train comments once with every reason, runs again without commenting, and boards the pull request on the first run after the freeze ends, with its train label still on. A new reason (a new head without a review) gets a new comment.