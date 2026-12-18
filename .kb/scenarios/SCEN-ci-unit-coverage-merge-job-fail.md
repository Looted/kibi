---
title: Patch coverage and the line-coverage floor fail the merge job
status: active
origin:
  kind: agent
  recorded_at: '2026-12-17T15:30:44.706Z'
id: SCEN-ci-unit-coverage-merge-job-fail
type: scenario
---
Given a pull request that adds an executable line no unit test runs, when the merge job checks the merged LCOV against the diff from the merge-base, then it fails and names the file and line; given merged line coverage below the floor in scripts/coverage-floor.json, the unit coverage run fails and prints the distance to 100%.
