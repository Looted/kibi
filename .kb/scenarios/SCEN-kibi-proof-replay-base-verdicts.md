---
title: A failing old test gets the verdict its change and its checks call for
status: active
text_ref: Given a firm requirement whose test and covered code changed between two revisions and whose old test fails on the new code, when kibi proof replay-base --json runs, then the result has the verdict expected_change when the range rewords the requirement, possible_weakening when the head test has fewer assertions and the requirement is unchanged, and behaviour_changed when the head test keeps its assertions, and each failing run is repeated once and checked against the head test in the same replay tree.
origin:
  kind: agent
  recorded_at: '2026-12-17T15:22:31.949Z'
id: SCEN-kibi-proof-replay-base-verdicts
type: scenario
---
Given a firm requirement whose test and covered code changed between two revisions and whose old test fails on the new code, when kibi proof replay-base --json runs, then the result has the verdict expected_change when the range rewords the requirement, possible_weakening when the head test has fewer assertions and the requirement is unchanged, and behaviour_changed when the head test keeps its assertions, and each failing run is repeated once and checked against the head test in the same replay tree.

This is the success side of the verdicts. packages/cli/tests/proof/replay-base-command.test.ts replays a real Git repository through each verdict class, and replay-base-checks.test.ts fixes what counts as a lost or loosened check in JavaScript, TypeScript, Python and the generic fallback.
