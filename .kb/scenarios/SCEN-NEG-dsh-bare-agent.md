---
title: A Kibi agent left without the brief, server or skills
status: active
expects: rejection
tags:
  - dsh
  - negative-path
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:39.557Z'
id: SCEN-NEG-dsh-bare-agent
type: scenario
---
Given a repository with a Kibi knowledge base, when the plugin mounts fewer than the brief, the skills and the MCP server for a new agent, then the plugin test fails.
