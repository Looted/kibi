---
title: A weak search that names recorded code points at its file
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-11T14:24:46.919Z'
id: SCEN-kb-search-weak-names-code-file
type: scenario
---
Given a question that names recorded code and shares too few words with any decision, when kb_search matches weakly or abstains, then its next actions name a kb_query of the code's file first and the requirement titles after it.

packages/cli/tests/public/operations/discovery-search-anchors.test.ts exercises it.