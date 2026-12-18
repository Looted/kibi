---
title: A tarball that misses its bin or an install that warns fails the release dry run
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T16:05:37.823Z'
id: SCEN-release-dry-run-build-pack-install
type: scenario
---
Given a full clean clone that is versioned, refreshed and packed, when a tarball lacks a file its package.json bin, main, types or exports names, or installing the tarballs prints a peer-dependency, deprecated or engine warning, then the dry run reports each problem and exits non-zero.
