---
title: A plain sync follows the files again after a written approval, symbol or relationship is reverted in them
status: active
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:07:08.424Z'
id: SCEN-kibi-sync-after-reverted-write
type: scenario
---
Given a synced workspace, when an approval, a new symbol or a relationship is written and the authored files are then reverted, a plain kibi sync leaves the compiled store as the files say.

Recorded with the fix for a plain sync that kept a written approval after its file was reverted. Reason: the compiled store must follow the authored files. Source: packages/cli/tests/consumer/store-freshness.test.ts.