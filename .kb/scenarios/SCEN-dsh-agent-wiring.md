---
title: A dsh agent in a Kibi repository gets the brief, MCP server and skills
status: active
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:38:31.821Z'
id: SCEN-dsh-agent-wiring
type: scenario
expects: success
---
Given a repository with a Kibi knowledge base and a project-local @getkibi/mcp, when dsh creates an agent there, then the plugin adds the session brief to its system prompt and mounts the skills and the kibi MCP server in the agent's scope. Given a folder without a knowledge base, nothing is mounted and nothing is said.
