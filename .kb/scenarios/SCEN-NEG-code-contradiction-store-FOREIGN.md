---
title: Files that are not a contradiction of their own requirement are not read as one
status: active
expects: rejection
tags:
  - negative-path
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-02T20:49:39.999Z'
id: SCEN-NEG-code-contradiction-store-FOREIGN
type: scenario
---
Given files under .kb/code-contradictions/ that are not valid records of the directory's requirement (another requirement's record, another version, malformed JSON, a non-JSON file or an unreadable entry), when Kibi reads the contradictions of that requirement from the working tree or a Git tree, then none of them is returned and nothing about the requirement is in doubt. packages/agent-core/tests/code-contradiction.test.ts and packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts exercise it.