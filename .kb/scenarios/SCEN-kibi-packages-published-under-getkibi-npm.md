---
title: A project installed before the scope move keeps working while it moves to @getkibi
status: active
priority: must
tags:
  - release
  - npm
  - scope-move
origin:
  kind: agent
  recorded_at: '2026-12-08T18:28:30.923Z'
id: SCEN-kibi-packages-published-under-getkibi-npm
type: scenario
---
Given a project that installed kibi-cli, kibi-mcp and kibi-core before the move, when it runs npm update, each unscoped package resolves to a deprecated forwarding release inside the caret range of its last unscoped release, which depends on the exact matching @getkibi package and re-exports its modules, types and the kibi and kibi-mcp commands. The prepare script and the host launchers find the CLI and MCP server whether the project declares @getkibi/cli and @getkibi/mcp or the unscoped names, also when only a workspace member declares them. scripts/tests/build-legacy-shims.test.ts, packages/cli/tests/commands/hooks-install-mutation.test.ts and packages/cursor/tests/launch-kibi-mcp.test.ts exercise it.