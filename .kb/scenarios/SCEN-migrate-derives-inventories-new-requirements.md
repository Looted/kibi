---
title: kibi migrate derives the inventory of a requirement HEAD does not contain, as well as of those whose content demands one
status: active
expects: success
tags:
  - migrate
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:33.834Z'
id: SCEN-migrate-derives-inventories-new-requirements
type: scenario
---
Given a requirement that is untracked or staged as new and that the workspace already compiled, when the person runs kibi migrate, it derives the semantic inventory the staged gate demands, and a requirement HEAD holds under the legacy layout is not derived for.