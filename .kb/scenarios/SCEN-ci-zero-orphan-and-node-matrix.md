---
title: Every repository test file has a CI owner and Node 22/24 matrix legs are wired
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.'
  recorded_at: '2026-12-21T19:01:26.902Z'
id: SCEN-ci-zero-orphan-and-node-matrix
type: scenario
---
Given the repository test tree, the workflows that pull requests trigger and the proof steps they run, when the CI contract suites run, then every test file is run by one of them, except the bundled SWI-Prolog suite that the release smoke workflow runs; Prolog coverage runs without retry loops; and ci-node-runtime-matrix targets Node 22 and 24 on ubuntu-latest and windows-2025.