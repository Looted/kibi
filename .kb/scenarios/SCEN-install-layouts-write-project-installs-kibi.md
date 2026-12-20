---
title: The install layouts write a project for each package manager and layout
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T16:17:32.388Z'
id: SCEN-install-layouts-write-project-installs-kibi
type: scenario
---
Given a folder of packed tarballs, when a project is written for npm, pnpm, Yarn or Bun with Kibi at the root or in a workspace member, then its manifests pin every sibling package to its tarball, and the install is started from the folder of the layout and finds the kibi binary the manager linked.
