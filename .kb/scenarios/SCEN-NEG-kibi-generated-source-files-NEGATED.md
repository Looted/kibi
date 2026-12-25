---
title: A file a negated generatedPaths pattern matches still needs a requirement link
status: active
expects: rejection
priority: should
tags:
  - negative-path
  - plugin
  - multilingual
origin:
  kind: agent
  ref: Written for REQ-kibi-generated-source-files from the behaviour packages/cli/tests/commands/check-staged-generated.test.ts exercises
  recorded_at: '2026-12-25T21:34:49.206Z'
id: SCEN-NEG-kibi-generated-source-files-NEGATED
type: scenario
---
Given package.json kibi.generatedPaths holds src/gen/** and !src/gen/hand.ts, when a commit stages an exported function without a requirement link in src/gen/hand.ts, then kibi check --staged treats the file as hand-written, blocks the commit and names the function.

packages/cli/tests/commands/check-staged-generated.test.ts exercises it.