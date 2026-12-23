---
title: An edit of production code in a test-named directory below src gets source guidance
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T03:32:49.049Z'
id: SCEN-kibi-hook-src-directory-names
type: scenario
---
Given a Kibi workspace and a source file in src/specs, src/test or src/fixtures with no linked requirement,
when a hook sees an edit of it,
then the agent is told that no symbol in the file is linked to a requirement yet.
A spec file, a __tests__ directory, a Java test root and a test directory above src still count as test code and get no such note.
