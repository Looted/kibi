---
title: A pnpm, Yarn or Bun project is told to run npm
status: active
expects: rejection
tags:
  - negative-path
  - cli
  - install
  - package-manager
origin:
  kind: agent
  recorded_at: '2026-12-08T18:29:50.710Z'
id: SCEN-NEG-kibi-install-commands-NPM-FOR-EVERY-PROJECT
type: scenario
---
Given a project with a pnpm-lock.yaml, yarn.lock or bun.lock, when doctor, bootstrap or a plugin check prints an install command, then it names pnpm add -D, yarn add -D or bun add -d, instead of npm install --save-dev, which would leave a second lockfile. packages/cli/tests/utils/package-manager.test.ts and packages/cli/tests/plugins/resolve-package.test.ts exercise it.

This is the failure side of the install commands requirement.