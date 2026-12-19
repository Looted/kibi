---
title: A linked test that fails or enters no route fails the check
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T03:06:55.315Z'
tags:
  - negative-path
id: SCEN-NEG-changeset-claims-run-linked-tests
type: scenario
---
Given a link to a test that fails when run alone, matches no test, or passes without entering the CLI, an MCP tool or a host hook (a comment, a local fake, an unrelated process, dead code), when the claims check runs, it exits 1 and says whether the test failed, ran no test or reached no public route.