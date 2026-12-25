---
title: A write or staged change that holds a credential value is refused by field name
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T00:50:47.687Z'
id: SCEN-knowledge-write-credential-value-refused
type: scenario
---
Given a knowledge write or a staged file under .kb/ whose title, statement, body or cited excerpt holds an issued key, a URL password, a private key block, a strong value assigned to a secret's name or a long random token, when it is sent through kibi upsert, record or apply-plan, or checked with kibi check --staged, then it is refused with CREDENTIAL_VALUE_IN_KNOWLEDGE, the answer names the entity and the field, no part of the value appears in the output, and nothing is written.