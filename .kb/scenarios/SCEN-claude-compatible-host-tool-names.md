---
title: A Droid edit of firm code is warned about
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:41:47.865Z'
id: SCEN-claude-compatible-host-tool-names
type: scenario
expects: success
---
Given a Kibi workspace with a firm requirement, when a host sends an Edit with old_str and new_str, an Execute command or an ApplyPatch envelope that changes the code, then the hooks treat it as the Claude Code tool and name the requirement.