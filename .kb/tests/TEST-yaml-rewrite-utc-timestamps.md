---
title: A coordinate refresh writes YAML timestamps back in UTC with a Z
status: passing
verification_scope: integration
text_ref: packages/cli/tests/consumer/yaml-rewrite.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-22T21:09:52.544Z'
id: TEST-yaml-rewrite-utc-timestamps
type: test
---
Runs kibi sync --refresh-symbol-coordinates on a manifest with unquoted UTC and offset timestamps and reads the rewritten file.
