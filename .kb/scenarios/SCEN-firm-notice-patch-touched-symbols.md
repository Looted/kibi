---
title: The firm-requirement notice for a patch or a whole-file write names only the symbols the change touches
status: active
expects: success
tags:
  - hooks
  - firm
origin:
  kind: agent
  recorded_at: '2026-12-17T02:02:28.089Z'
id: SCEN-firm-notice-patch-touched-symbols
type: scenario
---
Given a file whose functions implement different firm requirements, when an apply_patch hunk or a whole-file write changes one function, the notice names only that function's requirements; a patch that adds, deletes or moves a file, or whose lines cannot be found, names the whole file's.