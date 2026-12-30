---
title: A non-canonical symbols manifest that is committed or written back fails the contract
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-29T14:03:27.672Z'
id: SCEN-NEG-kibi-staged-manifest-layout
type: scenario
---
Given a canonical symbols manifest, a kibi check --staged that accepts a staged non-canonical rewrite of it, or a kibi upsert or kibi merge-driver run that writes it back non-canonical, fails the test's assertions.