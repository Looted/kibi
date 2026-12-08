---
title: The prepare script does not stop installing hooks when a project uses the other package name
status: active
expects: rejection
tags:
  - negative-path
  - release
  - scope-move
origin:
  kind: agent
  recorded_at: '2026-12-08T18:28:32.555Z'
id: SCEN-NEG-kibi-packages-published-under-getkibi-npm-ONE-NAME-ONLY
type: scenario
---
Given a project whose package.json declares kibi-cli instead of @getkibi/cli, or declares @getkibi/cli only in a workspace member, when its dependencies install, then the prepare step still runs kibi hooks install, instead of finding no CLI and silently installing no hooks. packages/cli/tests/commands/hooks-install-mutation.test.ts "the prepare command runs the CLI under either name, also from a workspace member" exercises it.

This is the failure side of the scope-move requirement.