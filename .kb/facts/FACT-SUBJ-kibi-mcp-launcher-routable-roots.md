---
title: 'MCP launcher: which directories start their own kibi-mcp'
status: active
fact_kind: subject
subject_key: kibi.mcp_launcher.routable_roots
origin:
  kind: agent
  recorded_at: '2026-12-17T00:47:08.968Z'
id: FACT-SUBJ-kibi-mcp-launcher-routable-roots
type: fact
---
Which directories a Kibi MCP server started without a workspace starts the project-local kibi-mcp of: only a directory the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold; any other directory is read by the server's own kibi-mcp. It is not whether such a server lists tools or which workspace a call runs in (kibi.mcp_launcher.workspaceless_session).