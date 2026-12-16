---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**`kb_check` and `kibi check --staged` warn about a firm requirement that records no reason.** When the code a check covers implements a current firm requirement whose document records no reason, the check now adds a warning that names it and asks for the person's reason in their words, or a note that they gave none, with the `kb_upsert` that records it (`why`, and the person's words as `approval_ref`). The warning asks the person first; `why: "Reason not stated"` with their words as `approval_ref` is the note that they gave none, and it ends the warning. On a stored firm requirement, a `why: "Reason not stated"` that cites no words of theirs (no `approval_ref`, no new `origin.ref`) is refused, so an agent cannot silence the warning without asking. The "Reason not stated" placeholder that an import writes counts only once the person's words are cited as `approval_ref`; until then the requirement still warns. The warning never blocks the commit or changes the exit code. At most five requirements are listed, then one warning counts the rest. A `kb_check` with `changed: true` also lists each ready `kb_upsert` in `nextActions`, not required.

Technical summary: `createFirmEditGateDiagnostics` emits `firm_reason_missing` (severity warning, not blocking) in both the staged gate and the impact analyzer; `requirementReasonState` (agent-core) reads whether a requirement document records a reason, a "Reason not stated" note or nothing, and `why` summaries carry `gaveNone` for the note. An `origin.kind: import` requirement whose only reason is the placeholder and that has no `approval_ref` reads as no recorded reason.
