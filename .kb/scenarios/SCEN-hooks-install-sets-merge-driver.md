---
title: 'REQ-hooks-install-sets-merge-driver: happy path'
status: active
expects: success
priority: must
tags:
  - hooks
  - git
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:39.703Z'
id: SCEN-hooks-install-sets-merge-driver
type: scenario
---
Given a checkout whose .gitattributes routes .kb/symbols.yaml to merge=kibi and whose merge.kibi.driver is unset, when kibi hooks install runs (quiet or not), then it sets merge.kibi.driver in the repository's own Git config to the project-local kibi merge-driver command with %O %A %B and says so; a hook manager owning the hooks does not stop it. merge-driver-setup.test.ts and hooks-install-mutation.test.ts exercise it.