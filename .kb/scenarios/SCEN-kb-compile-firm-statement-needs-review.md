---
title: A change to a firm statement needs the person's review
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:26.571Z'
id: SCEN-kb-compile-firm-statement-needs-review
type: scenario
---
Given a current firm requirement and an update whose intent restates it differently, when kb_compile_intent runs, then the plan has status needs_review, names the firm requirement in its diagnostics and contradiction reasons, and kb_apply_plan refuses it until the person agrees and the requirement is superseded.

packages/cli/tests/operations-mutation/planning/compile-intent.test.ts exercises it.