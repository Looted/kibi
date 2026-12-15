---
title: A hook shows a firm requirement with no reason and does not ask for one
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:25:49.048Z'
id: SCEN-NEG-hook-asks-missing-firm-reason
type: scenario
---
Given a firm requirement with no recorded reason, when a hook shows it without the line that asks for the person's reason, then Kibi refuses that outcome; a default requirement, one with a recorded reason, or one whose reason cannot be read shows no such line.
