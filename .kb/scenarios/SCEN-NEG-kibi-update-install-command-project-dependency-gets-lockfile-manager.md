---
title: A project dependency is told to use a package manager other than its lockfile's
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:13.711Z'
id: SCEN-NEG-kibi-update-install-command-project-dependency-gets-lockfile-manager
type: scenario
---
Given kibi as a dependency of a project with a pnpm lockfile, when the notice prints inside that project, then it names npm, which this requirement rejects.

This is the failure side of REQ-kibi-update-install-command.