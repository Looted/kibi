---
title: doctor warns when Codex has not trusted the Kibi plugin's hooks
status: pending
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-17T18:35:19.756Z'
id: TEST-doctor-codex-hook-trust
type: test
---
Reads a Codex config.toml for the enabled kibi-codex plugin and its trusted hook tables, and checks the doctor result for none, partial and full trust.