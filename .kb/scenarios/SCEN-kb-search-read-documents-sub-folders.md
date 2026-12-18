---
title: kb_search must read the documents in sub-folders of a lane directory under .kb as sync does
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:45.128Z'
id: SCEN-kb-search-read-documents-sub-folders
type: scenario
---
Given a requirement stored at .kb/requirements/team/group/REQ-x.md and implemented from src/a.ts, when kb_search names src/a.ts, then the requirement is among the results as for a document directly under the lane.