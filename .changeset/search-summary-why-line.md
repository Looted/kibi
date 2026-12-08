---
"@getkibi/cli": patch
"@getkibi/mcp": patch
---

`kb_search` summary answers keep one line of guidance in `answer.note`: answer a why question from the recorded why, say when no reason is recorded instead of supplying one, and treat links as discovery, not proof. Hosts that use Kibi through the CLI never see the tool description, so this line is the only reminder they get with each result. The rest of the static note stays out of summary answers; `fields: "full"` still returns all of it.
