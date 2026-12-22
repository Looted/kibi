---
status: active
title: Develop push reuses CI checks only when the merge tree matches the passing run's attestation
origin:
  kind: agent
  recorded_at: '2026-12-21T13:43:16.574Z'
id: SCEN-develop-push-reuse-passing-pull-request
type: scenario
---
Given a push to refs/heads/develop whose commit is a two-parent merge of a landed merge train or directly merged pull request, when ci-check-reuse.ts decide-train inspects the merge commit's git tree against the merged head's passing pull_request run attestation and ci-required check, then it reuses the checks if and only if the attested git tree matches HEAD^{tree} and the required check succeeded.
