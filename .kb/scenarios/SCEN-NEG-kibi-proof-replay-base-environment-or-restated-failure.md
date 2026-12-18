---
title: An environment failure or a restated requirement is never a possible weakening
status: active
expects: rejection
tags:
  - negative-path
text_ref: Given a firm requirement whose old test fails on the new code only because the environment fails, or because the head test fails in the same replay tree, or because the range restated the requirement, when kibi proof replay-base runs, then the test is reported not_runnable or expected_change and never possible_weakening, and the command still exits zero.
origin:
  kind: agent
  recorded_at: '2026-12-17T15:22:33.544Z'
id: SCEN-NEG-kibi-proof-replay-base-environment-or-restated-failure
type: scenario
---
Given a firm requirement whose old test fails on the new code only because the environment fails, or because the head test fails in the same replay tree, or because the range restated the requirement, when kibi proof replay-base runs, then the test is reported not_runnable or expected_change and never possible_weakening, and the command still exits zero.

This is the failure side of the verdicts: a gate that blocks on possible_weakening must not be tripped by load, a broken replay tree or a deliberate change of the rule. packages/cli/tests/proof/replay-base-run.test.ts drives a scripted run through each of these cases.
