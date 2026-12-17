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

**`rests_on` can be cleared on an update.** Send `rests_on: []` when the person says none of a requirement's assumptions holds any more.

A write can now send `rests_on: []` (`restsOn: []` in `kb_record`) when the person says none of a requirement's assumptions holds any more. On an update the empty list counts as setting `rests_on`: the stored list is removed from the requirement's file instead of being merged. A requirement that supersedes others still gets back each assumption of theirs that its `rests_on` leaves out, an empty list included, unless `origin.ref` quotes the person saying it no longer holds (see the replacing-requirement entry). A blank entry is still refused.
