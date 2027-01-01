---
title: Kibi host hooks record opt-in agent activity around Kibi calls
status: open
required_evidence: tested
priority: should
tags:
  - claude
  - telemetry
  - hooks
  - diagnostics
  - agent-core
semantic_text: kibi-claude hooks must append hook usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) only when KIBI_DIAGNOSTIC_MODE is enabled. Every hook usage record must set its interface to hook. Every hook usage record must preserve the host session identifier. Every hook usage record must name the host agent that wrote it. Every edited hook usage record must list the requirements that the edited file's symbols implement. Every hook usage record for a read, edit, search, or Kibi call must record whether the session had used Kibi before that call. Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed. The Cursor, Codex, ZCode, and OpenCode plugins must write the same kb_usage and edited hook usage records through the shared @getkibi/agent-core writer. Telemetry acceptance must keep hook usage records out of its Kibi operation events and read them only for the lookup_before_first_edit metric. A failure to write a hook usage record must not change hook output.
semantic_clauses:
  - kibi-claude hooks must append hook usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) only when KIBI_DIAGNOSTIC_MODE is enabled.
  - Every hook usage record must set its interface to hook.
  - Every hook usage record must preserve the host session identifier.
  - Every hook usage record must name the host agent that wrote it.
  - Every edited hook usage record must list the requirements that the edited file's symbols implement.
  - Every hook usage record for a read, edit, search, or Kibi call must record whether the session had used Kibi before that call.
  - Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed.
  - The Cursor, Codex, ZCode, and OpenCode plugins must write the same kb_usage and edited hook usage records through the shared @getkibi/agent-core writer.
  - Telemetry acceptance must keep hook usage records out of its Kibi operation events and read them only for the lookup_before_first_edit metric.
  - A failure to write a hook usage record must not change hook output.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7890252c0ba698dbdc7d4aaab6f564681f7ebc756173bd99f4a13a6d9ec6a953
semantic_inventory:
  - claim_key: CLAIM-86D106B769E4B16A
    claim_text: kibi-claude hooks must append hook usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) only when KIBI_DIAGNOSTIC_MODE is enabled
    role: normative
    status: modeled
    span:
      start: 0
      end: 179
  - claim_key: CLAIM-0B05A3DF0916DA59
    claim_text: Every hook usage record must set its interface to hook
    role: normative
    status: modeled
    span:
      start: 181
      end: 235
  - claim_key: CLAIM-22225CDB19BB5ABC
    claim_text: Every hook usage record must preserve the host session identifier
    role: normative
    status: modeled
    span:
      start: 237
      end: 302
  - claim_key: CLAIM-54E7F86597592FB8
    claim_text: Every hook usage record must name the host agent that wrote it
    role: normative
    status: modeled
    span:
      start: 304
      end: 366
  - claim_key: CLAIM-EE6C75617395047E
    claim_text: Every edited hook usage record must list the requirements that the edited file's symbols implement
    role: normative
    status: modeled
    span:
      start: 368
      end: 466
  - claim_key: CLAIM-80E1ED04FE7E1D64
    claim_text: Every hook usage record for a read, edit, search, or Kibi call must record whether the session had used Kibi before that call
    role: normative
    status: modeled
    span:
      start: 468
      end: 593
  - claim_key: CLAIM-59981DB2FF690608
    claim_text: Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed
    role: normative
    status: modeled
    span:
      start: 595
      end: 699
  - claim_key: CLAIM-2CC4DF34528AA450
    claim_text: The Cursor, Codex, ZCode, and OpenCode plugins must write the same kb_usage and edited hook usage records through the shared @getkibi/agent-core writer
    role: normative
    status: modeled
    span:
      start: 701
      end: 852
  - claim_key: CLAIM-EEDE76A4E1CA9FBD
    claim_text: Telemetry acceptance must keep hook usage records out of its Kibi operation events and read them only for the lookup_before_first_edit metric
    role: normative
    status: modeled
    span:
      start: 854
      end: 995
  - claim_key: CLAIM-C533C51637295AA8
    claim_text: A failure to write a hook usage record must not change hook output
    role: normative
    status: modeled
    span:
      start: 997
      end: 1063
logic_claims:
  - CLAIM-86D106B769E4B16A
  - CLAIM-0B05A3DF0916DA59
  - CLAIM-22225CDB19BB5ABC
  - CLAIM-54E7F86597592FB8
  - CLAIM-EE6C75617395047E
  - CLAIM-80E1ED04FE7E1D64
  - CLAIM-59981DB2FF690608
  - CLAIM-2CC4DF34528AA450
  - CLAIM-EEDE76A4E1CA9FBD
  - CLAIM-C533C51637295AA8
origin:
  ref: 'Maintainer decision, 2026-11-10, approving the supersession reasons recovered from history in the KB gold-standard review (reasons batch 1): "Ok"'
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-10-04T02:13:09.581Z'
id: REQ-claude-hook-usage-telemetry-v2
type: req
---
kibi-claude hooks must append hook usage records to the diagnostic usage log (.kb/usage.log, or the run's file under KIBI_DIAGNOSTIC_DIR) only when KIBI_DIAGNOSTIC_MODE is enabled. Every hook usage record must set its interface to hook. Every hook usage record must preserve the host session identifier. Every hook usage record must name the host agent that wrote it. Every edited hook usage record must list the requirements that the edited file's symbols implement. Every hook usage record for a read, edit, search, or Kibi call must record whether the session had used Kibi before that call. Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed. The Cursor, Codex, ZCode, and OpenCode plugins must write the same kb_usage and edited hook usage records through the shared @getkibi/agent-core writer. Telemetry acceptance must keep hook usage records out of its Kibi operation events and read them only for the lookup_before_first_edit metric. A failure to write a hook usage record must not change hook output.

## Rationale

MCP and CLI usage rows show which Kibi operations ran, but not what the agent was doing around them. Hook rows fill that gap: joined on the host session id they show whether agents look requirements up before they change requirement-linked code, which the telemetry acceptance report turns into the `lookup_before_first_edit` metric (changeset `lookup-before-first-edit`). The superseded requirement said acceptance excludes hook rows entirely, which stopped being true when that metric started reading them. Rows are written only when the operator opts in with `KIBI_DIAGNOSTIC_MODE`, and every host plugin now writes them through the shared `kibi-agent-core` hook usage log.

## Why this changed
The requirement text had drifted from the code. Hook records now also name the host agent that wrote them. Source: commit "align Kibi's own knowledge base", Oct 4, which superseded requirements whose text drifted from the code.
