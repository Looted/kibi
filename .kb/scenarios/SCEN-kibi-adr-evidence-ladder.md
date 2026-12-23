---
title: ADRs earn evidence from receipts and certificates, never from links
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T03:56:50.515Z'
id: SCEN-kibi-adr-evidence-ladder
type: scenario
---
Given ADRs that each state one architecture invariant, authored as Markdown or written with kibi upsert, when kibi sync and kibi prove run, then an ADR whose end-to-end scenario passes and whose claim a certificate binding decides reads proved, one backed only by a sampled property test reads tested, one with links and no receipt reads neither, and a change that breaks the invariant drops it below its proved floor.