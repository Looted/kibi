---
title: Telemetry events carry the packed build commit or null
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T00:39:04.254Z'
id: TEST-kibi-telemetry-build-commit
type: test
---
Reads the build commit from a stamped package manifest, asserts null for an unstamped or foreign manifest, and asserts that packing stamps the commit into every packed manifest only for Kibi's own checkout.