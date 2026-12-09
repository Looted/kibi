---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-vibe": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**`rests_on` can be cleared.** Send `rests_on: []` when the person says none of a requirement's assumptions holds any more.

A write can now send `rests_on: []` (`restsOn: []` in `kb_record`) when the person says none of a requirement's assumptions holds any more. The empty list counts as setting `rests_on`, so a superseding requirement no longer carries the old assumptions over, the warning still names each one it leaves out, and on an update the stored list is removed from the requirement's file instead of being merged. A blank entry is still refused.
