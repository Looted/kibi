---
"@getkibi/cli": patch
---

<!-- release: fix -->

**The staged check judges a merge commit by what the merge changed.** When the merged branch is already on the remote's default branch, a code link it removed is not reported as this merge's own change. <!-- test: packages/cli/tests/traceability/merge-landed-unlink.test.ts::is not judged as the merging branch's own change --> When `HEAD` removed the symbol itself, the warning says to leave the link out instead of restoring it. <!-- test: packages/cli/tests/traceability/merge-landed-unlink.test.ts::is not offered for restoring --> In an octopus merge, one branch's late promotion of a requirement does not excuse a removal while another merged branch still holds the link to that firm requirement. The search for the commit that removed a link reads at most 200 of the merged branch's knowledge-base commits, newest first, and the check warns when it stops there.
