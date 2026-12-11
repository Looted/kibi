---
title: A question that names recorded code is searched with its file
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-11T14:24:44.017Z'
id: SCEN-kb-search-anchors-on-named-code
type: scenario
---
Given a question that names a recorded symbol such as fixtureFamily() or a file such as src/fixture.ts that a recorded symbol lives in, and passes no sourceLocations, when kb_search runs, then it ranks and answers as if that file had been passed as sourceLocations, names the requirements linked to it as governing, and lists the file in queryAnalysis.inferredSourceLocations, over the CLI JSON route and MCP alike.

packages/cli/tests/public/operations/discovery-search-anchors.test.ts and documentation/tests/e2e/packed/search-source-anchors.test.ts exercise it.