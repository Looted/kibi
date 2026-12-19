---
title: The differential job compares the hunt corpus with the last release
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:01.423Z'
id: SCEN-ci-differential-job-fail-pull-request
type: scenario
---
Given a pull request whose build prints a different normalized output than the last published release for a corpus scenario, when no pending changeset declares that scenario, then the job fails and shows the differing lines; given a declared scenario that does not differ, or a build that lacks the behaviour the scenario asserts, it fails too; given a declared difference, it passes.
