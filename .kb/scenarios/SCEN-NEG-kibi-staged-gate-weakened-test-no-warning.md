---
title: A rewrite that keeps its checks, or a drop the old test survives, draws no warning
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:44:30.682Z'
text_ref: Given a staged commit that rewrites the test of a firm requirement without losing a check, or drops an assertion the old test still passes on the staged code, or runs with KIBI_STAGED_WEAKENING_WARNING=0, when kibi check --staged runs, then it prints no warning and lists no advisory, and when the replay cannot run it says the weakening could not be confirmed, and the exit code stays zero throughout.
id: SCEN-NEG-kibi-staged-gate-weakened-test-no-warning
type: scenario
---
Given a staged commit that rewrites the test of a firm requirement without losing a check, or drops an assertion the old test still passes on the staged code, or runs with KIBI_STAGED_WEAKENING_WARNING=0, when kibi check --staged runs, then it prints no warning and lists no advisory, and when the replay cannot run it says the weakening could not be confirmed, and the exit code stays zero throughout.

The control cases of packages/cli/tests/consumer/staged-weakening-warning.test.ts: the rewrite, the harmless drop, the opt-out and the replay that cannot run.