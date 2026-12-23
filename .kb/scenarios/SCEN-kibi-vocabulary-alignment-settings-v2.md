---
title: External vocabulary alignment runs only on kb_model_requirement and offline kb_plan_bootstrap
status: active
expects: success
tags:
  - proof
  - vocabulary-convergence
  - bootstrap
origin:
  kind: agent
  recorded_at: '2026-12-22T11:00:18.878Z'
id: SCEN-kibi-vocabulary-alignment-settings-v2
type: scenario
---
Verifies that external vocabulary-alignment providers are permitted on kb_model_requirement and offline kb_plan_bootstrap, following the maintainer decision to supersede REQ-kibi-vocabulary-alignment-settings so kb_plan_bootstrap remains deterministic and read-only while leveraging local alignment.