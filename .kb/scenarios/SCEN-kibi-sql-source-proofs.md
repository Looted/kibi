---
title: A SQL source proof reads the database the migrations build
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T05:05:05.158Z'
id: SCEN-kibi-sql-source-proofs
type: scenario
---
Given a project whose package.json names its migrations in a kibi.schemas entry and activates the SQL plugin, when a source proof reads format sql, then the plugin runs the whole entry and the claim is decided on the tables, columns and foreign keys of the database that results; without the plugin the read is refused with the command and configuration to add.