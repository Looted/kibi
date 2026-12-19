---
title: The differential job reads markers from the changelog sections the last release lacks
status: active
origin:
  kind: agent
  recorded_at: '2026-12-19T00:14:46.106Z'
id: SCEN-ci-differential-changelog-declarations
type: scenario
---
Given a release pull request whose version step has moved the changeset text into each package's CHANGELOG.md, when a scenario differs from the last release and a changelog section newer than that package's published version carries its marker, then the job counts the marker as a declaration; a marker in a section at or below the published version is not read, and a package with no published version has every section read.
