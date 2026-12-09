---
title: release:check fails on a changeset without a valid release marker and entry
status: active
expects: rejection
tags:
  - negative-path
  - release
origin:
  kind: agent
  recorded_at: '2026-12-09T00:12:21.601Z'
id: SCEN-NEG-kibi-release-notes-changesets-carry-release-entry
type: scenario
---
Given a pending changeset with no release marker, an unknown category or flag, no bold-titled first paragraph, or a performance entry with no number, when `bun run release:check` runs, then it exits 1 and names the file and how to fix it instead of passing.

The failure side of the release entry. scripts/tests/kibi-release.test.ts "parseChangesetEntry" (missing marker, malformed marker, unknown category and flag, bold title, performance number) and "release:check fails on them and names the file" exercise it.
