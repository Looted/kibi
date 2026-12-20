---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"kibi-antigravity": minor
"kibi-claude": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"@getkibi/opencode": minor
"kibi-vibe": minor
"kibi-zcode": minor
---

<!-- release: behaviour, highlight -->

**A change of the Kibi level or a lowered evidence floor now waits for your answer at the end of the session, and `kibi check --staged` blocks the commit until it is recorded.** Before, Claude Code and Antigravity put these two changes to you in a permission prompt, OpenCode stopped the call once, and Codex, Cursor, ZCode and Vibe told the agent to ask first, so a session nobody was watching stopped or stalled. Now the hook of every host only warns the agent (the change is your decision, the commit is blocked until you approve it at signoff) and asks nobody. <!-- test: test/host-matrix/host-matrix.test.ts::warns the agent and asks nobody on every host the matrix drives --> `kibi signoff` lists each such change under "Decisions only you make" as approved (by whom, in your words) or waiting. `kibi check --staged` reports `decision_unapproved` and blocks the commit for each moved level or lowered `required_evidence` that has no approval, so an agent still cannot lower a floor on its own to clear a finding.

Record your answer with `kibi signoff --approve <path|->`: the agent pipes `{"approvals":[{"kind":"evidence","requirementId":"REQ-...","from":"tested","to":"asserted","approvedBy":"...","ref":"your words, quoted"}]}` (a level change is `{"kind":"level","from":"test","to":"remember",...}`), and each approval is written as a tracked file under `.kb/decision-approvals/` that you stage with the change. An approval without a name or your words is refused. <!-- test: packages/cli/tests/consumer/decision-approval-gate.test.ts::an approval without a name or the person's words is refused and writes nothing --> An approval matches the kind, the requirement and both ends of the move, so it answers only that change. The blocking finding prints the input with the decision filled in.

Technical summary: `guardedChangeConfirmation`, `guardedChangeContext` and `guardedChangeAfterNotice` are removed from `@getkibi/agent-core` in favour of one `guardedChangeNotice`. The OpenCode `guardedChangeStop` is now `guardedChangeWarning` and the notice rides the call's output instead of stopping it. `collectDecisions` in the CLI computes the decisions for the signoff view and the commit gate from the same `signoffLevel` and `loweredFloorDecision`. Requirements REQ-agent-hosts-guarded-change-prompt, REQ-agent-hosts-guarded-change-notice and REQ-vibe-guarded-change-after-notice are superseded.
