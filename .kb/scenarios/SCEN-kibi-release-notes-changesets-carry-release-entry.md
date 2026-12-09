---
title: Changesets carry their release-notes entry
status: active
origin:
  kind: agent
  recorded_at: '2026-12-09T00:10:37.637Z'
id: SCEN-kibi-release-notes-changesets-carry-release-entry
type: scenario
---
Given a pending changeset whose body opens with `<!-- release: fix -->` and a paragraph that starts with a bold title ending in a period, when `bun run release:check` runs, it accepts the changeset; given one with no marker, an unknown category or flag, no bold title, or a performance entry without a number, it exits 1 and names the file and how to fix it.

scripts/tests/kibi-release.test.ts `parseChangesetEntry` and `changesetReleaseProblems` exercise each case, and "release:check fails on them and names the file" runs the check itself.
