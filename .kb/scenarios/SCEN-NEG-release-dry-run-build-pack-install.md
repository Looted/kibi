---
title: A tarball that misses a file or an install that warns fails the dry run
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:21:26.957Z'
id: SCEN-NEG-release-dry-run-build-pack-install
type: scenario
---
Given a tarball that lacks a file its package.json names, or an install that prints a peer-dependency, deprecated or engine warning, when the dry run checks the tarballs and installs them, then it reports the problem and exits non-zero instead of passing.
