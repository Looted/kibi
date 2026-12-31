---
title: A SQL source proof without the plugin is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:05:15.344Z'
id: SCEN-kibi-sql-source-proofs-no-plugin
type: scenario
---
Given a project that does not activate the SQL plugin, when a source proof reads format sql, then it is refused and the refusal names what to install and add.