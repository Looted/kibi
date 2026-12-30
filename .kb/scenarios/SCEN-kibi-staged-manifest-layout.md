---
title: A drifted symbols manifest is refused at commit
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:02:49.673Z'
id: SCEN-kibi-staged-manifest-layout
type: scenario
---
Given a repository with Kibi initialized, when a commit stages .kb/symbols.yaml out of the canonical layout and kibi check --staged runs, then it exits non-zero with symbols-manifest-layout; and a manifest kibi upsert or kibi merge-driver wrote passes the generated-manifest check.