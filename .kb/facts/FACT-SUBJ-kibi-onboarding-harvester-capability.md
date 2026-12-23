---
title: 'Subject: kibi.plugin.onboarding_harvester'
status: active
fact_kind: subject
subject_key: kibi.plugin.onboarding_harvester
origin:
  kind: agent
  recorded_at: '2026-12-22T11:00:34.105Z'
id: FACT-SUBJ-kibi-onboarding-harvester-capability
type: fact
---
kibi.plugin.onboarding_harvester is the additive kibi.onboarding-harvester.v1 capability contract, its closed-set input and output validators in @getkibi/plugin-sdk, its deterministic offline baseline in @getkibi/plugin-builtin, and its replace/augment/shadow CLI host composition. It governs read-only doc-span classification, symbol-role classification, and cross-modal symbol/test-to-requirement ranking during kb_plan_bootstrap; it differs from kibi.plugin.onboarding (the optional neural @getkibi/plugin-onboarding package) and from kibi.plugin.property_alignment (modeling-time property convergence).