---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**`kb_review_firm_edit` asks first for the reason a firm requirement lacks.** When a review covers a firm requirement that records no reason, the result now opens with a line naming it and asking the agent to record the reason the person gave as `why`, in their words, or to say they gave none. The same ask is the first of `nextActions`: one ready `kb_upsert` per such requirement, with placeholders for the reason and for the person's words that `approval_ref` cites. Requirements that record a reason add nothing.

Technical summary: `missingReasonSteps` (cli) reads each reviewed requirement's recorded reason and builds the text and steps; `recordReasonStep` and two placeholders are new in `reason-text.ts` (agent-core).
