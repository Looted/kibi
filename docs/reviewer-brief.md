# Reviewer brief

Every pull request that boards the merge train carries one review from a reviewer with fresh context: someone (a person or an agent) who did not write the change and has not seen its author's reasoning. This is the method for that review. It is meant to find what the author's tests and the automated gates cannot: wrong results, missing guards, claims the code does not back.

## Before you start

- Read the pull request description and every changeset it adds. Treat each sentence as a claim you will try to break.
- Build the branch, and install or keep the last published release next to it. You compare the two.
- Ask Kibi what governs the files the change touches (`kibi search "<question>"`, `kibi query` with a source file) and read the firm requirements in full. A change that conflicts with one is a finding, whatever the tests say.

## What to do

1. **Reproduce, do not read.** Run the changed behaviour through the route a user takes (the CLI, the MCP server, the hook, the packed package), not through the function the author tested. Compare the output with the last release on inputs you did not write.
2. **Try the inputs the fixtures avoid.** Quoted and non-ASCII paths, CRLF, renames, empty and very large inputs, a file replaced by a directory, a second host or harness, a clean clone with no build output, a branch that is behind its base.
3. **Check each claim.** For every sentence in the changeset and the description, find the test that fails without it. A test of an inner function does not cover a claim about a route.
4. **Look for the sibling rules.** When the change adds a path, list the other requirements that constrain the same subject and check that each still holds on the new path.
5. **Check the records.** New decision-making code has an owning requirement; edits to firm requirements were reviewed by a person; the changeset category is honest (anything that can refuse something that used to pass is `behaviour`).

Stay within the change. Report real defects a user would hit, with the commands and output that show them. Do not report style, and do not report a missing test unless a claim has none.

## Recording the review

Post one comment on the pull request whose first line is exactly one of:

```
Kibi review: pass <head commit sha>
Kibi review: changes <head commit sha>
```

Use the pull request's current head commit (the full 40-digit sha, or at least its first 12 digits). The comment must come from a repository owner, member or collaborator. Put the findings, with reproduction commands, below the first line. Write `pass` when you found nothing that should stop the change; write `changes` when you found something that should.

The merge train boards a pull request only when the newest review of its head is `pass`. A review of an earlier head still counts when every commit after it is either a merge of the base branch or a commit that changes only test receipts (`.kb/tests/*.md`); any other later commit needs a new review. A pull request that is not boarded gets a comment saying why.
