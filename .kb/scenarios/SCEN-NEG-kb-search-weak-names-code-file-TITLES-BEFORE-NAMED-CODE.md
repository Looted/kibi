---
title: A weak search lists titles though the question names recorded code
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T14:24:47.885Z'
id: SCEN-NEG-kb-search-weak-names-code-file-TITLES-BEFORE-NAMED-CODE
type: scenario
---
Given a question that names recorded code and shares too few words with any decision, when kb_search matches weakly, then its next actions name only a kb_query of the requirement titles, so the agent lists titles before it reads the code it named.

packages/cli/tests/public/operations/discovery-search-anchors.test.ts rejects it.