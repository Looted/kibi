---
status: active
title: A develop push whose tree or check status diverges from the passing run executes CI in full
origin:
  kind: agent
  recorded_at: '2026-12-21T13:49:23.742Z'
id: SCEN-NEG-develop-push-reuse-passing-pull-request-VIOLATED
type: scenario
expects: rejection
---
Given a push to refs/heads/develop whose tree differs from the merged head's attested tree, or whose commit is not a two-parent merge, or whose merged head's latest run or ci-required check failed, when ci-check-reuse.ts decide-train runs, then it refuses reuse and returns mode "execute" so CI runs in full.
