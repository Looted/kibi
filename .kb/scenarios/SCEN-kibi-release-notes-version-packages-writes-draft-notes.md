---
title: version-packages writes draft release notes
status: active
origin:
  kind: agent
  recorded_at: '2026-12-09T00:10:42.016Z'
id: SCEN-kibi-release-notes-version-packages-writes-draft-notes
type: scenario
---
Given pending changesets with release entries, when the maintainer runs `bun run version-packages`, `prepare` writes `releases/notes/<release>.md` (Highlights, New, Performance, Behaviour changes, Fixes and one closing line for internal entries) before `changeset version` consumes the changesets, and `bun run scripts/kibi-release.ts notes` prints that file ahead of the package table.

scripts/tests/kibi-release.test.ts "draft release notes" and "runs a whole release" cover the draft and the notes command, and the version-packages fixture in scripts/tests/release-workflow-contract.test.ts runs the real command and reads the draft.
