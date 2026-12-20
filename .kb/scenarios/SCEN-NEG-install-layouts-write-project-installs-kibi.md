---
title: The install layouts refuse a project without a CLI tarball
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:20:06.010Z'
id: SCEN-NEG-install-layouts-write-project-installs-kibi
type: scenario
---
Given a folder of tarballs that holds no @getkibi/cli tarball, when a project is written, or when an install leaves no kibi binary, then the install layouts throw instead of reporting an installed Kibi.
