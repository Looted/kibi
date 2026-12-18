---
title: A range verdict that differs from the staged gate's for the same diff fails the contract
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-17T16:51:21.333Z'
id: SCEN-NEG-check-changed-base-range-DIFFERS
type: scenario
---
Given a branch holding one commit, a kibi check --changed --base verdict whose blocking findings differ from what kibi check --staged gives once the same diff is staged onto the base, or that leaves the real index, HEAD or working tree changed, fails the test's assertions.

## Context

The failure side of REQ-kibi-check-changed-base-ref-kb, assuming the fact that counts such differing verdicts is above zero.
