---
title: The update notice names the command for the way Kibi was installed
status: active
priority: should
tags:
  - cli
  - update-notice
  - npm-scope
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:42.034Z'
id: SCEN-kibi-update-install-command
type: scenario
---
Given a newer @getkibi/cli release, when the update notice is shown for a copy run from the npx cache, a Bun global install, a project dependency with a pnpm, yarn, bun or npm lockfile at the project root, or a global npm install, then it names npx @getkibi/cli@latest, bun add -g, the matching add command of the project's package manager, or npm install -g respectively; a project install used from outside the project gets the global command. packages/cli/tests/update-check.test.ts "updateInstallCommand" exercises it.