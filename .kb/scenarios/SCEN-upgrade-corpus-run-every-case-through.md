---
title: A corpus case commits through the installed hook under every package manager and layout
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T16:04:35.548Z'
id: SCEN-upgrade-corpus-run-every-case-through
type: scenario
---
Given an upgrade-corpus case restored next to a Kibi installed from the packed tarballs with one package manager, at the repository root or in a workspace member folder, when kibi hooks install runs and git commit runs, then the hook finds the installed Kibi, the commit is accepted or refused only with the listed findings, and every kibi doctor check passes.
