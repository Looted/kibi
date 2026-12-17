---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**kibi check --staged and kibi check --changed no longer start five Git processes per changed file.** Judging a change of 1,600 new files took 51 s and now takes 4.5 s on Linux (400 files: 13.2 s before, 2.5 s after), with the same findings. The time grew with the number of changed files and with how slowly the platform starts a process, so a large working tree on Windows could keep the check busy for many minutes.

The staged snapshot read each changed file's tree entry on both sides, its blob on both sides and its diff with a process of its own. It now reads the tree entries and the diffs for groups of paths (up to 12,000 characters of paths per call, under the Windows command-line limit) and the blobs in a few `cat-file --batch` calls sized from `cat-file --batch-check`, so no call returns more than 16 MiB. A file's diff is the section Git writes under its own header; a name Git quotes is diffed on its own. The per-file diffs use fixed `a/` and `b/` prefixes, so a user's `diff.noprefix` setting no longer changes the headers. The diff of a copied file now holds only its own section instead of also holding its source's edit, so its hunk ranges are the copy's own. A path that was a file and is now a directory is read as the deleted file alone: before, the first file under the new directory was read in its place, so the staged result described the deleted path as an unsupported file.
