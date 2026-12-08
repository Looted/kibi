---
title: A workspace member's install command ignores the lockfile at the workspace root
status: active
expects: rejection
tags:
  - negative-path
  - cli
  - install
  - package-manager
origin:
  kind: agent
  recorded_at: '2026-12-08T18:29:51.465Z'
id: SCEN-NEG-kibi-install-commands-LOCKFILE-OF-WORKSPACE-ROOT-MISSED
type: scenario
---
Given a workspace member with no lockfile of its own below a workspace root that has one, or a package.json packageManager field and no lockfile, when an install command is printed for the member, then it uses that root's package manager, and a member's own lockfile wins over the root's. packages/cli/tests/utils/package-manager.test.ts "reads the nearest lockfile, also a workspace root's", "falls back to the packageManager field" and "prefers a member's own lockfile to the workspace root's" exercise it.

This is the failure side of the install commands requirement.