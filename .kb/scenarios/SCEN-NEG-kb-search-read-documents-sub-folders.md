---
title: kb_search must read the documents in sub-folders of a lane directory under .kb as sync does
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:46.136Z'
id: SCEN-NEG-kb-search-read-documents-sub-folders
type: scenario
---
Given a requirement stored in a sub-folder of its lane, when kb_search names the file it is implemented from, then the results are not empty.