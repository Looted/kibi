/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Kibi merge train: land labelled pull requests in batches, each batch proven
 * once as one pull request.
 *
 * Every run reads the open pull requests into the base branch and takes one
 * step per train (a pull request from a `merge-train/` branch):
 *
 *   - its required checks passed on the exact head it assembled, on the
 *     current base tip: merge it (a merge commit, so the base's tree is the
 *     proven tree);
 *   - they failed: re-run the failed jobs once, then split the train into two
 *     halves that are proven separately; a train of one pull request that
 *     fails twice ejects that pull request, which is the only way a failed
 *     proof removes one;
 *   - the base moved, the train branch moved, or a member left: close it and
 *     assemble the same pull requests again on the new base;
 *   - otherwise wait.
 *
 * With no train open it assembles one from the admitted pull requests: the
 * train label, not a draft, from this repository, and every required check
 * passed on the current head. A train lands only when the required checks and
 * the train checks passed on its head, so a check that is too slow to run on
 * every pull request runs once per train.
 *
 * A lone admitted pull request whose head already contains the base tip needs
 * no train: its required checks ran on exactly the tree a merge commit would
 * hold, so the action merges it into the base directly (the merge API, pinned
 * to the head that passed). A train is still assembled when the pull request
 * is behind the base, when several are admitted, when train checks are
 * configured (they never ran on a pull request head), or when
 * MERGE_TRAIN_DIRECT is "false".
 *
 * Assembly merges each head into the base tip in
 * pull request order with `kibi merge-driver`, runs `kibi sync` and the check
 * after each merge, and ejects a pull request that conflicts or fails the
 * check before anything expensive runs.
 *
 * With a re-prove workflow set, a conflict only in the proof receipts of test
 * files does not eject. When the pull request conflicts with the base branch,
 * the base is merged into its branch keeping the base's receipts, the check
 * runs, and the workflow is dispatched to re-prove the tests left without a
 * current receipt. When it conflicts only with an earlier pull request in the
 * train, it waits for the next train. Any other conflict still ejects.
 *
 * Configuration comes from the environment (the action sets it):
 *   MERGE_TRAIN_BASE    base branch (required)
 *   MERGE_TRAIN_CHECKS  required check names, one per line (or comma separated on one line)
 *   MERGE_TRAIN_TRAIN_CHECKS  check names a train must also pass before it
 *                       lands, but a pull request needs not to board, such as
 *                       a slow proof that runs only on trains
 *   MERGE_TRAIN_DIRECT  "false" always assembles a train, even for a lone pull
 *                       request that already contains the base tip (default "true")
 *   MERGE_TRAIN_KIBI    command that runs the base branch's Kibi
 *   MERGE_TRAIN_CHECK   shell command run after each merge; "" runs none
 *   MERGE_TRAIN_LABEL   boarding label (default "train")
 *   MERGE_TRAIN_MAX     most pull requests in one train (default 8)
 *   MERGE_TRAIN_PREFIX  train branch prefix (default "merge-train/")
 *   MERGE_TRAIN_REMOTE  remote to fetch from and push to (default origin)
 *   MERGE_TRAIN_COMMITTER_NAME, MERGE_TRAIN_COMMITTER_EMAIL  merge identity
 *   MERGE_TRAIN_REPROVE_WORKFLOW  file name of the workflow that re-proves a
 *                       pull request's stale receipts; it takes the inputs
 *                       `pull` and `head` (default "": receipt conflicts eject)
 *   GH_REPO             owner/name; gh uses GH_TOKEN
 *
 * Boarding rules, each off until its setting is given (gates.mts):
 *   MERGE_TRAIN_FREEZE_FILE   path of the release freeze announcement in the
 *                       base branch ({"freezeAt", "until"}); feature pull
 *                       requests do not board from MERGE_TRAIN_FREEZE_LEAD_HOURS
 *                       (default 24) before freezeAt until it ends
 *   MERGE_TRAIN_FREEZE_LABEL  label of release work the freeze never holds
 *                       (default release-fix)
 *   MERGE_TRAIN_RELEASE_TITLE, MERGE_TRAIN_RELEASE_FILE  a pull request with
 *                       this title prefix that changes this file is a release
 *                       pull request: not held by the freeze or the size limit
 *   MERGE_TRAIN_REFRESH_BRANCH  head branch prefix of a pull request that
 *                       changes only test receipts: held by none of the rules
 *   MERGE_TRAIN_REQUIRE_REVIEW  "true": a pull request boards only with a
 *                       "Kibi review: pass <sha>" comment from a repository
 *                       member on its head, or on an earlier head whose later
 *                       commits only merge the base branch or refresh receipts
 *   MERGE_TRAIN_REVIEW_BRIEF  path of the reviewer brief the notes point to
 *   MERGE_TRAIN_MAX_LINES, MERGE_TRAIN_MAX_FILES  size limits (0: none) over
 *                       the paths MERGE_TRAIN_SIZE_EXCLUDE (globs, one per
 *                       line) does not leave out; MERGE_TRAIN_SIZE_LABEL
 *                       (default size-override) lifts them
 */

import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type ChangedFile,
  type FreezeFile,
  type Hold,
  RECEIPT_FILE,
  REVIEW_ASSOCIATIONS,
  freezeHold,
  globToRegExp,
  holdBody,
  isHoldNote,
  parseFreeze,
  parseReview,
  reviewHold,
  sizeHold,
  sizeOf,
} from "./gates.mts";
import { resolveReceiptConflict } from "./receipts.mts";

export type Checks = "success" | "pending" | "failure";

export type Pull = Readonly<{
  number: number;
  branch: string;
  headSha: string;
  draft: boolean;
  sameRepo: boolean;
  labels: readonly string[];
  checks: Checks;
  /** The head contains the base tip; read only for a pull request whose checks passed. */
  containsBase: boolean;
  /** A freeze, review or size rule that keeps it off a train; read only for a pull request whose checks passed. */
  hold: Hold | null;
}>;

export const META_VERSION = "kibi.merge-train.v1";

export type TrainMeta = Readonly<{
  version: typeof META_VERSION;
  prs: readonly number[];
  base: string;
  head: string;
  rerun: boolean;
}>;

export type Train = Readonly<{
  number: number;
  branch: string;
  headSha: string;
  meta: TrainMeta;
  checks: Checks;
}>;

export type Config = Readonly<{
  label: string;
  max: number;
  /** A lone admitted pull request that contains the base tip merges without a train. */
  direct: boolean;
  /** Train checks are configured: they never ran on a pull request head. */
  trainChecks: boolean;
}>;

export type Action =
  | { kind: "land"; train: number; sha: string }
  | {
      kind: "merge";
      pull: number;
      branch: string;
      /** The head whose checks passed. */
      sha: string;
      /** The base tip the head was found to contain. */
      base: string;
    }
  | { kind: "rerun"; train: number }
  | { kind: "close"; train: number; reason: string }
  | { kind: "eject"; pull: number; reason: string }
  | { kind: "assemble"; prs: number[]; reason: string }
  | { kind: "wait"; train: number };

/** Why a pull request may not board a train, or null when it may. */
export function refusal(pull: Pull | undefined, config: Config): string | null {
  if (pull === undefined) return "it is no longer open";
  if (!pull.labels.includes(config.label))
    return `it does not carry the ${config.label} label`;
  if (pull.draft) return "it is a draft";
  if (!pull.sameRepo) return "it comes from another repository";
  if (pull.checks !== "success")
    return "its required checks have not all passed on its current head";
  if (pull.hold !== null) return pull.hold.reasons.join(" ");
  return null;
}

/**
 * The direct merge of the lone admitted pull request, or null when a train is
 * needed: several are admitted, its head lacks the base tip, train checks are
 * configured (they never ran on a pull request head), or it is switched off.
 */
export function directMerge(
  admitted: readonly Pull[],
  base: string,
  config: Config,
): Action | null {
  const only = admitted.length === 1 ? admitted[0] : undefined;
  if (
    only === undefined ||
    !config.direct ||
    config.trainChecks ||
    !only.containsBase
  )
    return null;
  return {
    kind: "merge",
    pull: only.number,
    branch: only.branch,
    sha: only.headSha,
    base,
  };
}

/** The step each open train takes, and a new train when none is open. */
export function plan(
  state: Readonly<{
    base: string;
    trains: readonly Train[];
    pulls: readonly Pull[];
    config: Config;
  }>,
): Action[] {
  const { base, config } = state;
  const byNumber = new Map(state.pulls.map((pull) => [pull.number, pull]));
  const boarded = new Set<number>();
  const actions: Action[] = [];
  const again = (prs: readonly number[], reason: string) => {
    const admitted = prs.filter(
      (pr) => refusal(byNumber.get(pr), config) === null,
    );
    if (admitted.length > 0)
      actions.push({ kind: "assemble", prs: admitted, reason });
  };
  let landed = false;
  for (const train of [...state.trains].sort((a, b) => a.number - b.number)) {
    const prs = train.meta.prs;
    for (const pr of prs) boarded.add(pr);
    const left = prs
      .map((pr) => [pr, refusal(byNumber.get(pr), config)] as const)
      .find(([, why]) => why !== null);
    if (left !== undefined) {
      actions.push({
        kind: "close",
        train: train.number,
        reason: `#${left[0]} left the train: ${left[1]}`,
      });
      again(prs, `the rest of train #${train.number}`);
      continue;
    }
    if (train.headSha !== train.meta.head) {
      actions.push({
        kind: "close",
        train: train.number,
        reason: "its branch moved after it was assembled",
      });
      again(prs, `train #${train.number} again`);
      continue;
    }
    if (landed || train.meta.base !== base) {
      actions.push({
        kind: "close",
        train: train.number,
        reason:
          "the base branch moved since it was assembled, so its checks no longer cover what would merge",
      });
      again(prs, `train #${train.number} on the new base`);
      continue;
    }
    if (train.checks === "pending") {
      actions.push({ kind: "wait", train: train.number });
    } else if (train.checks === "success") {
      actions.push({ kind: "land", train: train.number, sha: train.headSha });
      landed = true;
    } else if (!train.meta.rerun) {
      actions.push({ kind: "rerun", train: train.number });
    } else if (prs.length === 1) {
      const only = prs[0] as number;
      actions.push({
        kind: "eject",
        pull: only,
        reason: `its required checks failed twice in train #${train.number}, which held only this pull request`,
      });
      actions.push({
        kind: "close",
        train: train.number,
        reason: `its required checks failed twice; #${only} was ejected`,
      });
    } else {
      const half = Math.ceil(prs.length / 2);
      actions.push({
        kind: "close",
        train: train.number,
        reason:
          "its required checks failed twice; each half is proven separately",
      });
      again(prs.slice(0, half), `first half of failed train #${train.number}`);
      again(prs.slice(half), `second half of failed train #${train.number}`);
    }
  }
  if (state.trains.length === 0) {
    const admitted = state.pulls
      .filter(
        (pull) => !boarded.has(pull.number) && refusal(pull, config) === null,
      )
      .sort((a, b) => a.number - b.number);
    const direct = directMerge(admitted, base, config);
    if (direct !== null) actions.push(direct);
    else if (admitted.length > 0)
      actions.push({
        kind: "assemble",
        prs: admitted.slice(0, config.max).map((pull) => pull.number),
        reason: "new train",
      });
  }
  const order = [
    "land",
    "merge",
    "rerun",
    "eject",
    "close",
    "wait",
    "assemble",
  ];
  return actions
    .map((action, index) => ({ action, index }))
    .sort(
      (a, b) =>
        order.indexOf(a.action.kind) - order.indexOf(b.action.kind) ||
        a.index - b.index,
    )
    .map(({ action }) => action);
}

const META = /<!-- kibi-merge-train (\{.*?\}) -->/s;

export function readMeta(body: string | null | undefined): TrainMeta | null {
  const match = META.exec(body ?? "");
  if (!match) return null;
  let value: unknown;
  try {
    value = JSON.parse(match[1] as string);
  } catch {
    return null;
  }
  const meta = value as Partial<TrainMeta>;
  return meta?.version === META_VERSION &&
    Array.isArray(meta.prs) &&
    meta.prs.every((pr) => Number.isSafeInteger(pr)) &&
    typeof meta.base === "string" &&
    typeof meta.head === "string" &&
    typeof meta.rerun === "boolean"
    ? (meta as TrainMeta)
    : null;
}

export function trainBody(meta: TrainMeta, reason: string): string {
  return [
    `Merge train (${reason}): ${meta.prs.map((pr) => `#${pr}`).join(", ")}.`,
    "",
    "Each pull request is merged into the base in this order. The train merges only when its required checks pass on this exact head; do not push to this branch.",
    "",
    `<!-- kibi-merge-train ${JSON.stringify(meta)} -->`,
  ].join("\n");
}

/** One aggregate state for the named checks on a commit's check runs. */
export function aggregate(
  runs: ReadonlyArray<{
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
  }>,
  names: readonly string[],
): Checks {
  if (names.length === 0) return "pending";
  let state: Checks = "success";
  for (const name of names) {
    const latest = runs
      .filter((run) => run.name === name)
      .sort((a, b) => b.id - a.id)[0];
    if (latest === undefined || latest.status !== "completed")
      state = "pending";
    else if (latest.conclusion !== "success") return "failure";
  }
  return state;
}

/**
 * Credentials the commands run in a merged tree never get: the tree holds
 * pull request content, and the token that pushes and merges stays with the
 * train.
 */
export const VERIFY_UNSET_ENV: readonly string[] = [
  "GH_TOKEN",
  "MERGE_TRAIN_CHECKS_TOKEN",
  "GITHUB_TOKEN",
  "GH_ENTERPRISE_TOKEN",
  "GITHUB_ENTERPRISE_TOKEN",
  "ACTIONS_RUNTIME_TOKEN",
  "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
  "ACTIONS_ID_TOKEN_REQUEST_URL",
];

/** `git push` refused because the branch is no longer where the lease expects it. */
const LEASE_REJECTED =
  /\((?:stale info|non-fast-forward|fetch first)\)|is at [0-9a-f]+ but expected/;

export type Runner = Readonly<{
  /**
   * Runs gh with the arguments; stdin is `input` when given. Throws on failure.
   * `as: "checks"` reads check runs, with the checks token when one is set:
   * fine-grained personal access tokens cannot read check runs.
   */
  gh(args: readonly string[], input?: string, as?: "checks"): string;
  /** Runs a command; never throws. */
  exec(
    command: string,
    args: readonly string[],
    /** `env` adds to the process environment; an undefined value removes the name. */
    options?: { cwd?: string; env?: Record<string, string | undefined> },
  ): { status: number; stdout: string; stderr: string };
  now(): number;
  log(line: string): void;
}>;

export type Settings = Readonly<{
  repo: string;
  base: string;
  checks: readonly string[];
  /** Checks only a train must pass; a pull request boards without them. */
  trainChecks: readonly string[];
  /** Merge a lone admitted pull request that contains the base tip without a train. */
  direct: boolean;
  kibi: string;
  check: string;
  label: string;
  max: number;
  prefix: string;
  remote: string;
  workDir: string;
  /** The base branch checkout git runs in. */
  cwd: string;
  /** Release freeze announcement path in the base branch; "" is no freeze rule. */
  freezeFile: string;
  freezeLeadHours: number;
  /** Label of release work the freeze does not hold. */
  freezeLabel: string;
  releaseTitle: string;
  releaseFile: string;
  refreshBranch: string;
  requireReview: boolean;
  reviewBrief: string;
  maxLines: number;
  maxFiles: number;
  sizeExclude: readonly string[];
  sizeLabel: string;
  committerName: string;
  committerEmail: string;
  /** Workflow that re-proves a pull request's receipts; "" ejects on their conflicts. */
  reproveWorkflow: string;
}>;

type ApiPull = {
  number: number;
  title?: string;
  draft: boolean;
  body: string | null;
  head: { ref: string; sha: string; repo: { full_name: string } | null };
  labels: Array<{ name: string }>;
};

export class MergeTrain {
  readonly summary: string[] = [];
  readonly settings: Settings;
  readonly run: Runner;

  // No parameter properties: Node runs this file by stripping types only.
  constructor(settings: Settings, run: Runner) {
    this.settings = settings;
    this.run = run;
  }

  private api(
    path: string,
    method = "GET",
    body?: unknown,
    as?: "checks",
  ): unknown {
    const args = ["api", "--method", method, path];
    const out =
      body === undefined
        ? this.run.gh(args, undefined, as)
        : this.run.gh([...args, "--input", "-"], JSON.stringify(body), as);
    return out.trim() === "" ? null : JSON.parse(out);
  }

  private note(line: string): void {
    this.summary.push(line);
    this.run.log(line);
  }

  private git(args: readonly string[], cwd?: string) {
    return this.run.exec("git", ["-c", "core.hooksPath=/dev/null", ...args], {
      cwd: cwd ?? this.settings.cwd,
    });
  }

  private mustGit(args: readonly string[], cwd?: string): string {
    const result = this.git(args, cwd);
    if (result.status !== 0)
      throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
    return result.stdout.trim();
  }

  checksOf(sha: string, checks = this.settings.checks): Checks {
    const { repo } = this.settings;
    const response = this.api(
      `repos/${repo}/commits/${sha}/check-runs?per_page=100`,
      "GET",
      undefined,
      "checks",
    ) as {
      check_runs: Array<{
        id: number;
        name: string;
        status: string;
        conclusion: string | null;
      }>;
    };
    return aggregate(response.check_runs, checks);
  }

  read(): { base: string; trains: Train[]; pulls: Pull[] } {
    const { repo, base, prefix, label } = this.settings;
    const pulls: Pull[] = [];
    const trains: Train[] = [];
    // The base tip first: every pull request is compared with this one commit,
    // and the plan merges against it.
    this.mustGit([
      "fetch",
      "--quiet",
      "--no-tags",
      this.settings.remote,
      `+refs/heads/${base}:refs/remotes/${this.settings.remote}/${base}`,
    ]);
    const baseSha = this.mustGit([
      "rev-parse",
      `${this.settings.remote}/${base}`,
    ]);
    const listed = this.api(
      `repos/${repo}/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100`,
    ) as ApiPull[];
    const freeze = this.freezeFile();
    for (const pr of listed) {
      const sameRepo = pr.head.repo?.full_name === repo;
      if (pr.head.ref.startsWith(prefix) && sameRepo) {
        const meta = readMeta(pr.body);
        if (meta === null) continue;
        trains.push({
          number: pr.number,
          branch: pr.head.ref,
          headSha: pr.head.sha,
          meta,
          checks: this.checksOf(pr.head.sha, [
            ...this.settings.checks,
            ...this.settings.trainChecks,
          ]),
        });
        continue;
      }
      const labels = pr.labels.map((entry) => entry.name);
      const candidate = labels.includes(label) && !pr.draft && sameRepo;
      const checks = candidate ? this.checksOf(pr.head.sha) : "pending";
      pulls.push({
        number: pr.number,
        branch: pr.head.ref,
        headSha: pr.head.sha,
        draft: pr.draft,
        sameRepo,
        labels,
        checks,
        containsBase:
          this.settings.direct &&
          checks === "success" &&
          this.contains(pr.head.sha, baseSha),
        hold: checks === "success" ? this.holdOf(pr, labels, freeze) : null,
      });
    }
    return { base: baseSha, trains, pulls };
  }

  /** The release freeze announcement on the base tip: none, a window, or unreadable. */
  freezeFile(): FreezeFile {
    const { freezeFile, remote, base } = this.settings;
    if (freezeFile === "") return { kind: "none" };
    const spec = `${remote}/${base}:${freezeFile}`;
    if (this.git(["cat-file", "-e", spec]).status !== 0)
      return { kind: "none" };
    return parseFreeze(this.mustGit(["show", spec]));
  }

  /** Every page of a list endpoint. */
  private pages<T>(url: string): T[] {
    const all: T[] = [];
    for (let page = 1; ; page += 1) {
      const got = this.api(
        `${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${page}`,
      ) as T[];
      all.push(...got);
      if (got.length < 100) return all;
    }
  }

  /** The files a pull request changes. */
  private filesOf(number: number): ChangedFile[] {
    return this.pages<ChangedFile>(
      `repos/${this.settings.repo}/pulls/${number}/files`,
    );
  }

  /**
   * Why a pull request may not board although its checks passed: the release
   * freeze, a missing review, or its size. Receipt refreshes and release pull
   * requests are exempt where the settings say.
   */
  holdOf(
    pr: ApiPull,
    labels: readonly string[],
    freeze: FreezeFile,
  ): Hold | null {
    const s = this.settings;
    const wantsFiles =
      s.maxLines > 0 ||
      s.maxFiles > 0 ||
      (s.refreshBranch !== "" && pr.head.ref.startsWith(s.refreshBranch)) ||
      (s.releaseTitle !== "" && (pr.title ?? "").startsWith(s.releaseTitle));
    const files = wantsFiles ? this.filesOf(pr.number) : [];
    const refresh =
      s.refreshBranch !== "" &&
      pr.head.ref.startsWith(s.refreshBranch) &&
      files.length > 0 &&
      files.every((file) => RECEIPT_FILE.test(file.filename));
    const release =
      s.releaseTitle !== "" &&
      s.releaseFile !== "" &&
      (pr.title ?? "").startsWith(s.releaseTitle) &&
      files.some((file) => file.filename === s.releaseFile);
    const reasons: Hold[] = [];
    const add = (hold: Hold | null) => {
      if (hold !== null) reasons.push(hold);
    };
    if (!refresh && !release && !labels.includes(s.freezeLabel))
      add(freezeHold(freeze, this.run.now(), s.freezeLeadHours, s.freezeLabel));
    if (s.requireReview && !refresh) add(this.reviewOf(pr));
    if (!refresh && !release && !labels.includes(s.sizeLabel))
      add(
        sizeHold(
          sizeOf(files, s.sizeExclude.map(globToRegExp)),
          s.maxLines,
          s.maxFiles,
          s.sizeLabel,
        ),
      );
    return reasons.length === 0
      ? null
      : {
          key: reasons.map((hold) => hold.key).join("+"),
          reasons: reasons.flatMap((hold) => hold.reasons),
        };
  }

  /** The review hold of a pull request: its newest review on a current head decides. */
  reviewOf(pr: ApiPull): Hold | null {
    const { repo, remote, base, reviewBrief } = this.settings;
    const head = pr.head.sha;
    this.mustGit([
      "fetch",
      "--quiet",
      "--no-tags",
      remote,
      `+refs/heads/${pr.head.ref}:refs/remotes/${remote}/${pr.head.ref}`,
    ]);
    const comments = this.pages<{
      id: number;
      body: string | null;
      author_association: string;
    }>(`repos/${repo}/issues/${pr.number}/comments`)
      .filter((comment) =>
        REVIEW_ASSOCIATIONS.includes(comment.author_association),
      )
      .sort((a, b) => b.id - a.id);
    for (const comment of comments) {
      const review = parseReview(comment.body ?? "");
      if (
        review !== null &&
        this.reviewHolds(review.sha, head, `${remote}/${base}`)
      )
        return reviewHold(head, review.verdict, reviewBrief);
    }
    return reviewHold(head, null, reviewBrief);
  }

  /**
   * Whether a review of `sha` still covers `head`: it is `head`, or every
   * commit after it that the base branch lacks is a merge or only refreshes
   * test receipts.
   */
  reviewHolds(sha: string, head: string, baseRef: string): boolean {
    const resolved = this.git([
      "rev-parse",
      "--verify",
      "--quiet",
      `${sha}^{commit}`,
    ]);
    if (resolved.status !== 0) return false;
    const reviewed = resolved.stdout.trim();
    if (reviewed === head) return true;
    if (this.git(["merge-base", "--is-ancestor", reviewed, head]).status !== 0)
      return false;
    const later = this.mustGit([
      "rev-list",
      "--parents",
      `${reviewed}..${head}`,
      "--not",
      baseRef,
    ])
      .split("\n")
      .filter(Boolean);
    return later.every((line) => {
      const [commit, ...parents] = line.split(" ") as [string, ...string[]];
      if (parents.length > 1) return true;
      const files = this.mustGit([
        "diff-tree",
        "--no-commit-id",
        "--name-only",
        "-r",
        commit,
      ])
        .split("\n")
        .filter(Boolean);
      return files.every((file) => RECEIPT_FILE.test(file));
    });
  }

  /** Tells each held pull request why, once per reason. */
  announce(pulls: readonly Pull[]): void {
    for (const pull of pulls) {
      const { hold } = pull;
      if (hold === null) continue;
      const said = this.pages<{ body: string | null }>(
        `repos/${this.settings.repo}/issues/${pull.number}/comments`,
      );
      if (said.some((comment) => isHoldNote(comment.body ?? "", hold)))
        continue;
      this.comment(pull.number, holdBody(hold, this.settings.label));
      this.note(`#${pull.number}: held, ${hold.reasons.join(" ")}`);
    }
  }

  /** Whether `head` has `base` as an ancestor or is it, by the compare API. */
  private contains(head: string, base: string): boolean {
    const { repo } = this.settings;
    const comparison = this.api(
      `repos/${repo}/compare/${base}...${head}?per_page=1`,
    ) as { status: string; behind_by: number };
    return (
      comparison.behind_by === 0 &&
      (comparison.status === "ahead" || comparison.status === "identical")
    );
  }

  private comment(number: number, body: string): void {
    this.api(`repos/${this.settings.repo}/issues/${number}/comments`, "POST", {
      body,
    });
  }

  private deleteBranch(branch: string): void {
    try {
      this.api(
        `repos/${this.settings.repo}/git/refs/heads/${branch}`,
        "DELETE",
      );
    } catch {
      // Already gone, or GitHub deleted it on merge.
    }
  }

  /**
   * Cancels in-flight or queued workflow runs for a closed train head so a
   * superseded or split train stops consuming CI runners. Best-effort.
   */
  private cancelRuns(sha: string): void {
    const { repo } = this.settings;
    try {
      const response = this.api(
        `repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`,
      ) as {
        workflow_runs?: Array<{ id: number; status: string }>;
      } | null;
      for (const run of response?.workflow_runs ?? []) {
        if (
          ["queued", "in_progress", "waiting", "pending", "requested"].includes(
            String(run.status),
          )
        ) {
          try {
            this.api(`repos/${repo}/actions/runs/${run.id}/cancel`, "POST");
          } catch {
            // The run may have completed or been cancelled concurrently.
          }
        }
      }
    } catch {
      // Best-effort: closing a train must not fail if run cancellation fails.
    }
  }

  eject(pull: number, reason: string): void {
    const { repo, label } = this.settings;
    this.comment(
      pull,
      `Removed from the merge train: ${reason}. Fix it and add the \`${label}\` label again to board the next train.`,
    );
    try {
      this.api(
        `repos/${repo}/issues/${pull}/labels/${encodeURIComponent(label)}`,
        "DELETE",
      );
    } catch {
      // The label was already removed.
    }
    this.note(`#${pull}: ejected, ${reason}`);
  }

  execute(actions: readonly Action[], trains: readonly Train[]): void {
    const { repo } = this.settings;
    const byNumber = new Map(trains.map((train) => [train.number, train]));
    for (const action of actions) {
      const train = "train" in action ? byNumber.get(action.train) : undefined;
      switch (action.kind) {
        case "wait":
          this.note(`train #${action.train}: waiting for its required checks`);
          break;
        case "land":
          this.api(`repos/${repo}/pulls/${action.train}/merge`, "PUT", {
            merge_method: "merge",
            sha: action.sha,
            commit_title: `Merge train #${action.train}: ${train?.meta.prs.map((pr) => `#${pr}`).join(", ")}`,
          });
          if (train) this.deleteBranch(train.branch);
          this.note(
            `train #${action.train}: merged ${action.sha.slice(0, 12)}`,
          );
          break;
        case "merge": {
          // The merge API pins the head but not the base: a base that moved
          // since the plan would give a merge nobody proved. Ask again just
          // before; the next run plans on the new tip.
          const tip = (
            this.api(`repos/${repo}/branches/${this.settings.base}`) as {
              commit: { sha: string };
            }
          ).commit.sha;
          if (tip !== action.base) {
            this.note(
              `#${action.pull}: not merged, ${this.settings.base} moved to ${tip.slice(0, 12)}`,
            );
            break;
          }
          const merged = this.api(
            `repos/${repo}/pulls/${action.pull}/merge`,
            "PUT",
            {
              merge_method: "merge",
              sha: action.sha,
              commit_title: `Merge pull request #${action.pull} from ${repo}:${action.branch}`,
            },
          ) as { sha?: string } | null;
          this.note(
            `#${action.pull}: merged directly into ${this.settings.base} without a train${merged?.sha ? ` (${merged.sha.slice(0, 12)})` : ""}, its head ${action.sha.slice(0, 12)} already contained the base tip`,
          );
          break;
        }
        case "rerun": {
          const sha = train?.headSha as string;
          const runs = this.api(
            `repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`,
          ) as {
            workflow_runs: Array<{ id: number; conclusion: string | null }>;
          };
          for (const failed of runs.workflow_runs.filter((r) =>
            ["failure", "cancelled", "timed_out"].includes(
              String(r.conclusion),
            ),
          ))
            this.api(
              `repos/${repo}/actions/runs/${failed.id}/rerun-failed-jobs`,
              "POST",
            );
          const meta = { ...(train as Train).meta, rerun: true };
          this.api(`repos/${repo}/pulls/${action.train}`, "PATCH", {
            body: trainBody(meta, "re-running its failed jobs once"),
          });
          this.note(`train #${action.train}: re-running its failed jobs once`);
          break;
        }
        case "eject":
          this.eject(action.pull, action.reason);
          break;
        case "close":
          this.comment(action.train, `Closed: ${action.reason}.`);
          this.api(`repos/${repo}/pulls/${action.train}`, "PATCH", {
            state: "closed",
          });
          if (train) {
            this.deleteBranch(train.branch);
            this.cancelRuns(train.headSha);
          }
          this.note(`train #${action.train}: closed, ${action.reason}`);
          break;
        case "assemble":
          this.assemble(action.prs, action.reason);
          break;
      }
    }
  }

  /** Merges `prs` into the base tip one by one and opens the train. */
  assemble(prs: readonly number[], reason: string): number | null {
    const { repo, base, remote, kibi, check, prefix } = this.settings;
    const pulls = new Map(
      (
        this.api(
          `repos/${repo}/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100`,
        ) as ApiPull[]
      ).map((pr) => [pr.number, pr]),
    );
    const refs = [`+refs/heads/${base}:refs/remotes/${remote}/${base}`];
    for (const pr of prs) {
      const branch = pulls.get(pr)?.head.ref;
      if (branch)
        refs.push(`+refs/heads/${branch}:refs/remotes/${remote}/${branch}`);
    }
    this.mustGit(["fetch", "--quiet", "--no-tags", remote, ...refs]);
    const baseSha = this.mustGit(["rev-parse", `${remote}/${base}`]);
    const tree = mkdtempSync(path.join(this.settings.workDir, "merge-train-"));
    rmSync(tree, { recursive: true, force: true });
    this.mustGit(["worktree", "add", "--quiet", "--detach", tree, baseSha]);
    const merged: number[] = [];
    try {
      for (const pr of prs) {
        const head = pulls.get(pr);
        if (head === undefined) {
          this.note(`#${pr}: skipped, no longer open`);
          continue;
        }
        const result = this.merge(
          head.head.sha,
          `Merge pull request #${pr} from ${repo}:${head.head.ref}`,
          tree,
        );
        if (result.status !== 0) {
          const unmerged = this.unmerged(tree);
          // In the train worktree the pull request is the side merged in.
          const receiptsOnly =
            this.receiptResolutions(tree, unmerged, "theirs") !== null;
          this.git(["merge", "--abort"], tree);
          // Anything else than receipts ejects, whatever the pull request
          // looks like against the base alone.
          if (
            this.settings.reproveWorkflow !== "" &&
            unmerged.length > 0 &&
            receiptsOnly &&
            this.refreshReceipts(head, baseSha)
          )
            continue;
          this.eject(
            pr,
            `it conflicts with ${base} or an earlier pull request in the train${unmerged.length > 0 ? ` (${unmerged.join(", ")})` : ""}`,
          );
          continue;
        }
        const failure = this.verify(tree, head.head.ref, kibi, check);
        if (failure !== null) {
          this.mustGit(["reset", "--quiet", "--hard", "HEAD^"], tree);
          this.eject(pr, failure);
          continue;
        }
        merged.push(pr);
      }
      if (merged.length === 0) {
        this.note(`no train assembled for ${reason}: no pull request merged`);
        return null;
      }
      const head = this.mustGit(["rev-parse", "HEAD"], tree);
      const branch = `${prefix}${this.run.now()}`;
      this.mustGit(
        ["push", "--quiet", remote, `HEAD:refs/heads/${branch}`],
        tree,
      );
      const meta: TrainMeta = {
        version: META_VERSION,
        prs: merged,
        base: baseSha,
        head,
        rerun: false,
      };
      const opened = this.api(`repos/${repo}/pulls`, "POST", {
        title: `Merge train: ${merged.map((pr) => `#${pr}`).join(", ")}`,
        head: branch,
        base,
        body: trainBody(meta, reason),
      }) as { number: number };
      this.note(
        `train #${opened.number}: assembled ${merged.map((pr) => `#${pr}`).join(", ")} (${reason})`,
      );
      return opened.number;
    } finally {
      this.git(["worktree", "remove", "--force", tree]);
    }
  }

  /** `git merge --no-ff` of `sha` in `cwd`, with the merge driver and the train's identity. */
  private merge(sha: string, message: string, cwd: string) {
    return this.git(
      [
        "-c",
        `merge.kibi.driver=${this.settings.kibi} merge-driver %O %A %B`,
        ...this.identity(),
        "merge",
        "--no-ff",
        "-m",
        message,
        sha,
      ],
      cwd,
    );
  }

  private identity(): string[] {
    return [
      "-c",
      `user.name=${this.settings.committerName}`,
      "-c",
      `user.email=${this.settings.committerEmail}`,
    ];
  }

  private unmerged(tree: string): string[] {
    return this.git(["diff", "--name-only", "--diff-filter=U"], tree)
      .stdout.trim()
      .split("\n")
      .filter(Boolean);
  }

  /**
   * The content that settles each conflicted file keeping the base side's
   * receipts, or null when any of them is not a test file that both sides
   * hold and differ in receipts only. `pullSide` says which side of the merge
   * in `tree` is the pull request.
   */
  private receiptResolutions(
    tree: string,
    files: readonly string[],
    pullSide: "ours" | "theirs",
  ): Map<string, string> | null {
    const resolved = new Map<string, string>();
    for (const file of files) {
      if (!RECEIPT_FILE.test(file)) return null;
      // "<mode> <object> <stage>\t<path>" for each side that has the file.
      const stages = new Map(
        this.git(["ls-files", "--unmerged", "--", file], tree)
          .stdout.split("\n")
          .filter(Boolean)
          .map((line) => {
            const [mode, object, stage] = line.split(/\s/) as [
              string,
              string,
              string,
            ];
            // A symlink's content is its target, which is never a receipt.
            return [stage, mode.startsWith("100") ? object : null] as const;
          }),
      );
      const read = (stage: string): string | null => {
        const object = stages.get(stage);
        return object
          ? this.git(["cat-file", "blob", object], tree).stdout
          : null;
      };
      const [ours, theirs] = [read("2"), read("3")];
      if (ours === null || theirs === null) return null;
      const content =
        pullSide === "ours"
          ? resolveReceiptConflict(read("1"), ours, theirs)
          : resolveReceiptConflict(read("1"), theirs, ours);
      if (content === null) return null;
      resolved.set(file, content);
    }
    return resolved;
  }

  /**
   * A pull request whose conflict in the train is only in proof receipts. When
   * it conflicts with the base too, merge the base into its branch keeping the
   * base's receipts and have the stale tests re-proved; when only an earlier
   * pull request in the train conflicts with it, leave it for the next train.
   * False when its conflict with the base holds anything but receipts, which
   * the caller ejects for.
   */
  private refreshReceipts(pull: ApiPull, baseSha: string): boolean {
    const { repo, base, remote, kibi, check, reproveWorkflow } = this.settings;
    const { number } = pull;
    const branch = pull.head.ref;
    const tree = mkdtempSync(path.join(this.settings.workDir, "merge-train-"));
    rmSync(tree, { recursive: true, force: true });
    this.mustGit([
      "worktree",
      "add",
      "--quiet",
      "--detach",
      tree,
      pull.head.sha,
    ]);
    try {
      const message = `Merge branch '${base}' into ${branch}`;
      if (this.merge(baseSha, message, tree).status === 0) {
        this.note(
          `#${number}: left for the next train: its proof receipts conflict with an earlier pull request in this train`,
        );
        return true;
      }
      const files = this.unmerged(tree);
      const resolved =
        files.length > 0 ? this.receiptResolutions(tree, files, "ours") : null;
      if (resolved === null) return false;
      for (const [file, content] of resolved)
        writeFileSync(path.join(tree, file), content);
      this.mustGit(["add", "--", ...files], tree);
      this.mustGit(
        [...this.identity(), "commit", "--quiet", "-m", message],
        tree,
      );
      const sha = this.mustGit(["rev-parse", "HEAD"], tree);
      const failure = this.verify(
        tree,
        branch,
        kibi,
        check,
        `after merging ${base} into it`,
      );
      if (failure !== null) {
        this.eject(number, failure);
        return true;
      }
      // The lease makes the push fail when the branch is no longer at the head
      // that was merged: it moved on, was rewound or was deleted.
      const pushed = this.git(
        [
          "push",
          "--quiet",
          `--force-with-lease=refs/heads/${branch}:${pull.head.sha}`,
          remote,
          `${sha}:refs/heads/${branch}`,
        ],
        tree,
      );
      if (pushed.status !== 0) {
        const error = pushed.stderr
          .replace(/\/\/[^/\s@]+@/g, "//")
          .replace(/\s+/g, " ")
          .trim();
        if (LEASE_REJECTED.test(error))
          this.note(
            `#${number}: not updated, ${branch} moved while ${base} was being merged into it`,
          );
        // Anything else would fail the same way on every run.
        else
          this.eject(
            number,
            `pushing the merge of ${base} into ${branch} failed (${error.slice(0, 400)})`,
          );
        return true;
      }
      let proving = "the stale tests are being re-proved";
      try {
        this.api(
          `repos/${repo}/actions/workflows/${reproveWorkflow}/dispatches`,
          "POST",
          { ref: base, inputs: { pull: String(number), head: sha } },
        );
      } catch (error) {
        proving = `the re-prove workflow ${reproveWorkflow} could not be started (${(error as Error).message}), so re-prove the stale tests on this branch`;
      }
      this.comment(
        number,
        `Merged \`${base}\` into this branch, keeping \`${base}\`'s proof receipts in ${files.map((file) => `\`${file}\``).join(", ")}; ${proving}. The merge train boards it again once its checks pass.`,
      );
      this.note(
        `#${number}: merged ${base} into ${branch} keeping ${base}'s proof receipts (${sha.slice(0, 12)})`,
      );
      return true;
    } finally {
      this.git(["worktree", "remove", "--force", tree]);
    }
  }

  /** Runs kibi sync and the check in the merged tree; the reason it failed, or null. */
  private verify(
    tree: string,
    branch: string,
    kibi: string,
    check: string,
    when = "after merging it into the train",
  ): string | null {
    // The tree holds the pull requests' content, so its commands run without
    // the tokens in the environment (VERIFY_UNSET_ENV).
    const env: Record<string, string | undefined> = {
      KIBI: kibi,
      KIBI_BRANCH: branch,
      ...Object.fromEntries(VERIFY_UNSET_ENV.map((name) => [name, undefined])),
    };
    if (
      kibi !== "" &&
      this.run.exec("bash", ["-c", `${kibi} sync`], { cwd: tree, env })
        .status !== 0
    )
      return `kibi sync failed ${when}`;
    if (this.git(["diff", "--quiet", "HEAD"], tree).status !== 0)
      return `kibi sync changed tracked files ${when}`;
    if (
      check !== "" &&
      this.run.exec("bash", ["-c", check], { cwd: tree, env }).status !== 0
    )
      return `the check failed ${when}`;
    return null;
  }

  step(): Action[] {
    const state = this.read();
    const actions = plan({
      ...state,
      config: {
        label: this.settings.label,
        max: this.settings.max,
        direct: this.settings.direct,
        trainChecks: this.settings.trainChecks.length > 0,
      },
    });
    this.announce(state.pulls);
    this.execute(actions, state.trains);
    if (actions.length === 0)
      this.note("nothing to do: no open train and no admitted pull request");
    return actions;
  }
}

/** A true/false input; unset or empty is true. */
function flag(value: string | undefined, name: string): boolean {
  const text = (value ?? "").trim().toLowerCase();
  if (text === "" || text === "true") return true;
  if (text === "false") return false;
  throw new Error(`${name} must be true or false`);
}

export function settingsFromEnv(env: NodeJS.ProcessEnv): Settings {
  const base = env.MERGE_TRAIN_BASE?.trim();
  const repo = env.GH_REPO?.trim();
  if (!base) throw new Error("MERGE_TRAIN_BASE names the base branch");
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo))
    throw new Error("GH_REPO names the repository as owner/name");
  // One name per line when the input contains a newline (including a
  // single-entry YAML block scalar), so a check name may hold a comma
  // ("Secrets, dependencies"); a single inline value is comma separated.
  const names = (value: string | undefined) => {
    const raw = value ?? "";
    const lines = raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const parts =
      lines.length > 1 || raw.includes("\n")
        ? lines.map((line) => line.replace(/,$/, ""))
        : (lines[0] ?? "").split(",");
    return parts.map((name) => name.trim()).filter(Boolean);
  };
  const checks = names(env.MERGE_TRAIN_CHECKS);
  if (checks.length === 0)
    throw new Error("MERGE_TRAIN_CHECKS names at least one required check");
  const max = Number(env.MERGE_TRAIN_MAX || "8");
  if (!Number.isSafeInteger(max) || max < 1)
    throw new Error("MERGE_TRAIN_MAX must be a positive integer");
  const count = (name: string, fallback: string, least: number) => {
    const value = Number(env[name]?.trim() || fallback);
    if (!Number.isSafeInteger(value) || value < least)
      throw new Error(
        `${name} must be ${least === 0 ? "zero or a positive" : "a positive"} integer`,
      );
    return value;
  };
  return {
    repo,
    base,
    checks,
    trainChecks: names(env.MERGE_TRAIN_TRAIN_CHECKS).filter(
      (name) => !checks.includes(name),
    ),
    direct: flag(env.MERGE_TRAIN_DIRECT, "MERGE_TRAIN_DIRECT"),
    kibi: env.MERGE_TRAIN_KIBI?.trim() ?? "",
    check: env.MERGE_TRAIN_CHECK ?? "",
    label: env.MERGE_TRAIN_LABEL?.trim() || "train",
    max,
    prefix: env.MERGE_TRAIN_PREFIX?.trim() || "merge-train/",
    remote: env.MERGE_TRAIN_REMOTE?.trim() || "origin",
    workDir: env.RUNNER_TEMP || os.tmpdir(),
    cwd: process.cwd(),
    committerName:
      env.MERGE_TRAIN_COMMITTER_NAME?.trim() || "github-actions[bot]",
    committerEmail:
      env.MERGE_TRAIN_COMMITTER_EMAIL?.trim() ||
      "41898282+github-actions[bot]@users.noreply.github.com",
    freezeFile: env.MERGE_TRAIN_FREEZE_FILE?.trim() ?? "",
    freezeLeadHours: count("MERGE_TRAIN_FREEZE_LEAD_HOURS", "24", 0),
    freezeLabel: env.MERGE_TRAIN_FREEZE_LABEL?.trim() || "release-fix",
    releaseTitle: env.MERGE_TRAIN_RELEASE_TITLE?.trim() ?? "",
    releaseFile: env.MERGE_TRAIN_RELEASE_FILE?.trim() ?? "",
    refreshBranch: env.MERGE_TRAIN_REFRESH_BRANCH?.trim() ?? "",
    requireReview: flag(
      env.MERGE_TRAIN_REQUIRE_REVIEW || "false",
      "MERGE_TRAIN_REQUIRE_REVIEW",
    ),
    reviewBrief: env.MERGE_TRAIN_REVIEW_BRIEF?.trim() ?? "",
    maxLines: count("MERGE_TRAIN_MAX_LINES", "0", 0),
    maxFiles: count("MERGE_TRAIN_MAX_FILES", "0", 0),
    sizeExclude: (env.MERGE_TRAIN_SIZE_EXCLUDE ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    sizeLabel: env.MERGE_TRAIN_SIZE_LABEL?.trim() || "size-override",
    reproveWorkflow: env.MERGE_TRAIN_REPROVE_WORKFLOW?.trim() ?? "",
  };
}

export const processRunner: Runner = {
  gh(args, input, as) {
    const checksToken = process.env.MERGE_TRAIN_CHECKS_TOKEN?.trim();
    const env =
      as === "checks" && checksToken
        ? { ...process.env, GH_TOKEN: checksToken }
        : process.env;
    const result = spawnSync("gh", args, {
      encoding: "utf8",
      input,
      env,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.status !== 0)
      throw new Error(`gh ${args.join(" ")} failed: ${result.stderr.trim()}`);
    return result.stdout;
  },
  exec(command, args, options = {}) {
    const env: NodeJS.ProcessEnv = { ...process.env, ...options.env };
    for (const [name, value] of Object.entries(env))
      if (value === undefined) delete env[name];
    const result = spawnSync(command, args, {
      encoding: "utf8",
      cwd: options.cwd,
      env,
      maxBuffer: 64 * 1024 * 1024,
    });
    return {
      status: result.status ?? 1,
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
    };
  },
  now: () => Date.now(),
  log: (line) => process.stdout.write(`${line}\n`),
};

export function main(
  env: NodeJS.ProcessEnv,
  runner: Runner = processRunner,
): number {
  let train: MergeTrain;
  try {
    train = new MergeTrain(settingsFromEnv(env), runner);
  } catch (error) {
    runner.log(`::error::${(error as Error).message}`);
    return 2;
  }
  try {
    train.step();
    return 0;
  } catch (error) {
    runner.log(`::error::${(error as Error).message}`);
    return 1;
  } finally {
    if (env.GITHUB_STEP_SUMMARY && train.summary.length > 0)
      appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        `### Merge train into \`${train.settings.base}\`\n\n${train.summary.map((line) => `- ${line}`).join("\n")}\n`,
      );
  }
}

// biome-ignore format: one line, so the entry point is a covered line.
if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) process.exitCode = main(process.env);
