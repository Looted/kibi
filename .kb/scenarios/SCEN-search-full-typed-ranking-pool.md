---
title: A typed query is weighed over every Markdown entity of that type
status: active
expects: success
tags:
  - search
origin:
  kind: agent
  recorded_at: '2026-12-22T21:30:14.477Z'
id: SCEN-search-full-typed-ranking-pool
type: scenario
---
Given one test entity containing the word "reset" among many that do not, a typed search for a misspelled "pasword reset" considers all of them and returns that entity.
