---
title: Every repository test file has a CI owner and Node 22/24 matrix legs are wired
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): Wire all 26 Prolog .plt suites without retries + zero-orphan-test CI check + Node 22/24 & Windows CI matrix legs.'
  recorded_at: '2026-12-21T19:01:26.902Z'
id: SCEN-ci-zero-orphan-and-node-matrix
type: scenario
---
Given the repository test tree, unit coverage shards, recursive Prolog --test-dir runner, and CI workflows, when the CI contract suites run, then every test file maps to an automatic CI owner, Prolog coverage runs without retry loops, and ci-node-runtime-matrix targets Node 22 and 24 on ubuntu-latest and windows-2025.