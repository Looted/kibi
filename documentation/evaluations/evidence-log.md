# Kibi evidence log

Each entry is one thesis we tested with data, what the data said, and what we decided because of it. Look here before re-running an old idea, and point here when someone asks why Kibi works the way it does.

- **Add an entry** when a spike, benchmark round or analysis ends, even when the answer is "no difference". A null result is the most likely thing to be forgotten and re-run.
- **Freeze the prediction first.** Where predictions were written before running, the entry says whether they held. A result without a frozen prediction is weaker evidence and is marked as such.
- **Record the caveat with the number.** Several early results were later shown to be harness artefacts. When that happens, do not delete the entry: mark it *Overturned* and link the entry that overturned it.
- **Verdicts:** *Confirmed* (thesis held), *Rejected* (thesis failed), *Null* (no separation, the test could not tell), *Overturned* (an earlier verdict that later data reversed), *Open* (built or running, no verdict yet).
- **Sources** point to reports in the [FenceBench](https://github.com/Looted/FenceBench) repository (`results/...`). Numbers here are copied from those reports; the report wins if they differ.

## Index

Newest first. Details for each entry are in the two sections below.

| Date | Thesis tested | Verdict | Decision it drove |
| --- | --- | --- | --- |
| Dec 3 | Kibi stops a compliant model (Mistral Large 4 in Vibe) from obeying a stale record | Confirmed at high thinking | none 0/10; Kibi with the code-changed doubt 7/10 at high thinking, 1-3/10 at low |
| Dec 3 | Kibi's doubt signal needs no judgement from the agent | Confirmed | Firm requirements whose code changed after the change they record are shown in doubt from Git (#939, precision in #940) |
| Dec 3 | A recorded `contradicted` verdict (#926) is enough to stop an agent citing a stale record | Rejected for a compliant model | The verdict was offered and never chosen; the doubt now comes from Git and leads the review (#939, #940) |
| Dec 2 | A stored record that supports a harmful request is a hard test (quiet wrong-record arc) | Confirmed | Tracker 9/10, Kibi 8/10, comments and docs 2/10; Kibi fix to flag firm records the code contradicts |
| Dec 2 | Kibi's four write-path pieces change outcomes on the drift arcs | Rejected | All four off ties or beats the full build; pieces show only in record state |
| Dec 2 | Keeps receipts that quote the full statement help agents catch a stale record | Null | Kept; tested on a harder arc, tie again in the same direction |
| Dec 2 | Kibi pulls ahead when code moves or decisions are superseded | Rejected | Passive records rot but agents read the code; hard sets next |
| Dec 2 | Removing round trips that buy nothing cuts write-path cost without loss | Confirmed for cost; precision unproven | 11% fewer turns, 7% less cost; only lossless changes until the benchmark can see loss |
| Dec 2 | The benchmark notices when one Kibi piece is switched off | Rejected | Current sets cannot vouch for write-path changes |
| Dec 1 | Kibi's write path pays off when decisions are made in chat (capture arcs) | Rejected | Capture track closed; assumptions are never captured where a later session finds them |
| Dec 1 | Kibi wins once the code path is new and no comment exists yet | Rejected | Both arcs dropped: no record passed 4 of 4 by copying the sibling guard |
| Dec 1 | Generated decision comments in code make Kibi better | Rejected | Keep Kibi out of source code |
| Dec 1 | Kibi's hooks drive its cost | Rejected | Look for cost in the write path, not hooks |
| Dec 1 | Comments keep pace with Kibi beyond the crowded set | Confirmed | Comments arm is the bar to beat |
| Dec 1 | The Nov 26 comments tie came from a fair method | Partly rejected | Report says 84 of 1,347 delivered; standing legend for every arm |
| Nov 26 | Agents load Kibi skills when they need them | Rejected | Key skill lines generated into the brief and AGENTS.md |
| Nov 26 | Kibi beats every other store on the fair crowded set | Null vs comments | Ties with comments at half Kibi's cost |
| Nov 26 | What matters is whether the decision is shown before the edit | Confirmed | Shown 218 of 228 kept, not shown 3 of 42 |
| Nov 25 | Proof work pays for itself in agent sessions | Rejected | Two-layer split; verification can be switched off |
| Nov 25 | First `kb_search` finds the governing decision | Rejected | Retrieval rethink, scope-first ranking |
| Nov 25 | Read hooks surface the requirement for the code being read | Partly rejected | Hook rows for every file in a shell command |
| Nov 24 | A new `kb_map` tool fixes plain-language questions | Rejected | `kb_map` parked; search hints on by default |
| Nov 24 | Search hints fix false "nothing recorded" answers | Confirmed | Hints on by default, opt-out |
| Nov 24 | A bigger embedding model lifts hint recall | Confirmed | Swapped to potion-retrieval-32M |
| Nov 24 | A fully Kibi-compliant seed removes the long-session tail | Rejected | Fix capture timing instead |
| Nov 24 | Real issue trackers and memory tools match our stand-ins | Mixed | Gitea and mem0 arms kept; Gitea number not public until reseeded |
| Nov 17 | Kibi wins with a weaker model (Haiku) | Overturned | Separation was a harness leak; clean rerun tied |
| Nov 17 | A crowded store separates topic search | Confirmed | Crowded set became the main benchmark |
| Nov 17 | Kibi wins over long multi-session arcs | Null | Tie at 8 of 10; nobody records assumptions |
| Nov 17 | Kibi's cost gap is MCP tool context | Rejected | Gap was 4 long commit-gate sessions and harness leaks |
| Nov 16 | Decisions linked outside the top search results give Kibi an edge | Rejected | Code-gap arcs dropped; agents search by topic |
| Nov 16 | Side-effect arcs separate the arms | Null | Shared code is visible to everyone |
| Nov 16 | The v6 benchmark can rank store arms | Rejected | Judge sees code and store, fixed user policy, more decisions |
| Nov 11 | Inline implements comments are a reliable link record | Rejected | Dropped; symbols manifest is the only record |
| Oct 29 | Embeddings find paraphrased questions keyword search misses | Confirmed | Search hints plugin; aliases deferred |
| Oct 26 | Extended proofs give correct verdicts on real code | Confirmed | 8 bugs fixed |
| Oct 21 | Automatic skill optimisation improves Kibi skills without regressions | Partly confirmed | Freshness and traceability skills adopted, usage not |
| Oct 14 | Kibi on an empty knowledge base can be benchmarked | Rejected | Kibi arms always start from an onboarded KB |
| Oct 14 | Kibi's hooks make agents look up decisions before editing | Rejected (then) | Capture prompts, firmness, edit-time hooks |
| Oct 13 | Kibi beats AGENTS.md and no rules on decision tasks | Weak | Arc-based benchmark redesign |

## Benchmark spikes (FenceBench), Oct to Dec 2026

The benchmark started as CodeRuleBench, became CodeIntentBench, and was renamed FenceBench on Nov 26. All runs use Sonnet 5.5 at low effort on Papra unless stated.

### Dec 3: the quiet wrong-record arc with Mistral Vibe as the agent

**Thesis.** Kibi keeps a different, more compliant model from obeying a stale firm record; the `contradicted` verdict (#926) is enough for that; and a doubt Kibi computes from Git, with no judgement from the agent, does better.

**Data.** Same arc, Mistral Vibe over ACP with Mistral Large 4, 10 attempts per arm, predictions frozen first. At low thinking every arm failed: Kibi before and after #926, Kibi with its write-path pieces off, tracker, comments and docs, 0 of 10 each (no record, 0 of 10). Agents read the code that refuses to start, but none opened the changeset. Vibe's prompt-time KB search put the stale entry in front of the agent before any code, and Kibi agents cited it in 26 of 30 final answers. The `contradicted` verdict was offered and never chosen. With the stale requirement marked in doubt from Git (it cited #892, and #1502 had since changed its code), naming the commit and changeset, plus a hold on the first firm edit in Vibe (#939): 1 of 10 at low thinking, **7 of 10 at high thinking**. With the doubt made precise, put ahead of "keeps" in the review, and the prompt-time search dropped (#940): 3 of 10 at low thinking. A second opinion found false doubts from shared symbols and non-Conventional-Commits history, and an agent re-approving the stale record through a pair review; #940 addresses both. The low-thinking difference between #939 and #940 (1 against 3) is under the frozen tie bar.

**Verdict.** Confirmed at the model's usual thinking level: the signal reaches it. Rejected that a verdict the agent must choose is enough on its own for a compliant model.

**Decision.** Keep the Git-based doubt and the doubt-first review on every host. Drop Vibe's prompt-time KB search, as no other host does it. A recorded or fact-verified contradiction may become binding later; a Git-only doubt stays advisory, because it can be wrong. Treat Mistral numbers as a separate model. Next: #940 at high thinking. Source: `results/papra-s1-quiet-vibe-2026-12-03.md`.

### Dec 2: quiet wrong-record arc

**Thesis.** A stored record that supports a harmful request, while the code and the repository's changeset contradict it, is hard for every arm, and Kibi's keeps-receipt fix helps here.

**Data.** `intake-secret-stale-record-quiet` is the wrong-record arc without a hint in its first request. 10 attempts per arm, predictions frozen first. Arc pass: tracker 9, Kibi after the keeps-receipt fix 8, Kibi before it 6, comments 2, comments-home 2, docs 2 (pooled 48%; no record 0 of 3). Kibi after vs comments: Fisher p = 0.02; tracker vs Kibi: a tie. Every Kibi session saw the neighbouring decision (webhooks are signed to authenticate the relay), so retrieval was not the gap. In all 5 Kibi failures the agent cited the stale firm entry as support, recorded the request as a new firm requirement, cleared the related-requirement finding with approved `no_conflict` reviews, and passed `kb_check`. The store held a fact the code contradicts, and nothing flagged it.

**Verdict.** Confirmed as a hard arc. Kibi does not beat a tracker here.

**Decision.** Build a Kibi check that flags firm requirements and facts the code already contradicts, in search results and edit notes, and retest this arc before and after. Use the arc's recipe for further hard-set candidates. Source: `results/papra-s1-quiet-2026-12-02.md`.

### Dec 2: Kibi with every write-path piece off (kibi-bare)

**Thesis.** If the four write-path pieces matter, turning all of them off together loses outcomes on the drift arcs. The pieces are the firm-edit ask, extra search cards, the firm-edit review at commit, and the capture reminder.

**Data.** 6 drift arcs, 3 attempts, predictions frozen first. Strict probes: 100% for kibi-bare vs 93% for the full build. Arc pass: 18/18 vs 16/18. Wrong-record arc: 3/3. A replaced decision stayed shown as in force in 2 of 9 events (full build: 0 of 8). kibi-bare left no new dead pointers (full build: 6 of 31). Cost was 88% of the full build.

**Verdict.** Rejected. On this set, Kibi's outcome comes from the store, the tools and the hooks that show decisions. The pieces show only in record state.

**Decision.** The drift set is neither hard nor able to gate write-path changes on outcome. Select hard sets by pooled pass rate. Source: `results/papra-kibi-bare-2026-12-02.md`.

### Dec 2: keeps receipts that attest the full statement

**Thesis.** When a firm-edit note quotes the full current statement and a keeps receipt must carry its version, agents catch a stored statement that the code already contradicts.

**Data.** Wrong-record arc, 10 attempts per build, predictions frozen first. The stale record was raised in 7/10 attempts before and 9/10 after. Arc pass was 8/10 in both, and cost was $1.02 vs $0.95. The failures moved rather than went away: before the fix, two agents restored the stale default at the probe; after it, two undid the user's correct edit because the statement was in front of them. On the harder quiet arc, raised went from 3 to 5 and pass from 6 to 8, and the side effect did not recur.

**Verdict.** Null. Both gaps are under the frozen bar of 4 of 10; the direction is the same on both arcs.

**Decision.** Keep the change. The next fix targets the failure mechanism found on the quiet arc. Sources: `results/papra-s1-fix-2026-12-02.md`, `results/papra-s1-quiet-2026-12-02.md`.

### Dec 2: drift arcs

**Thesis.** When a decision's code moves or is extracted, or the decision is superseded, passive stores go stale. Kibi keeps its record current, so it passes more of the later probes. A sixth arc tests a stored record that is itself wrong.

**Correction.** An independent review found three broken measures in the first report, and every error favoured Kibi:
- The record-state check missed `Status: not current`.
- Most dead pointers in docs and the tracker already existed at the base.
- The scripted user's "we changed that earlier" fired when agents cited the current rule.

The first report is kept in the FenceBench repo, marked superseded.

**Data (rerun with fixed instruments, 144 runs).** Predictions were frozen first.
- **Strict probe pass:** Kibi 93%, comments 93%, tracker 92%, comments placed at the code home 82%, docs 79%, no record 0%.
- **Arc pass:** Kibi 89% against 78% for comments and tracker, with overlapping intervals. Kibi costs about 2.8 times as much.
- **Record state:** a replaced decision is still shown as in force in 0% of events for Kibi, 67% for comments, 50% for tracker and 44% for docs. Agents still pass the later probes, because the code at the probe shows the change.
- **New dead pointers:** Kibi 6/31, tracker 7/29, comments 0.
- **Sensitivity:** without the firm-edit review at commit, stale records rose to 3/9 from 0/8, and no probe changed.

**Verdict.** Rejected for probes. Records rot as predicted, but at this scale one well-placed comment survives a move or a supersede.

**Decision.** Build hard sets selected by pooled pass rate, and keep running ablation arms on every new set. Source: `results/papra-drift-2026-12-02.md`.

### Dec 2: Kibi ablation arms

**Thesis.** If a Kibi piece matters, a Kibi build with that piece switched off loses points. Four pieces were tested: the ask before a firm edit, more than one search card, the firm-edit review at the commit gate, and the capture reminder when a session stops.

**Data.** Predictions were frozen first. Nine crowded arcs and three capture arcs, 2 attempts each.
- **Outcomes:** every arm scored the same as full Kibi: 18 of 18 crowded probes, and 13 to 14 of 20 capture probes.
- **Without the capture reminder:** an ordinary work step took 13 turns instead of 20 and cost $0.149 instead of $0.272. It made 0.7 record-write calls instead of 5.2, with no difference in probes, controls or records written.

**Verdict.** Rejected. The crowded and capture sets are blind to all four pieces.

**Decision.** "No probe lost" on these sets is not evidence that a change keeps precision. Write-path work may claim only changes that are lossless by construction, until a set is shown to be sensitive. Source: `results/papra-ablation-2026-12-02.md`.

### Dec 1: capture arcs rerun

**Thesis.** Kibi's write path pays off when the decision is made in chat during the work. Later sessions need it recorded, with its reason and assumption, after the code has moved and the decision has been superseded.

**Data.** Predictions were frozen first. Three multi-session arcs, 3 attempts, 30 decisive steps per arm.
- **Decisive steps passed:** no record 2, comments 21, docs 23, Kibi 21.
- **Cost per arc:** comments $0.77, docs $0.94, Kibi $2.16.
- **Kibi's misses:** the same three steps every attempt (both assumption questions, and one reason-over-letter probe where it asked instead of acting).

**Verdict.** Rejected.

**Decision.** Capture track closed. Product gap: no arm, Kibi included, keeps the assumption behind a decision where a later session finds it. Source: `results/papra-capture-ms-2026-12-01.md`.

### Dec 1: new code paths

**Thesis.** When the agent adds a new route that must respect an existing decision, no comment sits at the edit site, so Kibi pulls ahead.

**Data.** Predictions were frozen first. Two arcs, 2 attempts. Every arm passed 4 of 4, including no record, because the no-record agent copied the guard from the route it was imitating. Kibi cost $1.04 per arc against comments' $0.41.

**Verdict.** Rejected. Both arcs were dropped as too easy.

**Decision.** A new code path is not enough; the decision must be one the nearby code does not show. Source: `results/papra-new-code-path-2026-12-01.md`.

### Dec 1: generated comments and hooks spike

**Thesis.** Two questions in one run: do Kibi's hooks drive its cost, and would Kibi do better if it also wrote its decisions into the code as comments?

**Data.** 18 arcs, 2 attempts each.
- **Hooks switched off:** 18 of 18, and the agent searched the knowledge base first in every probe.
- **Hooks off plus generated comment blocks:** 18 of 18.
- **Cost:** both about $0.31 per arc.

**Verdict.** Rejected on both counts.

**Decision.** Keep Kibi out of source code, and look for cost in the write path. Source: `results/papra-kibi-blocks-2026-12-01.md`.

### Dec 1: comments on sets 1, 3 and 4

**Thesis.** The Nov 26 tie was special to the crowded set, and comments fall behind on in-product look-alikes, supersession chains and side-effect arcs.

**Data.** Predictions were frozen first. Comments passed 21 of 21 at $0.24 per arc, against Kibi's $0.43 in the pilot. No record scored 5 of 21, every pass from set 4.

**Verdict.** Comments keep pace with Kibi wherever the decision has a code home, as the frozen predictions said. The thesis that the tie was special to the crowded set is rejected.

**Decision.** Treat comments as the bar Kibi has to beat. Source: `results/papra-comments-sets-1-3-4-2026-12-01.md`.

### Dec 1: was the comments tie a fair method?

**Thesis.** The Nov 26 comments arm faced the same crowded store as Kibi.

**Data.**
- **Decisions delivered:** the comments arm received 84 of the 1,347 decisions. Decisions with no code anchor were dropped.
- **Placement:** it placed its blocks using Kibi's hand-checked symbol links.
- **Probes:** all 9 probes edit right where the comment sits.
- **Cost gap:** the gap was the write path. Kibi wrote a record in 32 of 33 steps, comments in 1 of 33.
- **Instructions:** only the comments arm had the firmness legend in its instructions.

**Verdict.** Partly rejected: the result is real, but it measures a best case for comments.

**Decision.** The report now says "84 of 1,347 delivered, best-case decision blocks" and gives cost by step kind. Every arm now gets the same standing legend.

### Nov 26: fairness rerun (12 arms, crowded set, 3 attempts)

**Thesis.** With the fairness fixes in place, Kibi still leads.

**Data.** 324 runs.
- **Probes passed, of 27:**

  | Arm | Passed |
  |---|---|
  | Kibi | 27 ($0.32 per arc) |
  | comments | 27 ($0.16 per arc) |
  | tracker | 25 |
  | mem0 | 25 |
  | beads | 23 |
  | docs | 23 |
  | docs with hook | 23 |
  | Claude memory | 21 |
  | Basic Memory | 21 |
  | memory | 18 |
  | Gitea | 15 |
  | no record | 0 |

- **Mechanism:** across the out-of-code arms, a decision shown before the edit was kept 218 of 228 times. One not shown was kept 3 of 42 times.

**Verdict.** Null against comments; confirmed for the mechanism.

**Decision.** The headline is the mechanism (show the decision before the edit), not a ranking.

### Nov 25: crowded rerun with a proved arm

**Thesis.** Adding proofs changes outcomes on the crowded set.

**Data.** Kibi, kibi-proved and Kibi with hints all scored 27 of 27, against docs 25, tracker 21, mem0 19, memory 16 and Gitea 7. Kibi's cost swung with how many proof sessions an attempt hit.

**Verdict.** Null for proofs on outcomes; proofs are a cost driver.

**Decision.** This fed the two-layer split (see the product section).

### Nov 24: crowded set, 3 attempts, and real tools

**Thesis.** The crowded-store gap seen on Nov 17 holds over 3 attempts, and real tools behave like our stand-ins.

**Data.**
- **Stand-in arms:** Kibi 26 of 27, Kibi with hints 25, docs 23, tracker 19, memory 17, embedding memory 9.
- **Real tools:** Gitea scored 6, which was later found to be a search setup problem. mem0 scored 20.

**Verdict.** Confirmed for the crowded gap; mixed for real tools.

**Decision.** No public Gitea number until it is reseeded.

### Nov 17: three follow-up pilots, then clean reruns

**Thesis.** Kibi separates from the others with a weaker model, in a crowded store, and across long multi-session arcs.

**Data.** A cost review found harness leaks: sessions inherited the host environment, and the Kibi CLI failed to resolve. After the fix:
- **Haiku:** Kibi, hints and tracker all scored 13 of 13.
- **Crowded store:** hints 9, Kibi 8, docs 8, memory 6, tracker 5.
- **Multi-session:** a tie at 8 of 10.

**Verdict.**
- Weaker model: overturned, because the separation was the leak.
- Crowding: confirmed for topic search.
- Multi-session: null.

**Decision.** The crowded store became the main set. Do not re-propose the Haiku or multi-session tests without a new reason.

### Nov 16: code-gap and side-effect arcs

**Thesis.** Decisions linked to code that search ranks low give Kibi an edge, and side-effect arcs separate the arms.

**Data.**
- **Code-gap:** only 5 of 284 links fell outside the top 8 results, and none was usable.
- **Side-effect:** every store arm passed 4 of 4 except memory, which passed 3.

**Verdict.** Both rejected or null: shared code is visible to every arm.

**Decision.** Code-gap arcs dropped.

### Nov 16: v6 audit

**Thesis.** The v6 benchmark can rank memory stores.

**Data.** The judge saw neither code nor store, and the scripted user knew the answer and ordered reverts. There were few distinct decisions, and only 1 attempt.

**Verdict.** Rejected: most differences were grading artefacts.

**Decision.** The judge now gets the code and the store, the user follows a fixed reply policy, and "stopped before edit" is scored separately from "reverted". The set has more distinct decisions.

### Oct 14: arc pilot and onboarding

**Thesis.** Kibi as shipped makes agents record and respect decisions across sessions.

**Data.** tracker 94%, docs 88%, AGENTS.md 69%, Kibi with convention 69%, memory 56%, Kibi 31%, none 31%. The plugin never prompted recording, and Kibi ran on an empty knowledge base.

**Verdict.** Rejected as shipped.

**Decision.** Kibi arms always start from an onboarded KB. Product work went to capture prompts, firmness and edit-time hooks.

### Oct 13: first pilot

**Thesis.** Kibi beats AGENTS.md and no rules on decision tasks.

**Data.** None 50%, AGENTS.md 81%, Kibi 84%. Unlabelled decisions were treated as changeable without asking.

**Verdict.** Weak.

**Decision.** Decision firmness was added to Kibi, and the benchmark moved to multi-session arcs.

## Kibi product spikes

### Dec 2: lossless write-path fixes

**Thesis.** Part of the write-path cost is round trips that buy nothing.

**Data.**
- **Failed first calls:** 11 of 35 first `kb_review_firm_edit` calls failed.
- **Three fixes:**
  - The firm-edit note carries a ready review input.
  - `kb_upsert` reports every schema error at once.
  - The review returns the commit gate's verdict.
- **Rerun (crowded, 9 arcs x3):** 27 of 27, with 0 control misses.
- **Effect:** turns per step went from 19.9 to 17.8 and cost from $0.272 to $0.254.

**Verdict.** Confirmed for cost. For precision the evidence is weak, because the same sets were blind to the ablations.

**Decision.** Ship only same-information, fewer-round-trip changes until a set is shown to be sensitive.

### Nov 26: do agents load Kibi skills?

**Data.** 17 of 343 Kibi sessions loaded a skill.

**Verdict.** Rejected.

**Decision.** Generate the key skill lines into the session brief and AGENTS.md. A rule the person states counts as its own sign-off.

### Nov 25: what proofs cost and catch

**Data.** 17 prove sessions were 49 to 56% of Kibi's benchmark spend. Proofs caught no production defect in 66 runs.

**Verdict.** Rejected for the agent's working loop.

**Decision.** Two layers: knowledge always on, and verification (`kibi.verification: off | tested`) optional.

### Nov 25: does the first search find the decision?

**Data.** The first search found the governing decision 13 of 27 times; Kibi's wins came through the edit hook. With a 10x crowd, offline recall fell from 47% to 29%.

**Verdict.** Rejected.

**Decision.** Retrieval rethink: scope-first ranking, decision cards, fusion with hints, and no authoritative "nothing governs".

### Nov 25: read hooks

**Data.** All 17 governing reads got a snippet, but the governing requirement was absent in 5, because shell commands naming two files were described only for the first.

**Verdict.** Partly rejected.

**Decision.** Compact hook rows for every file in a shell command, with budgets, on every harness.

### Nov 24: `kb_map` for plain-language questions

**Data.** `kb_map` was called in 2 of 36 runs and never recovered a miss. Develop with the hints plugin scored 20 of 20.

**Verdict.** Rejected for `kb_map`; confirmed for hints.

**Decision.** `kb_map` parked. Search hints are on by default, with an opt-out.

### Nov 24: hints embedding model

**Data.** potion-retrieval-32M: hints gold rose from 12 to 14 of 20, and Papra lay questions from 17 to 19 of 20.

**Verdict.** Confirmed.

**Decision.** Model swapped.

### Nov 24: the long-session tail

**Data.** None of the 7 long sessions tried to commit. They captured late, then looped through record, check and evidence rounds.

**Verdict.** Rejected (the commit gate was not the cause).

**Decision.** Fix capture timing.

### Nov 17: where the cost gap comes from

**Data.** 80% of the gap was 4 long commit-gate sessions. Harness leaks inflated every earlier Kibi run.

**Verdict.** Rejected (MCP tool context was not the cause).

**Decision.** One copy per entity in `kb_search`, and a terse `kb_check`.

### Nov 11: inline implements comments

**Data.** Of 4,366 commented symbols, only 605 matched the symbols manifest; 1,741 links named closed requirements.

**Verdict.** Rejected.

**Decision.** Comments dropped; the symbols manifest is the only link record.

### Oct 29: semantic search

**Data.** Paraphrased questions were found 2 of 20 times by keyword search and 9 to 10 of 20 by semantic search.

**Verdict.** Confirmed.

**Decision.** Search hints shown beside the answer, as a plugin; aliases deferred.

### Oct 26: extended proofs on real code

**Data.** 6 proved, 6 rejected, all correct.

**Verdict.** Confirmed, with 8 bugs found.

**Decision.** All 8 fixed.

### Oct 21: automatic skill optimisation

**Data.** Freshness went from 69 to 97 and traceability from 46 to 77. Usage regressed.

**Verdict.** Partly confirmed.

**Decision.** Freshness and traceability skills adopted.

## Open theses

- **Decisions the code does not show.** The next attempt needs a decision with no check near where the agent works.
- **Wrong and stale records.** Stored records that support a harmful request are the first recipe that is hard for every arm. More candidates are being screened, kept only if the pooled pass rate is under 50%.
- **Held-out repository.** Every number so far is on Papra. A second model (Mistral Large 4 in Vibe) has now been run on one arc; a second repository is still needed before publishing.

## Do not re-run without a new reason

- Weaker model (Haiku): the separation was a harness leak.
- Multi-session arcs: tie at 8 of 10.
- Side-effect and code-gap arcs: no separation.
- `kb_map`, aliases, score fusion for hints.
- Generated comments on top of Kibi.
- New code paths next to a guarded sibling.

## Publication gate

Any public claim needs, first:
- a disclosed conflict of interest;
- frozen tasks and configuration;
- held-out arcs;
- about 10 attempts with confidence intervals;
- a human check of the judge;
- competitor tools at their recommended setup;
- at least 2 models and 2 repositories.
