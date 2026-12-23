---
title: A staged coverage-only test name is refused
status: active
expects: rejection
tags:
  - pre-commit
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T03:29:58.655Z'
id: SCEN-NEG-coverage-only-test-ratchet-ADDED
type: scenario
---
Given a repository where a test is renamed to a `*.coverage.test.*` name or a new `*-coverage.test.*` file is staged, when the check runs on the index or on the branch range, then it names the files and exits 1. A file under coverage-isolates/, a moved coverage-only test and a file a merged branch already has are not refused.
