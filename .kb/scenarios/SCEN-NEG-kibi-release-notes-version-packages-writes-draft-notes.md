---
title: version-packages refuses changesets that have no valid release entry and writes no draft
status: active
expects: rejection
tags:
  - negative-path
  - release
origin:
  kind: agent
  recorded_at: '2026-12-09T00:12:28.659Z'
id: SCEN-NEG-kibi-release-notes-version-packages-writes-draft-notes
type: scenario
---
Given a pending changeset without a valid release marker and entry, when `bun run version-packages` runs `prepare`, then it fails naming each problem and writes neither `releases/notes/<release>.md` nor the carrier changeset, instead of producing notes with a hole in them.

scripts/tests/kibi-release.test.ts "prepare refuses changesets without a valid entry and writes nothing" exercises it.
