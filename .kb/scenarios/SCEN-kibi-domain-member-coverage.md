---
title: A requirement that covers every member of its domain is accepted and a new member is reported
status: active
expects: success
priority: should
tags:
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-18T14:51:54.894Z'
id: SCEN-kibi-domain-member-coverage
type: scenario
---
Given a set fact that names the members of a code-read domain and tests that witness each, when the code gains a member, then kibi check and kibi check --staged report the requirement until the fact names it and a passing test witnesses it. packages/cli/tests/consumer/domain-coverage.test.ts exercises it through the CLI.
