import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type ChangedFile,
  type Hold,
  freezeHold,
  globToRegExp,
  holdBody,
  isHoldNote,
  parseFreeze,
  parseReview,
  reviewHold,
  sizeHold,
  sizeOf,
} from "../../actions/merge-train/gates.mts";
import {
  type Action,
  type Config,
  META_VERSION,
  MergeTrain,
  type Pull,
  type Runner,
  type Settings,
  type Train,
  type TrainMeta,
  VERIFY_UNSET_ENV,
  aggregate,
  main,
  plan,
  processRunner,
  readMeta,
  refusal,
  settingsFromEnv,
  trainBody,
} from "../../actions/merge-train/merge-train.mts";
import {
  resolveReceiptConflict,
  withReceiptsOf,
  withoutReceipts,
} from "../../actions/merge-train/receipts.mts";

/**
 * actions/merge-train: the planner's decisions as pure data, then the whole
 * step against scratch git repositories and an in-memory GitHub.
 */

// biome-ignore lint/suspicious/noExplicitAny: loose JSON and YAML in test fakes
type Loose = Record<string, any>;

const config: Config = {
  label: "train",
  max: 3,
  direct: false,
  trainChecks: false,
};
const BASE = "b".repeat(40);

function pull(number: number, extra: Partial<Pull> = {}): Pull {
  return {
    number,
    branch: `feature/${number}`,
    headSha: String(number).repeat(40).slice(0, 40),
    draft: false,
    sameRepo: true,
    labels: ["train"],
    checks: "success",
    containsBase: false,
    hold: null,
    ...extra,
  };
}

function train(
  number: number,
  prs: number[],
  extra: Partial<Train> = {},
  meta: Partial<TrainMeta> = {},
): Train {
  const head = "h".repeat(40);
  return {
    number,
    branch: `merge-train/${number}`,
    headSha: head,
    checks: "pending",
    meta: {
      version: META_VERSION,
      prs,
      base: BASE,
      head,
      rerun: false,
      ...meta,
    },
    ...extra,
  };
}

const kinds = (actions: Action[]) =>
  actions.map((action) =>
    action.kind === "assemble"
      ? `assemble ${action.prs.join(",")}`
      : action.kind,
  );

describe("admission", () => {
  test("a pull request boards only with the label, not a draft, same repository, checks passed", () => {
    expect(refusal(pull(1), config)).toBeNull();
    expect(refusal(undefined, config)).toBe("it is no longer open");
    expect(refusal(pull(1, { labels: [] }), config)).toBe(
      "it does not carry the train label",
    );
    expect(refusal(pull(1, { draft: true }), config)).toBe("it is a draft");
    expect(refusal(pull(1, { sameRepo: false }), config)).toBe(
      "it comes from another repository",
    );
    for (const checks of ["pending", "failure"] as const)
      expect(refusal(pull(1, { checks }), config)).toBe(
        "its required checks have not all passed on its current head",
      );
  });
});

describe("plan", () => {
  test("assembles the oldest admitted pull requests, up to the cap, when no train is open", () => {
    const actions = plan({
      base: BASE,
      trains: [],
      pulls: [
        pull(9),
        pull(4),
        pull(5, { draft: true }),
        pull(2),
        pull(7),
        pull(3, { checks: "pending" }),
      ],
      config,
    });
    expect(actions).toEqual([
      { kind: "assemble", prs: [2, 4, 7], reason: "new train" },
    ]);
    expect(
      plan({
        base: BASE,
        trains: [],
        pulls: [pull(1, { labels: [] })],
        config,
      }),
    ).toEqual([]);
  });

  test("a lone admitted pull request that contains the base tip merges directly", () => {
    const direct: Config = { ...config, direct: true };
    const up = pull(4, { containsBase: true });
    const state = { base: BASE, trains: [], pulls: [up] };
    expect(plan({ ...state, config: direct })).toEqual([
      {
        kind: "merge",
        pull: 4,
        branch: "feature/4",
        sha: up.headSha,
        base: BASE,
      },
    ]);
    // Behind the base: a train.
    expect(
      plan({
        ...state,
        pulls: [pull(4)],
        config: direct,
      }),
    ).toEqual([{ kind: "assemble", prs: [4], reason: "new train" }]);
    // Two admitted pull requests, even when both contain the base: one train.
    expect(
      plan({
        ...state,
        pulls: [up, pull(5, { containsBase: true })],
        config: direct,
      }),
    ).toEqual([{ kind: "assemble", prs: [4, 5], reason: "new train" }]);
    // Refused pull requests do not count as admitted.
    expect(
      plan({
        ...state,
        pulls: [up, pull(5, { containsBase: true, draft: true })],
        config: direct,
      }),
    ).toEqual([expect.objectContaining({ kind: "merge", pull: 4 })]);
    // Disabled, or train checks configured: a train.
    for (const off of [
      { ...direct, direct: false },
      { ...direct, trainChecks: true },
    ])
      expect(plan({ ...state, config: off })).toEqual([
        { kind: "assemble", prs: [4], reason: "new train" },
      ]);
    // An open train blocks it: the train is stepped and nothing merges directly.
    expect(
      plan({
        base: BASE,
        trains: [train(10, [1])],
        pulls: [pull(1), up],
        config: direct,
      }).map((action) => action.kind),
    ).toEqual(["wait"]);
  });

  test("lands a train only when its checks passed on the assembled head and base", () => {
    expect(
      plan({
        base: BASE,
        trains: [train(10, [1], { checks: "success" })],
        pulls: [pull(1), pull(2)],
        config,
      }),
    ).toEqual([{ kind: "land", train: 10, sha: "h".repeat(40) }]);
    expect(
      kinds(
        plan({
          base: BASE,
          trains: [train(10, [1])],
          pulls: [pull(1), pull(2)],
          config,
        }),
      ),
    ).toEqual(["wait"]);
  });

  test("closes and reassembles a train whose base or branch moved, or that lost a member", () => {
    const moved = plan({
      base: "c".repeat(40),
      trains: [train(10, [1, 2], { checks: "success" })],
      pulls: [pull(1), pull(2)],
      config,
    });
    expect(kinds(moved)).toEqual(["close", "assemble 1,2"]);
    expect(moved[0]).toMatchObject({
      reason: expect.stringContaining("base branch moved"),
    });
    const pushed = plan({
      base: BASE,
      trains: [train(10, [1], { headSha: "x".repeat(40), checks: "success" })],
      pulls: [pull(1)],
      config,
    });
    expect(kinds(pushed)).toEqual(["close", "assemble 1"]);
    expect(pushed[0]).toMatchObject({
      reason: "its branch moved after it was assembled",
    });
    const left = plan({
      base: BASE,
      trains: [train(10, [1, 2, 3], { checks: "success" })],
      pulls: [pull(1), pull(2, { labels: [] }), pull(3)],
      config,
    });
    expect(kinds(left)).toEqual(["close", "assemble 1,3"]);
    expect(left[0]).toMatchObject({
      reason: "#2 left the train: it does not carry the train label",
    });
    expect(
      kinds(plan({ base: BASE, trains: [train(10, [2])], pulls: [], config })),
    ).toEqual(["close"]);
  });

  test("after landing one train, the others go stale and are reassembled after it", () => {
    const actions = plan({
      base: BASE,
      trains: [train(12, [3]), train(11, [1, 2], { checks: "success" })],
      pulls: [pull(1), pull(2), pull(3), pull(4)],
      config,
    });
    expect(kinds(actions)).toEqual(["land", "close", "assemble 3"]);
  });

  test("a failed train re-runs its failed jobs once, then proves each half", () => {
    const failed = { checks: "failure" as const };
    expect(
      kinds(
        plan({
          base: BASE,
          trains: [train(10, [1, 2, 3], failed)],
          pulls: [pull(1), pull(2), pull(3)],
          config,
        }),
      ),
    ).toEqual(["rerun"]);
    const split = plan({
      base: BASE,
      trains: [train(10, [1, 2, 3], failed, { rerun: true })],
      pulls: [pull(1), pull(2), pull(3)],
      config,
    });
    expect(kinds(split)).toEqual(["close", "assemble 1,2", "assemble 3"]);
    expect(
      split.slice(1).map((action) => (action as { reason: string }).reason),
    ).toEqual([
      "first half of failed train #10",
      "second half of failed train #10",
    ]);
  });

  test("only a train of one that failed twice ejects its pull request", () => {
    const actions = plan({
      base: BASE,
      trains: [train(10, [7], { checks: "failure" }, { rerun: true })],
      pulls: [pull(7)],
      config,
    });
    expect(actions).toEqual([
      {
        kind: "eject",
        pull: 7,
        reason:
          "its required checks failed twice in train #10, which held only this pull request",
      },
      {
        kind: "close",
        train: 10,
        reason: "its required checks failed twice; #7 was ejected",
      },
    ]);
  });
});

describe("metadata and checks", () => {
  const meta: TrainMeta = {
    version: META_VERSION,
    prs: [1, 2],
    base: BASE,
    head: "h".repeat(40),
    rerun: false,
  };

  test("the train body carries its metadata", () => {
    const body = trainBody(meta, "new train");
    expect(body).toStartWith("Merge train (new train): #1, #2.");
    expect(readMeta(body)).toEqual(meta);
    for (const bad of [
      null,
      "no metadata",
      "<!-- kibi-merge-train {nope} -->",
      `<!-- kibi-merge-train ${JSON.stringify({ ...meta, version: "v0" })} -->`,
      `<!-- kibi-merge-train ${JSON.stringify({ ...meta, prs: ["1"] })} -->`,
      `<!-- kibi-merge-train ${JSON.stringify({ ...meta, rerun: "no" })} -->`,
    ])
      expect(readMeta(bad)).toBeNull();
  });

  test("aggregate reads the latest run of each required check", () => {
    const run = (
      id: number,
      name: string,
      status: string,
      conclusion: string | null,
    ) => ({
      id,
      name,
      status,
      conclusion,
    });
    const names = ["ci-required", "proof-required"];
    expect(aggregate([], [])).toBe("pending");
    expect(
      aggregate([run(1, "ci-required", "completed", "success")], names),
    ).toBe("pending");
    expect(
      aggregate(
        [
          run(1, "ci-required", "completed", "failure"),
          run(2, "ci-required", "completed", "success"),
          run(3, "proof-required", "completed", "success"),
          run(4, "other", "completed", "failure"),
        ],
        names,
      ),
    ).toBe("success");
    expect(
      aggregate(
        [
          run(1, "ci-required", "in_progress", null),
          run(2, "proof-required", "completed", "cancelled"),
        ],
        names,
      ),
    ).toBe("failure");
  });
});

describe("settings", () => {
  test("a check name may hold a comma when the names are one per line", () => {
    const settings = settingsFromEnv({
      MERGE_TRAIN_BASE: "develop",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "Build + Unit Tests\nSecrets, dependencies, code\n",
      MERGE_TRAIN_TRAIN_CHECKS: "slow, proof",
    });
    expect(settings.checks).toEqual([
      "Build + Unit Tests",
      "Secrets, dependencies, code",
    ]);
    // A single line is still comma separated.
    expect(settings.trainChecks).toEqual(["slow", "proof"]);
    // A single-entry block scalar (ending in a newline) keeps commas intact.
    const singleBlock = settingsFromEnv({
      MERGE_TRAIN_BASE: "develop",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "Secrets, dependencies, code\n",
    });
    expect(singleBlock.checks).toEqual(["Secrets, dependencies, code"]);
  });

  test("settingsFromEnv reads the action's configuration", () => {
    const settings = settingsFromEnv({
      MERGE_TRAIN_BASE: "develop",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "ci-required,\nproof-required",
      MERGE_TRAIN_KIBI: " kibi ",
      MERGE_TRAIN_CHECK: "make gate",
      RUNNER_TEMP: "/tmp/x",
    });
    expect(settings).toMatchObject({
      repo: "o/r",
      base: "develop",
      checks: ["ci-required", "proof-required"],
      trainChecks: [],
      direct: true,
      kibi: "kibi",
      check: "make gate",
      label: "train",
      max: 8,
      prefix: "merge-train/",
      remote: "origin",
      workDir: "/tmp/x",
      committerName: "github-actions[bot]",
    });
    const custom = settingsFromEnv({
      MERGE_TRAIN_BASE: "main",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "all",
      MERGE_TRAIN_TRAIN_CHECKS: "slow-proof\n all \n e2e",
      MERGE_TRAIN_LABEL: "ship",
      MERGE_TRAIN_MAX: "2",
      MERGE_TRAIN_DIRECT: " False ",
      MERGE_TRAIN_PREFIX: "trains/",
      MERGE_TRAIN_REMOTE: "up",
      MERGE_TRAIN_COMMITTER_NAME: "bot",
      MERGE_TRAIN_COMMITTER_EMAIL: "bot@example.com",
    });
    expect(custom).toMatchObject({
      checks: ["all"],
      trainChecks: ["slow-proof", "e2e"],
      direct: false,
      kibi: "",
      check: "",
      label: "ship",
      max: 2,
      prefix: "trains/",
      remote: "up",
      committerEmail: "bot@example.com",
    });
    expect(custom.workDir).toBe(os.tmpdir());
    for (const [env, message] of [
      [{}, "MERGE_TRAIN_BASE names the base branch"],
      [
        { MERGE_TRAIN_BASE: "d", GH_REPO: "bad" },
        "GH_REPO names the repository as owner/name",
      ],
      [
        { MERGE_TRAIN_BASE: "d", GH_REPO: "o/r" },
        "MERGE_TRAIN_CHECKS names at least one required check",
      ],
      [
        {
          MERGE_TRAIN_BASE: "d",
          GH_REPO: "o/r",
          MERGE_TRAIN_CHECKS: "c",
          MERGE_TRAIN_MAX: "0",
        },
        "MERGE_TRAIN_MAX must be a positive integer",
      ],
      [
        {
          MERGE_TRAIN_BASE: "d",
          GH_REPO: "o/r",
          MERGE_TRAIN_CHECKS: "c",
          MERGE_TRAIN_DIRECT: "maybe",
        },
        "MERGE_TRAIN_DIRECT must be true or false",
      ],
    ] as const)
      expect(() => settingsFromEnv(env)).toThrow(message);
  });
});

// --- The whole step against real git and an in-memory GitHub ----------------

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

function write(file: string, content: string, mode?: number): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  if (mode !== undefined) chmodSync(file, mode);
}

// Union merge driver for .kb/symbols.yaml; sync logs and can fail on demand.
const FAKE_KIBI = `#!/usr/bin/env node
const fs = require("node:fs");
const [cmd, ...args] = process.argv.slice(2);
if (cmd === "merge-driver") {
  const [base, ours, theirs] = args.map((f) => fs.readFileSync(f, "utf8").split("\\n").filter(Boolean));
  fs.writeFileSync(args[1], [...ours, ...theirs.filter((l) => !ours.includes(l) && !base.includes(l))].join("\\n") + "\\n");
  process.exit(0);
}
if (cmd === "sync") {
  fs.appendFileSync(process.env.FAKE_LOG, "sync " + process.env.KIBI_BRANCH + "\\n");
  if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) process.exit(4);
  if (fs.existsSync("SYNC_FAILS")) process.exit(1);
  if (fs.existsSync("SYNC_REWRITES")) fs.appendFileSync("README.md", "rewritten\\n");
  process.exit(0);
}
process.exit(3);
`;

type FakePull = {
  number: number;
  title?: string;
  draft: boolean;
  body: string | null;
  state: "open" | "closed" | "merged";
  head: { ref: string; sha: string; repo: { full_name: string } | null };
  labels: Array<{ name: string }>;
};

class World {
  readonly root = mkdtempSync(path.join(os.tmpdir(), "kibi-merge-train-"));
  readonly remote = path.join(this.root, "remote.git");
  readonly seed = path.join(this.root, "seed");
  readonly ws = path.join(this.root, "ws");
  readonly kibi = path.join(this.root, "kibi.cjs");
  readonly log = path.join(this.root, "log");
  pulls: FakePull[] = [];
  checks = new Map<
    string,
    Array<{
      id: number;
      name: string;
      status: string;
      conclusion: string | null;
    }>
  >();
  runs = new Map<
    string,
    Array<{ id: number; status?: string; conclusion: string | null }>
  >();
  calls: string[] = [];
  /** Calls made with the checks token. */
  checksCalls: string[] = [];
  comments: Array<[number, string]> = [];
  /** Workflow dispatches: the workflow file and the request body. */
  dispatches: Array<[string, Loose]> = [];
  /** What GitHub lists as comments of a pull request, oldest first. */
  thread = new Map<
    number,
    Array<{ id: number; body: string; author_association: string }>
  >();
  /** The files GitHub lists for a pull request. */
  files = new Map<
    number,
    Array<{ filename: string; additions: number; deletions: number }>
  >();
  next = 100;
  clock = 1000;

  constructor() {
    roots.push(this.root);
    git(this.root, "init", "--bare", "-q", "-b", "develop", this.remote);
    git(this.root, "clone", "-q", this.remote, this.seed);
    this.identity(this.seed);
    write(
      path.join(this.seed, ".gitattributes"),
      ".kb/symbols.yaml merge=kibi\n",
    );
    write(path.join(this.seed, ".kb", "symbols.yaml"), "- SYM-a\n");
    write(path.join(this.seed, "README.md"), "base\n");
    git(this.seed, "add", "-A");
    git(this.seed, "commit", "-q", "-m", "base");
    git(this.seed, "push", "-q", "origin", "HEAD:refs/heads/develop");
    write(this.kibi, FAKE_KIBI, 0o755);
    writeFileSync(this.log, "");
    git(this.root, "clone", "-q", "-b", "develop", this.remote, this.ws);
  }

  identity(cwd: string): void {
    git(cwd, "config", "user.email", "dev@example.com");
    git(cwd, "config", "user.name", "Dev");
  }

  commit(
    branch: string,
    files: Record<string, string>,
    message = `change ${branch}`,
  ): string {
    git(this.seed, "fetch", "-q", "origin");
    const exists =
      spawnSync(
        "git",
        ["rev-parse", "-q", "--verify", `refs/remotes/origin/${branch}`],
        { cwd: this.seed },
      ).status === 0;
    git(
      this.seed,
      "checkout",
      "-q",
      "-B",
      branch,
      `origin/${exists ? branch : "develop"}`,
    );
    for (const [file, content] of Object.entries(files))
      write(path.join(this.seed, file), content);
    git(this.seed, "add", "-A");
    git(this.seed, "commit", "-q", "-m", message);
    git(this.seed, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
    return git(this.seed, "rev-parse", "HEAD");
  }

  /** Opens a labelled pull request with passing checks. */
  open(
    number: number,
    files: Record<string, string>,
    extra: Partial<FakePull> = {},
    branch = `feature/${number}`,
  ): FakePull {
    const sha = this.commit(branch, files);
    const pr: FakePull = {
      number,
      draft: false,
      body: null,
      state: "open",
      head: { ref: branch, sha, repo: { full_name: "o/r" } },
      labels: [{ name: "train" }],
      ...extra,
    };
    this.pulls.push(pr);
    this.pass(sha);
    return pr;
  }

  /** Adds a comment to a pull request's thread. */
  say(number: number, body: string, association = "OWNER"): void {
    const thread = this.thread.get(number) ?? [];
    thread.push({ id: this.next++, body, author_association: association });
    this.thread.set(number, thread);
  }

  pass(sha: string, conclusion = "success"): void {
    this.checks.set(sha, [
      { id: this.next++, name: "ci-required", status: "completed", conclusion },
      {
        id: this.next++,
        name: "proof-required",
        status: "completed",
        conclusion: "success",
      },
    ]);
  }

  tip(branch: string): string {
    return git(this.remote, "rev-parse", `refs/heads/${branch}`);
  }

  trainPull(): FakePull {
    const found = this.pulls.find(
      (pr) => pr.head.ref.startsWith("merge-train/") && pr.state === "open",
    );
    if (!found) throw new Error("no open train");
    return found;
  }

  private find(number: number): FakePull {
    const pr = this.pulls.find((candidate) => candidate.number === number);
    if (!pr) throw new Error(`HTTP 404: no pull ${number}`);
    return pr;
  }

  gh(args: readonly string[], input?: string, as?: "checks"): string {
    const method = args[2] as string;
    const url = args[3] as string;
    const body = input === undefined ? {} : JSON.parse(input);
    this.calls.push(`${method} ${url.replace(/\?.*$/, "")}`);
    if (as === "checks")
      this.checksCalls.push(`${method} ${url.replace(/\?.*$/, "")}`);
    for (const [verb, pattern, handle] of this.routes()) {
      const match = pattern.exec(url);
      if (match && (verb === "*" || verb === method)) {
        const result = handle(match, body);
        return result === undefined ? "" : JSON.stringify(result);
      }
    }
    throw new Error(`unexpected gh ${method} ${url}`);
  }

  private routes(): Array<
    [string, RegExp, (match: RegExpExecArray, body: Loose) => unknown]
  > {
    return [
      [
        "GET",
        /^repos\/o\/r\/pulls\?/,
        () => this.pulls.filter((pr) => pr.state === "open"),
      ],
      [
        "GET",
        /^repos\/o\/r\/commits\/(\w+)\/check-runs/,
        (m) => ({ check_runs: this.checks.get(m[1] as string) ?? [] }),
      ],
      [
        "GET",
        /^repos\/o\/r\/compare\/(\w+)\.\.\.(\w+)\?per_page=1$/,
        (m) => {
          const [, base, head] = m as unknown as [string, string, string];
          const contains =
            spawnSync("git", ["merge-base", "--is-ancestor", base, head], {
              cwd: this.remote,
            }).status === 0;
          return contains
            ? {
                status: base === head ? "identical" : "ahead",
                behind_by: 0,
              }
            : { status: "diverged", behind_by: 1 };
        },
      ],
      [
        "GET",
        /^repos\/o\/r\/branches\/(.+)$/,
        (m) => ({ commit: { sha: this.tip(m[1] as string) } }),
      ],
      [
        "GET",
        /^repos\/o\/r\/issues\/(\d+)\/comments\?per_page=100&page=(\d+)$/,
        (m) =>
          (this.thread.get(Number(m[1])) ?? []).slice(
            (Number(m[2]) - 1) * 100,
            Number(m[2]) * 100,
          ),
      ],
      [
        "GET",
        /^repos\/o\/r\/pulls\/(\d+)\/files\?per_page=100&page=(\d+)$/,
        (m) =>
          (this.files.get(Number(m[1])) ?? []).slice(
            (Number(m[2]) - 1) * 100,
            Number(m[2]) * 100,
          ),
      ],
      [
        "POST",
        /^repos\/o\/r\/issues\/(\d+)\/comments$/,
        (m, body) => {
          this.comments.push([Number(m[1]), body.body]);
          this.say(Number(m[1]), body.body, "NONE");
          return {};
        },
      ],
      [
        "DELETE",
        /^repos\/o\/r\/issues\/(\d+)\/labels\/(.+)$/,
        (m) => {
          const pr = this.find(Number(m[1]));
          const before = pr.labels.length;
          const name = decodeURIComponent(m[2] as string);
          pr.labels = pr.labels.filter((label) => label.name !== name);
          if (pr.labels.length === before) throw new Error("HTTP 404: label");
        },
      ],
      [
        "DELETE",
        /^repos\/o\/r\/git\/refs\/heads\/(.+)$/,
        (m) => {
          git(this.remote, "rev-parse", "--verify", `refs/heads/${m[1]}`);
          git(this.remote, "update-ref", "-d", `refs/heads/${m[1]}`);
        },
      ],
      [
        "PUT",
        /^repos\/o\/r\/pulls\/(\d+)\/merge$/,
        (m, body) => {
          const pr = this.find(Number(m[1]));
          if (pr.head.sha !== body.sha) throw new Error("HTTP 409: head moved");
          git(this.seed, "fetch", "-q", "origin");
          git(this.seed, "checkout", "-q", "-B", "develop", "origin/develop");
          git(
            this.seed,
            "merge",
            "-q",
            "--no-ff",
            "-m",
            body.commit_title,
            `origin/${pr.head.ref}`,
          );
          git(this.seed, "push", "-q", "origin", "HEAD:refs/heads/develop");
          pr.state = "merged";
          return { merged: true };
        },
      ],
      [
        "PATCH",
        /^repos\/o\/r\/pulls\/(\d+)$/,
        (m, body) => {
          const pr = this.find(Number(m[1]));
          if (body.state === "closed") pr.state = "closed";
          if (body.body !== undefined) pr.body = body.body;
          return pr;
        },
      ],
      [
        "POST",
        /^repos\/o\/r\/pulls$/,
        (_m, body) => {
          const pr: FakePull = {
            number: this.next++,
            draft: false,
            body: body.body,
            state: "open",
            head: {
              ref: body.head,
              sha: this.tip(body.head),
              repo: { full_name: "o/r" },
            },
            labels: [],
          };
          this.pulls.push(pr);
          return pr;
        },
      ],
      [
        "GET",
        /^repos\/o\/r\/actions\/runs\?head_sha=(\w+)/,
        (m) => ({ workflow_runs: this.runs.get(m[1] as string) ?? [] }),
      ],
      [
        "POST",
        /^repos\/o\/r\/actions\/runs\/\d+\/rerun-failed-jobs$/,
        () => undefined,
      ],
      ["POST", /^repos\/o\/r\/actions\/runs\/\d+\/cancel$/, () => undefined],
      [
        "POST",
        /^repos\/o\/r\/actions\/workflows\/([^/]+)\/dispatches$/,
        (m, body) => {
          this.dispatches.push([m[1] as string, body]);
        },
      ],
    ];
  }

  runner(): Runner {
    return {
      gh: (args, input, as) => this.gh(args, input, as),
      exec: (command, args, options) =>
        processRunner.exec(command, args, {
          ...options,
          env: {
            ...options?.env,
            FAKE_LOG: this.log,
            GIT_CONFIG_NOSYSTEM: "1",
            HOME: this.root,
          },
        }),
      now: () => this.clock++,
      log: () => undefined,
    };
  }

  settings(extra: Partial<Settings> = {}): Settings {
    return {
      repo: "o/r",
      base: "develop",
      checks: ["ci-required", "proof-required"],
      trainChecks: [],
      direct: false,
      kibi: this.kibi,
      check: "test -f README.md && ! test -f CHECK_FAILS",
      label: "train",
      max: 8,
      prefix: "merge-train/",
      remote: "origin",
      workDir: this.root,
      cwd: this.ws,
      committerName: "bot",
      committerEmail: "bot@example.com",
      freezeFile: "",
      freezeLeadHours: 24,
      freezeLabel: "release-fix",
      releaseTitle: "",
      releaseFile: "",
      refreshBranch: "",
      requireReview: false,
      reviewBrief: "",
      maxLines: 0,
      maxFiles: 0,
      sizeExclude: [],
      sizeLabel: "size-override",
      reproveWorkflow: "",
      ...extra,
    };
  }

  step(extra: Partial<Settings> = {}): {
    train: MergeTrain;
    actions: Action[];
  } {
    const train = new MergeTrain(this.settings(extra), this.runner());
    return { train, actions: train.step() };
  }
}

describe("merge train step", () => {
  test("assembles a train with the merge driver, lands it when green, and develop gets the proven tree", () => {
    const w = new World();
    w.open(1, { ".kb/symbols.yaml": "- SYM-a\n- SYM-one\n", "one.txt": "1\n" });
    w.open(2, { ".kb/symbols.yaml": "- SYM-a\n- SYM-two\n", "two.txt": "2\n" });
    w.open(3, { "three.txt": "3\n" }, { draft: true });
    const develop = w.tip("develop");

    expect(kinds(w.step().actions)).toEqual(["assemble 1,2"]);
    const trainPr = w.trainPull();
    const meta = readMeta(trainPr.body) as TrainMeta;
    expect(meta).toMatchObject({
      prs: [1, 2],
      base: develop,
      head: trainPr.head.sha,
      rerun: false,
    });
    expect(git(w.remote, "show", `${trainPr.head.sha}:.kb/symbols.yaml`)).toBe(
      "- SYM-a\n- SYM-one\n- SYM-two",
    );
    expect(
      git(
        w.remote,
        "log",
        "--format=%s",
        "--first-parent",
        `${develop}..${trainPr.head.sha}`,
      ).split("\n"),
    ).toEqual([
      "Merge pull request #2 from o/r:feature/2",
      "Merge pull request #1 from o/r:feature/1",
    ]);
    expect(readFileSync(w.log, "utf8")).toBe(
      "sync feature/1\nsync feature/2\n",
    );

    // Checks still running: wait.
    expect(kinds(w.step().actions)).toEqual(["wait"]);
    w.pass(trainPr.head.sha);
    expect(kinds(w.step().actions)).toEqual(["land"]);
    expect(trainPr.state).toBe("merged");
    const merged = w.tip("develop");
    expect(git(w.remote, "rev-parse", `${merged}^{tree}`)).toBe(
      git(w.remote, "rev-parse", `${trainPr.head.sha}^{tree}`),
    );
    expect(
      spawnSync(
        "git",
        ["rev-parse", "-q", "--verify", `refs/heads/${trainPr.head.ref}`],
        { cwd: w.remote },
      ).status,
    ).not.toBe(0);
  });

  test("a lone pull request that contains the base tip merges directly, without a train", () => {
    const w = new World();
    const pr = w.open(1, { "one.txt": "1\n" });
    const before = w.tip("develop");

    const { train, actions } = w.step({ direct: true });
    expect(kinds(actions)).toEqual(["merge"]);
    expect(pr.state).toBe("merged");
    const merged = w.tip("develop");
    // A merge commit of the old tip and the head that passed, with its tree.
    expect(git(w.remote, "rev-list", "--parents", "-n1", merged)).toBe(
      `${merged} ${before} ${pr.head.sha}`,
    );
    expect(git(w.remote, "rev-parse", `${merged}^{tree}`)).toBe(
      git(w.remote, "rev-parse", `${pr.head.sha}^{tree}`),
    );
    expect(git(w.remote, "log", "-1", "--format=%s", merged)).toBe(
      "Merge pull request #1 from o/r:feature/1",
    );
    // No train branch, no train pull request, and the author's branch stays.
    expect(w.calls).not.toContain("POST repos/o/r/pulls");
    expect(w.calls.some((call) => call.startsWith("DELETE"))).toBe(false);
    expect(
      spawnSync(
        "git",
        ["rev-parse", "-q", "--verify", "refs/heads/feature/1"],
        { cwd: w.remote },
      ).status,
    ).toBe(0);
    expect(train.summary.join("\n")).toContain(
      "#1: merged directly into develop without a train",
    );
  });

  test("a train is still assembled when the pull request is behind, several are admitted, or direct merging is off", () => {
    const behind = new World();
    behind.open(1, { "one.txt": "1\n" });
    behind.commit("develop", { "moved.txt": "x\n" });
    expect(kinds(behind.step({ direct: true }).actions)).toEqual([
      "assemble 1",
    ]);

    const two = new World();
    two.open(1, { "one.txt": "1\n" });
    two.open(2, { "two.txt": "2\n" });
    expect(kinds(two.step({ direct: true }).actions)).toEqual(["assemble 1,2"]);

    const off = new World();
    off.open(1, { "one.txt": "1\n" });
    expect(kinds(off.step().actions)).toEqual(["assemble 1"]);
    expect(off.calls.some((call) => call.includes("/compare/"))).toBe(false);

    const checks = new World();
    checks.open(1, { "one.txt": "1\n" });
    expect(
      kinds(checks.step({ direct: true, trainChecks: ["slow"] }).actions),
    ).toEqual(["assemble 1"]);
  });

  test("an open train is stepped and nothing merges directly beside it", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.open(2, { "two.txt": "2\n" });
    expect(kinds(w.step().actions)).toEqual(["assemble 1,2"]);
    w.open(3, { "three.txt": "3\n" });
    expect(kinds(w.step({ direct: true }).actions)).toEqual(["wait"]);
    expect(w.pulls.find((pr) => pr.number === 3)?.state).toBe("open");
  });

  test("read compares only pull requests whose checks passed, against one base tip", () => {
    const w = new World();
    const ready = w.open(1, { "one.txt": "1\n" });
    const pending = w.open(2, { "two.txt": "2\n" });
    w.checks.delete(pending.head.sha);
    const stale = w.open(3, { "three.txt": "3\n" });
    w.commit("develop", { "moved.txt": "x\n" });
    const read = new MergeTrain(
      w.settings({ direct: true }),
      w.runner(),
    ).read();
    expect(read.base).toBe(w.tip("develop"));
    expect(
      Object.fromEntries(read.pulls.map((p) => [p.number, p.containsBase])),
    ).toEqual({ 1: false, 2: false, 3: false });
    // Two compares: the pending pull request was never compared.
    expect(w.calls.filter((call) => call.includes("/compare/")).length).toBe(2);
    expect(ready.head.sha).not.toBe(stale.head.sha);
    // Rebased onto the new tip, the head contains it.
    w.pulls = w.pulls.filter((pr) => pr.number === 1);
    git(w.seed, "fetch", "-q", "origin");
    git(w.seed, "checkout", "-q", "-B", "feature/1", "origin/develop");
    git(w.seed, "push", "-q", "-f", "origin", "HEAD:refs/heads/feature/1");
    ready.head.sha = git(w.seed, "rev-parse", "HEAD");
    w.pass(ready.head.sha);
    const after = new MergeTrain(w.settings({ direct: true }), w.runner());
    expect(after.read().pulls[0]?.containsBase).toBe(true);
  });

  test("a direct merge is left for the next run when the base moved or the head moved", () => {
    const w = new World();
    const pr = w.open(1, { "one.txt": "1\n" });
    const planned = w.tip("develop");
    const train = new MergeTrain(w.settings({ direct: true }), w.runner());
    const action: Action = {
      kind: "merge",
      pull: 1,
      branch: pr.head.ref,
      sha: pr.head.sha,
      base: planned,
    };
    // The base moved after the plan: nothing is merged, nothing fails.
    w.commit("develop", { "moved.txt": "x\n" });
    train.execute([action], []);
    expect(pr.state).toBe("open");
    expect(train.summary.join("\n")).toContain(
      "#1: not merged, develop moved to",
    );
    expect(w.calls.some((call) => call.startsWith("PUT"))).toBe(false);
    // The head moved after the plan: GitHub refuses and the run fails loudly.
    const fresh = new MergeTrain(w.settings({ direct: true }), w.runner());
    expect(() =>
      fresh.execute(
        [{ ...action, base: w.tip("develop"), sha: "0".repeat(40) }],
        [],
      ),
    ).toThrow("head moved");
    expect(pr.state).toBe("open");
  });

  test("ejects a pull request that conflicts or fails the check while assembling, and keeps the rest", () => {
    const w = new World();
    w.open(1, { "README.md": "one\n" });
    w.open(2, { "README.md": "two\n" });
    w.open(3, { CHECK_FAILS: "x\n" });
    w.open(4, { SYNC_REWRITES: "x\n" });
    w.open(5, { "five.txt": "5\n" });
    expect(kinds(w.step().actions)).toEqual(["assemble 1,2,3,4,5"]);
    expect(readMeta(w.trainPull().body)?.prs).toEqual([1, 5]);
    const ejected = new Map(w.comments);
    expect(ejected.get(2)).toContain(
      "it conflicts with develop or an earlier pull request in the train (README.md)",
    );
    expect(ejected.get(3)).toContain(
      "the check failed after merging it into the train",
    );
    expect(ejected.get(4)).toContain(
      "kibi sync changed tracked files after merging it into the train",
    );
    for (const pr of [2, 3, 4])
      expect(w.pulls.find((p) => p.number === pr)?.labels).toEqual([]);
  });

  test("kibi sync and the check in the merged tree run without the train's tokens", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    const saved = {
      GH_TOKEN: process.env.GH_TOKEN,
      GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    };
    process.env.GH_TOKEN = "merge-token";
    process.env.GITHUB_TOKEN = "workflow-token";
    try {
      // The fake sync fails when it sees either token, which would eject.
      expect(
        kinds(w.step({ check: 'test -z "$GH_TOKEN$GITHUB_TOKEN"' }).actions),
      ).toEqual(["assemble 1"]);
      expect(readMeta(w.trainPull().body)).toMatchObject({ prs: [1] });
    } finally {
      for (const [name, value] of Object.entries(saved))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
    expect(VERIFY_UNSET_ENV).toContain("ACTIONS_ID_TOKEN_REQUEST_TOKEN");
    expect(VERIFY_UNSET_ENV).toContain("MERGE_TRAIN_CHECKS_TOKEN");
  });

  test("check runs are read with the checks token, and nothing else is", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.step();
    expect(w.checksCalls.length).toBeGreaterThan(0);
    expect(w.checksCalls.every((call) => /\/check-runs$/.test(call))).toBe(
      true,
    );
    expect(w.calls.filter((call) => /\/check-runs$/.test(call)).length).toBe(
      w.checksCalls.length,
    );
  });

  test("a failing sync ejects, and nothing is opened when no pull request merged", () => {
    const w = new World();
    w.open(1, { SYNC_FAILS: "x\n" });
    const { train, actions } = w.step();
    expect(kinds(actions)).toEqual(["assemble 1"]);
    expect(
      w.pulls.filter((pr) => pr.head.ref.startsWith("merge-train/")),
    ).toEqual([]);
    expect(train.summary).toContain(
      "no train assembled for new train: no pull request merged",
    );
    expect(w.comments[0]?.[1]).toContain(
      "kibi sync failed after merging it into the train",
    );
  });

  test("without kibi or a check it only merges", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.step({ kibi: "", check: "" });
    expect(readMeta(w.trainPull().body)?.prs).toEqual([1]);
    expect(readFileSync(w.log, "utf8")).toBe("");
  });

  test("a failed train re-runs failed jobs once, then splits, then ejects only a lone failing pull request", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.open(2, { "two.txt": "2\n" });
    w.step();
    const first = w.trainPull();
    w.pass(first.head.sha, "failure");
    w.runs.set(first.head.sha, [
      { id: 7, conclusion: "failure" },
      { id: 8, conclusion: "success" },
    ]);
    expect(kinds(w.step().actions)).toEqual(["rerun"]);
    expect(w.calls).toContain(
      "POST repos/o/r/actions/runs/7/rerun-failed-jobs",
    );
    expect(w.calls).not.toContain(
      "POST repos/o/r/actions/runs/8/rerun-failed-jobs",
    );
    expect(readMeta(first.body)?.rerun).toBe(true);

    expect(kinds(w.step().actions)).toEqual([
      "close",
      "assemble 1",
      "assemble 2",
    ]);
    expect(first.state).toBe("closed");
    const halves = w.pulls.filter(
      (pr) => pr.head.ref.startsWith("merge-train/") && pr.state === "open",
    );
    expect(halves.map((pr) => readMeta(pr.body)?.prs)).toEqual([[1], [2]]);
    const [one, two] = halves as [FakePull, FakePull];

    // #1 alone passes and lands, so #2's half is stale and is proven again
    // on the new develop; there it fails twice and only then is ejected.
    w.pass(two.head.sha, "failure");
    w.pass(one.head.sha);
    expect(kinds(w.step().actions)).toEqual(["land", "close", "assemble 2"]);
    expect(two.state).toBe("closed");
    const alone = w.trainPull();
    expect(readMeta(alone.body)).toMatchObject({
      prs: [2],
      base: w.tip("develop"),
    });
    w.pass(alone.head.sha, "failure");
    expect(kinds(w.step().actions)).toEqual(["rerun"]);
    expect(kinds(w.step().actions)).toEqual(["eject", "close"]);
    expect(alone.state).toBe("closed");
    expect(w.comments.find(([pr]) => pr === 2)?.[1]).toContain("failed twice");
    expect(w.pulls.find((pr) => pr.number === 2)?.labels).toEqual([]);
  });

  test("train checks: a pull request boards without them, and a train lands only once they passed on its head", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    const slow = { trainChecks: ["slow-proof"] };
    expect(kinds(w.step(slow).actions)).toEqual(["assemble 1"]);
    const first = w.trainPull();

    // The pull request's checks passed on the train head, but the slow proof
    // has not reported yet: wait, never land.
    w.pass(first.head.sha);
    expect(kinds(w.step(slow).actions)).toEqual(["wait"]);
    const report = (sha: string, conclusion: string) =>
      w.checks.set(sha, [
        ...(w.checks.get(sha) ?? []),
        { id: w.next++, name: "slow-proof", status: "completed", conclusion },
      ]);

    // A failed slow proof fails the train like any required check.
    report(first.head.sha, "failure");
    expect(kinds(w.step(slow).actions)).toEqual(["rerun"]);
    report(first.head.sha, "success");
    expect(kinds(w.step(slow).actions)).toEqual(["land"]);
    expect(first.state).toBe("merged");
  });

  test("a train goes stale when develop moves and is reassembled on the new tip", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.step();
    const stale = w.trainPull();
    w.commit("develop", { "other.txt": "x\n" });
    w.pass(stale.head.sha);
    expect(kinds(w.step().actions)).toEqual(["close", "assemble 1"]);
    expect(stale.state).toBe("closed");
    expect(readMeta(w.trainPull().body)?.base).toBe(w.tip("develop"));
  });

  test("main runs one step, writes the summary and reports errors", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    const summary = path.join(w.root, "summary.md");
    const logs: string[] = [];
    const runner = { ...w.runner(), log: (line: string) => logs.push(line) };
    const previous = process.cwd();
    process.chdir(w.ws);
    try {
      const env = {
        MERGE_TRAIN_BASE: "develop",
        GH_REPO: "o/r",
        MERGE_TRAIN_CHECKS: "ci-required,proof-required",
        MERGE_TRAIN_KIBI: w.kibi,
        MERGE_TRAIN_DIRECT: "false",
        GITHUB_STEP_SUMMARY: summary,
        RUNNER_TEMP: w.root,
      };
      expect(main(env, runner)).toBe(0);
      expect(readFileSync(summary, "utf8")).toContain(
        "### Merge train into `develop`",
      );
      expect(main({ ...env, GH_REPO: "o/missing" }, runner)).toBe(1);
      expect(logs.at(-1)).toContain(
        "::error::unexpected gh GET repos/o/missing/pulls",
      );
      expect(main({}, runner)).toBe(2);
      w.trainPull().state = "closed";
      for (const pr of w.pulls) pr.labels = [];
      logs.length = 0;
      expect(main({ ...env, GITHUB_STEP_SUMMARY: "" }, runner)).toBe(0);
      expect(logs).toEqual([
        "nothing to do: no open train and no admitted pull request",
      ]);
    } finally {
      process.chdir(previous);
    }
  });

  test("edge cases: a branch already gone, a label already removed, a closed pull request, a git failure", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.step();
    const stale = w.trainPull();
    git(w.remote, "update-ref", "-d", `refs/heads/${stale.head.ref}`);
    w.commit("develop", { "other.txt": "x\n" });
    expect(kinds(w.step().actions)).toEqual(["close", "assemble 1"]);
    expect(stale.state).toBe("closed");

    const train = new MergeTrain(w.settings(), w.runner());
    train.eject(1, "first");
    train.eject(1, "again");
    expect(w.comments.filter(([pr]) => pr === 1)).toHaveLength(2);
    expect(train.assemble([999], "gone")).toBeNull();
    expect(train.summary).toContain("#999: skipped, no longer open");
    expect(() => w.step({ remote: "nope" })).toThrow(
      "git fetch --quiet --no-tags nope",
    );
  });

  test("the process runner reports gh failures and runs commands", () => {
    expect(() => processRunner.gh(["--definitely-not-a-flag"])).toThrow(
      "gh --definitely-not-a-flag failed",
    );
    expect(processRunner.gh(["--version"])).toContain("gh version");
    processRunner.log("merge train runner log line");
    expect(
      processRunner.exec("sh", ["-c", "echo $X"], { env: { X: "ok" } }),
    ).toEqual({ status: 0, stdout: "ok\n", stderr: "" });
    // An undefined value removes the name from the environment.
    process.env.MERGE_TRAIN_TEST_SECRET = "leak";
    try {
      expect(
        processRunner.exec(
          "sh",
          ["-c", "echo ${MERGE_TRAIN_TEST_SECRET:-gone}"],
          {
            env: { MERGE_TRAIN_TEST_SECRET: undefined },
          },
        ).stdout,
      ).toBe("gone\n");
    } finally {
      Reflect.deleteProperty(process.env, "MERGE_TRAIN_TEST_SECRET");
    }
    expect(processRunner.exec("/nonexistent/command", []).status).toBe(1);
    // Check runs go out with the checks token; everything else with GH_TOKEN.
    const bin = mkdtempSync(path.join(os.tmpdir(), "merge-train-gh-"));
    writeFileSync(path.join(bin, "gh"), '#!/bin/sh\necho "$GH_TOKEN"\n');
    chmodSync(path.join(bin, "gh"), 0o755);
    const saved = {
      PATH: process.env.PATH,
      GH_TOKEN: process.env.GH_TOKEN,
      MERGE_TRAIN_CHECKS_TOKEN: process.env.MERGE_TRAIN_CHECKS_TOKEN,
    };
    process.env.PATH = `${bin}${path.delimiter}${saved.PATH}`;
    process.env.GH_TOKEN = "merge-token";
    try {
      process.env.MERGE_TRAIN_CHECKS_TOKEN = "";
      expect(processRunner.gh(["api"], undefined, "checks")).toBe(
        "merge-token\n",
      );
      process.env.MERGE_TRAIN_CHECKS_TOKEN = "workflow-token";
      expect(processRunner.gh(["api"], undefined, "checks")).toBe(
        "workflow-token\n",
      );
      expect(processRunner.gh(["api"])).toBe("merge-token\n");
    } finally {
      for (const [name, value] of Object.entries(saved))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      rmSync(bin, { recursive: true, force: true });
    }
    expect(processRunner.now()).toBeGreaterThan(0);
  });
});

// --- Boarding rules: freeze, review, size ------------------------------------

describe("boarding rules as data", () => {
  const T = (iso: string) => Date.parse(iso);
  const window = parseFreeze(
    '{"freezeAt":"2026-12-20T12:00:00Z","until":"2026-12-22T12:00:00Z"}',
  );

  test("a freeze announcement is two ISO times, and anything else is invalid", () => {
    expect(parseFreeze(null)).toEqual({ kind: "none" });
    expect(window).toEqual({
      kind: "window",
      window: {
        freezeAt: T("2026-12-20T12:00:00Z"),
        until: T("2026-12-22T12:00:00Z"),
      },
    });
    for (const [text, why] of [
      ["{nope", "it is not JSON"],
      ["null", 'it needs "freezeAt" and "until" as ISO 8601 times'],
      ["[]", 'it needs "freezeAt" and "until" as ISO 8601 times'],
      [
        '{"freezeAt":"2026-12-20T12:00:00Z"}',
        'it needs "freezeAt" and "until" as ISO 8601 times',
      ],
      [
        '{"freezeAt":"soon","until":"2026-12-22T12:00:00Z"}',
        'it needs "freezeAt" and "until" as ISO 8601 times',
      ],
      [
        '{"freezeAt":5,"until":"2026-12-22T12:00:00Z"}',
        'it needs "freezeAt" and "until" as ISO 8601 times',
      ],
      [
        '{"freezeAt":"2026-12-22T12:00:00Z","until":"2026-12-20T12:00:00Z"}',
        '"until" must be after "freezeAt"',
      ],
      [
        '{"freezeAt":"2026-12-22T12:00:00Z","until":"2026-12-22T12:00:00Z"}',
        '"until" must be after "freezeAt"',
      ],
    ] as const)
      expect(parseFreeze(text)).toEqual({ kind: "invalid", why });
  });

  test("the freeze holds feature pull requests from the lead time before it until it ends", () => {
    const at = (iso: string) => freezeHold(window, T(iso), 24, "release-fix");
    expect(at("2026-12-19T11:59:59Z")).toBeNull();
    for (const iso of [
      "2026-12-19T12:00:00Z",
      "2026-12-20T12:00:00Z",
      "2026-12-22T11:59:59Z",
    ])
      expect(at(iso)).toEqual({
        key: "freeze:2026-12-20T12:00:00.000Z:2026-12-22T12:00:00.000Z",
        reasons: [
          "A release freeze runs from 2026-12-20T12:00:00.000Z to 2026-12-22T12:00:00.000Z, and feature pull requests stop boarding 24 h before it, from 2026-12-19T12:00:00.000Z. This pull request can board after 2026-12-22T12:00:00.000Z. A pull request labelled `release-fix` (release work) is not held.",
        ],
      });
    expect(at("2026-12-22T12:00:00Z")).toBeNull();
    expect(
      freezeHold({ kind: "none" }, T("2026-12-21T00:00:00Z"), 24, "x"),
    ).toBeNull();
    expect(
      freezeHold(
        {
          kind: "window",
          window:
            window.kind === "window"
              ? window.window
              : { freezeAt: 0, until: 1 },
        },
        T("2026-12-19T00:00:00Z"),
        0,
        "x",
      ),
    ).toBeNull();
    expect(
      freezeHold(
        { kind: "invalid", why: "it is not JSON" },
        0,
        24,
        "release-fix",
      ),
    ).toEqual({
      key: "freeze:invalid",
      reasons: [
        "The release freeze file cannot be read (it is not JSON), so feature pull requests do not board until it is fixed. A pull request labelled `release-fix` (release work) is not held.",
      ],
    });
  });

  test("a review is a comment whose first line names the verdict and a head of at least twelve hex digits", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    expect(parseReview(`Kibi review: pass ${sha}\nNo findings.`)).toEqual({
      verdict: "pass",
      sha,
    });
    expect(parseReview("Kibi review: changes 0123456789ab")).toEqual({
      verdict: "changes",
      sha: "0123456789ab",
    });
    expect(
      parseReview("Kibi review: changes 0123456789ab (two findings)"),
    ).toEqual({ verdict: "changes", sha: "0123456789ab" });
    for (const body of [
      "",
      "kibi review: pass 0123456789ab",
      "Kibi review: approve 0123456789ab",
      "Kibi review: pass 0123456789a",
      "Kibi review: pass 0123456789abg",
      "Kibi review: pass 0123456789ABCDEF",
      `Looks good.\nKibi review: pass ${sha}`,
      ` Kibi review: pass ${sha}`,
      `Kibi review: pass ${sha}0`,
    ])
      expect(parseReview(body)).toBeNull();
  });

  test("the review hold says what to post and names the brief when there is one", () => {
    const head = "a".repeat(40);
    expect(reviewHold(head, "pass", "docs/brief.md")).toBeNull();
    const none = reviewHold(head, null, "docs/brief.md");
    expect(none?.key).toBe("review:none:aaaaaaaaaaaa");
    expect(none?.reasons[0]).toContain(`Kibi review: pass ${head}`);
    expect(none?.reasons[0]).toContain(
      "Follow the reviewer brief in docs/brief.md.",
    );
    const changes = reviewHold(head, "changes", "");
    expect(changes?.key).toBe("review:changes:aaaaaaaaaaaa");
    expect(changes?.reasons[0]).toContain("asks for changes");
    expect(changes?.reasons[0]).not.toContain("reviewer brief");
  });

  test("globs cross directories with ** and stay inside one with * and ?", () => {
    const hit = (glob: string, file: string) => globToRegExp(glob).test(file);
    expect(hit(".kb/**", ".kb/tests/TEST-a.md")).toBe(true);
    expect(hit(".kb/**", "x.kb/a")).toBe(false);
    expect(hit("**/hook-runner.mjs", "hook-runner.mjs")).toBe(true);
    expect(hit("**/hook-runner.mjs", "packages/a/bin/hook-runner.mjs")).toBe(
      true,
    );
    expect(hit("**/hook-runner.mjs", "packages/a/hook-runner.mjsx")).toBe(
      false,
    );
    expect(
      hit("packages/*/skills/**", "packages/claude/skills/a/SKILL.md"),
    ).toBe(true);
    expect(hit("packages/*/skills/**", "packages/a/b/skills/x")).toBe(false);
    expect(hit("bun.lock", "bun.lock")).toBe(true);
    expect(hit("bun.lock", "bunxlock")).toBe(false);
    expect(hit("a?c", "abc")).toBe(true);
    expect(hit("a?c", "a/c")).toBe(false);
    expect(hit("a+(b).c", "a+(b).c")).toBe(true);
  });

  test("size counts changed lines and files outside the excluded paths", () => {
    const file = (
      filename: string,
      additions: number,
      deletions = 0,
    ): ChangedFile => ({ filename, additions, deletions });
    const exclude = [".kb/**", "bun.lock"].map(globToRegExp);
    const size = sizeOf(
      [
        file("a.ts", 10, 2),
        file(".kb/x.md", 900),
        file("bun.lock", 500),
        file("b.ts", 1),
      ],
      exclude,
    );
    expect(size).toEqual({ lines: 13, files: 2 });
    expect(sizeOf([], exclude)).toEqual({ lines: 0, files: 0 });
    expect(sizeHold(size, 13, 2, "size-override")).toBeNull();
    expect(sizeHold(size, 0, 0, "size-override")).toBeNull();
    expect(sizeHold(size, 12, 0, "size-override")).toEqual({
      key: "size:13:2",
      reasons: [
        "It changes 13 changed lines (the limit is 12), not counting generated or mechanical files (the size-exclude paths). Split it into smaller pull requests, or add the `size-override` label if it cannot be split.",
      ],
    });
    expect(sizeHold(size, 12, 1, "size-override")?.reasons[0]).toContain(
      "13 changed lines (the limit is 12) and 2 changed files (the limit is 1)",
    );
    expect(sizeHold(size, 0, 1, "size-override")?.reasons[0]).toContain(
      "It changes 2 changed files (the limit is 1),",
    );
  });

  test("a hold note carries its key, and is recognised by it", () => {
    const hold: Hold = { key: "size:1:1", reasons: ["too big", "too late"] };
    const body = holdBody(hold, "train");
    expect(body).toContain("- too big\n- too late");
    expect(body).toContain("keeps the `train` label and boards by itself");
    expect(isHoldNote(body, hold)).toBe(true);
    expect(isHoldNote(body, { ...hold, key: "size:1:2" })).toBe(false);
    expect(isHoldNote("unrelated", hold)).toBe(false);
  });

  test("a held pull request is refused with its reasons, and leaves a train it was in", () => {
    const held = pull(1, {
      hold: { key: "k", reasons: ["first.", "second."] },
    });
    expect(refusal(held, config)).toBe("first. second.");
    expect(
      refusal(pull(1, { checks: "pending", hold: held.hold }), config),
    ).toBe("its required checks have not all passed on its current head");
    const actions = plan({
      base: BASE,
      trains: [train(10, [1, 2])],
      pulls: [held, pull(2)],
      config,
    });
    expect(actions).toEqual([
      { kind: "close", train: 10, reason: "#1 left the train: first. second." },
      { kind: "assemble", prs: [2], reason: "the rest of train #10" },
    ]);
  });

  test("the rules are off by default and read from the action's environment", () => {
    const base = {
      MERGE_TRAIN_BASE: "d",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "c",
    };
    expect(settingsFromEnv(base)).toMatchObject({
      freezeFile: "",
      freezeLeadHours: 24,
      freezeLabel: "release-fix",
      releaseTitle: "",
      releaseFile: "",
      refreshBranch: "",
      requireReview: false,
      reviewBrief: "",
      maxLines: 0,
      maxFiles: 0,
      sizeExclude: [],
      sizeLabel: "size-override",
    });
    expect(
      settingsFromEnv({
        ...base,
        MERGE_TRAIN_FREEZE_FILE: " .github/freeze.json ",
        MERGE_TRAIN_FREEZE_LEAD_HOURS: "12",
        MERGE_TRAIN_FREEZE_LABEL: "urgent",
        MERGE_TRAIN_RELEASE_TITLE: "chore(release): ",
        MERGE_TRAIN_RELEASE_FILE: "release.json",
        MERGE_TRAIN_REFRESH_BRANCH: "receipts/",
        MERGE_TRAIN_REQUIRE_REVIEW: "TRUE",
        MERGE_TRAIN_REVIEW_BRIEF: "docs/brief.md",
        MERGE_TRAIN_MAX_LINES: "100",
        MERGE_TRAIN_MAX_FILES: "7",
        MERGE_TRAIN_SIZE_EXCLUDE: "\n .kb/** \n\nbun.lock, x\n",
        MERGE_TRAIN_SIZE_LABEL: "big",
      }),
    ).toMatchObject({
      freezeFile: ".github/freeze.json",
      freezeLeadHours: 12,
      freezeLabel: "urgent",
      releaseTitle: "chore(release):",
      releaseFile: "release.json",
      refreshBranch: "receipts/",
      requireReview: true,
      reviewBrief: "docs/brief.md",
      maxLines: 100,
      maxFiles: 7,
      sizeExclude: [".kb/**", "bun.lock, x"],
      sizeLabel: "big",
    });
    expect(
      settingsFromEnv({ ...base, MERGE_TRAIN_FREEZE_LEAD_HOURS: "0" })
        .freezeLeadHours,
    ).toBe(0);
    for (const [env, message] of [
      [
        { MERGE_TRAIN_FREEZE_LEAD_HOURS: "-1" },
        "MERGE_TRAIN_FREEZE_LEAD_HOURS must be zero or a positive integer",
      ],
      [
        { MERGE_TRAIN_MAX_LINES: "many" },
        "MERGE_TRAIN_MAX_LINES must be zero or a positive integer",
      ],
      [
        { MERGE_TRAIN_MAX_FILES: "1.5" },
        "MERGE_TRAIN_MAX_FILES must be zero or a positive integer",
      ],
      [
        { MERGE_TRAIN_REQUIRE_REVIEW: "maybe" },
        "MERGE_TRAIN_REQUIRE_REVIEW must be true or false",
      ],
    ] as const)
      expect(() => settingsFromEnv({ ...base, ...env })).toThrow(message);
  });
});

describe("boarding rules in a step", () => {
  const FREEZE_AT = Date.parse("2026-12-20T12:00:00Z");
  const UNTIL = Date.parse("2026-12-22T12:00:00Z");
  const FREEZE = ".github/release-freeze.json";
  const announce = (w: World, text?: string) =>
    w.commit("develop", {
      [FREEZE]:
        text ??
        JSON.stringify({
          freezeAt: new Date(FREEZE_AT).toISOString(),
          until: new Date(UNTIL).toISOString(),
        }),
    });
  const freezing = { freezeFile: FREEZE };

  test("feature pull requests wait out the freeze, are told once when they can board, and release work boards", () => {
    const w = new World();
    announce(w);
    w.open(1, { "one.txt": "1\n" });
    w.open(
      2,
      { "two.txt": "2\n" },
      { labels: [{ name: "train" }, { name: "release-fix" }] },
    );
    w.open(
      3,
      { "three.txt": "3\n" },
      { title: "chore(release): version packages for 2026.12.3" },
    );
    w.files.set(3, [
      { filename: "packages/core/release.json", additions: 1, deletions: 1 },
    ]);
    w.open(4, { "four.txt": "4\n" }, { title: "chore(release): sneaky" });
    w.files.set(4, [{ filename: "four.txt", additions: 1, deletions: 0 }]);
    w.open(5, { ".kb/tests/TEST-a.md": "r\n" }, {}, "receipt-refresh/5");
    w.files.set(5, [
      { filename: ".kb/tests/TEST-a.md", additions: 3, deletions: 3 },
    ]);
    w.open(6, { "six.txt": "6\n" }, {}, "receipt-refresh/6");
    w.files.set(6, [{ filename: "six.txt", additions: 1, deletions: 0 }]);
    const rules = {
      ...freezing,
      releaseTitle: "chore(release): version packages for ",
      releaseFile: "packages/core/release.json",
      refreshBranch: "receipt-refresh/",
    };

    w.clock = FREEZE_AT - 24 * 3_600_000 - 1000;
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1,2,3,4,5,6"]);
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";

    w.clock = FREEZE_AT - 3_600_000;
    const held = w.step(rules);
    expect(kinds(held.actions)).toEqual(["assemble 2,3,5"]);
    expect(w.comments.map(([n]) => n)).toEqual([1, 4, 6]);
    expect(w.comments[0]?.[1]).toContain(
      "can board after 2026-12-22T12:00:00.000Z",
    );
    expect(w.comments[0]?.[1]).toContain("<!-- kibi-merge-train-hold freeze:");
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";

    // The next run says nothing more to a pull request it already told.
    w.step(rules);
    expect(w.comments.map(([n]) => n)).toEqual([1, 4, 6]);

    // The freeze ends and everything boards.
    w.clock = UNTIL;
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1,2,3,4,5,6"]);
  });

  test("no freeze file, or a rule left unset, holds nothing; an unreadable file holds feature pull requests", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.clock = FREEZE_AT;
    expect(kinds(w.step(freezing).actions)).toEqual(["assemble 1"]);
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";
    announce(w);
    expect(kinds(w.step({}).actions)).toEqual(["assemble 1"]);
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";
    announce(w, "{ not json");
    w.open(
      2,
      { "two.txt": "2\n" },
      { labels: [{ name: "train" }, { name: "release-fix" }] },
    );
    const bad = w.step(freezing);
    expect(kinds(bad.actions)).toEqual(["assemble 2"]);
    expect(w.comments[0]?.[1]).toContain("cannot be read (it is not JSON)");
  });

  test("a pull request in an open train leaves it when the freeze begins", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.open(2, { "two.txt": "2\n" });
    expect(kinds(w.step({}).actions)).toEqual(["assemble 1,2"]);
    announce(w);
    w.clock = FREEZE_AT;
    expect(kinds(w.step(freezing).actions)).toEqual(["close"]);
    expect(
      w.comments.some(([, body]) =>
        body.includes("#1 left the train: A release freeze runs from"),
      ),
    ).toBe(true);
  });

  const sha = (pr: FakePull) => pr.head.sha;
  const review = (
    w: World,
    pr: FakePull,
    verdict = "pass",
    association = "OWNER",
    at = sha(pr),
  ) =>
    w.say(
      pr.number,
      `Kibi review: ${verdict} ${at}\nChecked against the last release.`,
      association,
    );
  const closeTrains = (w: World) => {
    for (const pr of w.pulls.filter((p) =>
      p.head.ref.startsWith("merge-train/"),
    ))
      pr.state = "closed";
  };

  test("a pull request boards only with a pass review of its head from a repository member", () => {
    const w = new World();
    const one = w.open(1, { "one.txt": "1\n" });
    const rules = {
      requireReview: true,
      reviewBrief: "docs/reviewer-brief.md",
    };

    expect(w.step(rules).actions).toEqual([]);
    expect(w.comments).toHaveLength(1);
    expect(w.comments[0]?.[1]).toContain(`Kibi review: pass ${sha(one)}`);
    expect(w.comments[0]?.[1]).toContain("docs/reviewer-brief.md");
    w.step(rules);
    expect(w.comments).toHaveLength(1);

    // A stranger's comment, a review of another commit, and a comment that
    // is not a review leave it held.
    review(w, one, "pass", "NONE");
    review(w, one, "pass", "CONTRIBUTOR");
    w.say(1, "Kibi review: pass deadbeefdeadbeef", "OWNER");
    w.say(1, "LGTM", "OWNER");
    w.thread.get(1)?.push({
      id: w.next++,
      body: null as unknown as string,
      author_association: "OWNER",
    });
    expect(w.step(rules).actions).toEqual([]);

    review(w, one, "pass", "MEMBER", sha(one).slice(0, 12));
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1"]);
  });

  test("the newest review of a current head decides: changes holds, and a later pass boards", () => {
    const w = new World();
    const one = w.open(1, { "one.txt": "1\n" });
    const rules = { requireReview: true };
    review(w, one, "pass");
    review(w, one, "changes", "COLLABORATOR");
    expect(w.step(rules).actions).toEqual([]);
    expect(w.comments[0]?.[1]).toContain("asks for changes");
    review(w, one, "pass");
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1"]);
  });

  test("a review of an earlier head holds only through merges of the base and receipt refreshes", () => {
    const w = new World();
    const one = w.open(1, { "one.txt": "1\n" });
    const rules = { requireReview: true };
    const reviewed = sha(one);
    review(w, one, "pass");

    const push = (pr: FakePull, edit: () => void) => {
      git(w.seed, "fetch", "-q", "origin");
      git(w.seed, "checkout", "-q", "-B", pr.head.ref, `origin/${pr.head.ref}`);
      edit();
      git(w.seed, "push", "-q", "origin", `HEAD:refs/heads/${pr.head.ref}`);
      pr.head.sha = git(w.seed, "rev-parse", "HEAD");
      w.pass(pr.head.sha);
    };
    const attempt = () => {
      const { actions } = w.step(rules);
      closeTrains(w);
      return kinds(actions);
    };

    // A merge of the base branch.
    w.commit("develop", { "base.txt": "b\n" });
    push(one, () =>
      git(
        w.seed,
        "merge",
        "-q",
        "--no-ff",
        "-m",
        "Merge develop",
        "origin/develop",
      ),
    );
    expect(attempt()).toEqual(["assemble 1"]);

    // A receipt refresh on top of it.
    push(one, () => {
      write(path.join(w.seed, ".kb", "tests", "TEST-a.md"), "receipt\n");
      git(w.seed, "add", "-A");
      git(w.seed, "commit", "-q", "-m", "receipts");
    });
    expect(attempt()).toEqual(["assemble 1"]);

    // A change to code is not covered by the review.
    push(one, () => {
      write(path.join(w.seed, "one.txt"), "changed\n");
      git(w.seed, "add", "-A");
      git(w.seed, "commit", "-q", "-m", "more");
    });
    expect(attempt()).toEqual([]);

    // Nor is a branch merged in that is not the base.
    const other = w.open(2, { "other.txt": "o\n" });
    review(w, other, "pass");
    review(w, one, "pass");
    expect(attempt()).toEqual(["assemble 1,2"]);
    w.commit("feature/side", { "side.txt": "s\n" });
    push(other, () =>
      git(
        w.seed,
        "merge",
        "-q",
        "--no-ff",
        "-m",
        "Merge side",
        "origin/feature/side",
      ),
    );
    expect(attempt()).toEqual(["assemble 1"]);

    // A review of a commit that is not in the head's history does not count.
    const stray = w.commit("feature/stray", { "stray.txt": "s\n" });
    review(w, other, "pass", "OWNER", stray);
    push(other, () => {
      write(path.join(w.seed, "other.txt"), "again\n");
      git(w.seed, "add", "-A");
      git(w.seed, "commit", "-q", "-m", "again");
    });
    review(w, other, "pass", "OWNER", reviewed);
    expect(attempt()).toEqual(["assemble 1"]);
  });

  test("a receipt refresh needs no review, and finds its way past every rule", () => {
    const w = new World();
    w.open(1, { ".kb/tests/TEST-a.md": "r\n" }, {}, "receipt-refresh/1");
    w.files.set(1, [
      { filename: ".kb/tests/TEST-a.md", additions: 400, deletions: 400 },
    ]);
    announce(w);
    w.clock = FREEZE_AT;
    const rules = {
      ...freezing,
      requireReview: true,
      maxLines: 10,
      refreshBranch: "receipt-refresh/",
    };
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1"]);
  });

  test("a pull request over the size limit waits for a split or the override label", () => {
    const w = new World();
    const file = (filename: string, additions: number, deletions = 0) => ({
      filename,
      additions,
      deletions,
    });
    w.open(1, { "one.txt": "1\n" });
    w.files.set(1, [
      file("src/a.ts", 80, 30),
      file(".kb/x.md", 5000),
      file("bun.lock", 900),
    ]);
    w.open(2, { "two.txt": "2\n" });
    w.files.set(2, [file("src/b.ts", 70, 41)]);
    w.open(3, { "three.txt": "3\n" });
    w.files.set(3, [file("a", 1), file("b", 1), file("c", 1), file("d", 1)]);
    w.open(
      4,
      { "four.txt": "4\n" },
      { labels: [{ name: "train" }, { name: "size-override" }] },
    );
    w.files.set(4, [file("src/c.ts", 9000)]);
    w.open(
      5,
      { "five.txt": "5\n" },
      { title: "chore(release): version packages for 2026.12.3" },
    );
    w.files.set(5, [file("packages/core/release.json", 9000)]);
    const rules = {
      maxLines: 110,
      maxFiles: 3,
      sizeExclude: [".kb/**", "bun.lock"],
      releaseTitle: "chore(release): version packages for ",
      releaseFile: "packages/core/release.json",
    };
    expect(kinds(w.step(rules).actions)).toEqual(["assemble 1,4,5"]);
    expect(w.comments.map(([n]) => n)).toEqual([2, 3]);
    expect(w.comments[0]?.[1]).toContain(
      "It changes 111 changed lines (the limit is 110)",
    );
    expect(w.comments[1]?.[1]).toContain(
      "It changes 4 changed files (the limit is 3)",
    );
    expect(w.comments[1]?.[1]).toContain("`size-override` label");
  });

  test("a pull request's files and comments are read only when a rule needs them, and in pages", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    const two = w.open(2, { "two.txt": "2\n" });
    w.checks.set(two.head.sha, []);
    expect(kinds(w.step({}).actions)).toEqual(["assemble 1"]);
    expect(
      w.calls.some(
        (call) => /\/files$|\/comments$/.test(call) && call.startsWith("GET"),
      ),
    ).toBe(false);
    closeTrains(w);

    w.files.set(
      1,
      Array.from({ length: 101 }, (_, index) => ({
        filename: `f${index}`,
        additions: 1,
        deletions: 0,
      })),
    );
    w.step({ maxFiles: 1000 });
    expect(
      w.calls.filter((call) => call === "GET repos/o/r/pulls/1/files"),
    ).toHaveLength(2);
    // Only a pull request whose checks passed is looked at.
    expect(w.calls).not.toContain("GET repos/o/r/pulls/2/files");

    const long = new World();
    const pr = long.open(1, { "one.txt": "1\n" });
    review(long, pr);
    for (let index = 0; index < 100; index += 1) long.say(1, `chat ${index}`);
    expect(kinds(long.step({ requireReview: true }).actions)).toEqual([
      "assemble 1",
    ]);
    expect(
      long.calls.filter((call) => call === "GET repos/o/r/issues/1/comments"),
    ).toHaveLength(2);
  });

  test("every held reason is said in one note, and a new reason is said again", () => {
    const w = new World();
    announce(w);
    w.open(1, { "one.txt": "1\n" });
    w.files.set(1, [{ filename: "a", additions: 20, deletions: 0 }]);
    w.clock = FREEZE_AT;
    const rules = { ...freezing, requireReview: true, maxLines: 10 };
    w.step(rules);
    expect(w.comments).toHaveLength(1);
    const note = w.comments[0]?.[1] as string;
    expect(note).toContain("release freeze");
    expect(note).toContain("no review of its current head");
    expect(note).toContain("It changes 20 changed lines");
    w.step(rules);
    expect(w.comments).toHaveLength(1);
    w.files.set(1, [{ filename: "a", additions: 30, deletions: 0 }]);
    w.step(rules);
    expect(w.comments).toHaveLength(2);
  });

  test("the action's own source starts under Node's type stripping", () => {
    const result = spawnSync(
      "node",
      [
        "--experimental-strip-types",
        "--no-warnings",
        path.join(
          import.meta.dir,
          "..",
          "..",
          "actions",
          "merge-train",
          "merge-train.mts",
        ),
      ],
      { encoding: "utf8", env: { PATH: process.env.PATH } },
    );
    expect(result.status).toBe(2);
    expect(result.stdout).toContain("MERGE_TRAIN_BASE names the base branch");
  });
});

/** A test entity file with one receipt per name in `receipts`. */
function testDoc(receipts: string[], title = "A test"): string {
  return [
    "---",
    `title: ${title}`,
    "id: TEST-a",
    "proof_receipts:",
    ...receipts.map((id) => `  - receipt_id: ${id}\n    outcome: passed`),
    "origin:",
    "  kind: agent",
    "---",
    "Body.",
    "",
  ].join("\n");
}

const TEST_FILE = ".kb/tests/TEST-a.md";

describe("receipt blocks", () => {
  const bare =
    "---\ntitle: A test\nid: TEST-a\norigin:\n  kind: agent\n---\nBody.\n";

  test("withoutReceipts removes the block and nothing else", () => {
    expect(withoutReceipts(testDoc(["r1", "r2"]))).toBe(bare);
    // No block, no front matter, an unclosed one, or the key only in the body.
    for (const text of [
      bare,
      "proof_receipts:\n  - a\n",
      "---\nproof_receipts:\n  - a\n",
      "---\nid: x\n---\nproof_receipts:\n  - a\n",
    ])
      expect(withoutReceipts(text)).toBe(text);
    // The block ends at the closing line, with list items at column 0 and
    // blank lines inside it.
    expect(
      withoutReceipts("---\nproof_receipts:\n- a\n\n  b: 1\n---\n- body\n"),
    ).toBe("---\n---\n- body\n");
  });

  test("withReceiptsOf swaps, removes or adds the block", () => {
    expect(withReceiptsOf(testDoc(["r1"]), testDoc(["r2", "r3"], "x"))).toBe(
      testDoc(["r2", "r3"]),
    );
    expect(withReceiptsOf(testDoc(["r1"]), bare)).toBe(bare);
    const added = withReceiptsOf(bare, testDoc(["r2"]));
    expect(added).toContain("  kind: agent\nproof_receipts:\n");
    expect(added.endsWith("outcome: passed\n---\nBody.\n")).toBe(true);
    expect(withoutReceipts(added)).toBe(bare);
    expect(withReceiptsOf("no front matter", testDoc(["r2"]))).toBe(
      "no front matter",
    );
  });

  test("a conflict resolves to the base branch's receipts only when receipts are all that clash", () => {
    const base = testDoc(["r0"]);
    const develop = testDoc(["dev"]);
    // The pull request changed only receipts: take the base branch's file.
    const developRetitled = testDoc(["dev"], "Develop's title");
    expect(resolveReceiptConflict(base, testDoc(["pr"]), developRetitled)).toBe(
      developRetitled,
    );
    // The base branch changed only receipts: keep the pull request's content.
    expect(
      resolveReceiptConflict(base, testDoc(["pr"], "New title"), develop),
    ).toBe(testDoc(["dev"], "New title"));
    // Both made the same change outside the receipts.
    expect(
      resolveReceiptConflict(
        base,
        testDoc(["pr"], "Same"),
        testDoc(["dev"], "Same"),
      ),
    ).toBe(testDoc(["dev"], "Same"));
    // Both changed it differently.
    expect(
      resolveReceiptConflict(
        base,
        testDoc(["pr"], "Mine"),
        testDoc(["dev"], "Theirs"),
      ),
    ).toBeNull();
    // New on both sides: equal content or nothing.
    expect(resolveReceiptConflict(null, testDoc(["pr"]), develop)).toBe(
      develop,
    );
    expect(
      resolveReceiptConflict(null, testDoc(["pr"], "Mine"), develop),
    ).toBeNull();
  });
});

describe("proof receipt conflicts", () => {
  const on = { reproveWorkflow: "reprove.yml" };

  /**
   * A test file on develop, pull request 1 with `files`, then develop changes
   * the test's file to `develop`.
   */
  function conflicted(
    files: Record<string, string>,
    develop = testDoc(["dev"]),
  ): { w: World; pr: FakePull; developTip: string } {
    const w = new World();
    w.commit("develop", { [TEST_FILE]: testDoc(["r0"]) });
    const pr = w.open(1, files);
    const developTip = w.commit("develop", { [TEST_FILE]: develop });
    return { w, pr, developTip };
  }

  function opened(w: World): boolean {
    return w.calls.includes("POST repos/o/r/pulls");
  }

  function show(w: World, spec: string): string {
    const result = spawnSync("git", ["show", spec], {
      cwd: w.remote,
      encoding: "utf8",
    });
    return result.stdout;
  }

  function ejected(w: World, pr: FakePull, why: string): void {
    expect(pr.labels).toEqual([]);
    expect(w.comments).toEqual([
      [
        pr.number,
        expect.stringContaining(`Removed from the merge train: ${why}`),
      ],
    ]);
    expect(w.dispatches).toEqual([]);
    expect(w.tip(pr.head.ref)).toBe(pr.head.sha);
  }

  test("a conflict with the base only in receipts merges the base into the branch and has it re-proved", () => {
    const { w, pr, developTip } = conflicted({
      [TEST_FILE]: testDoc(["pr"], "The pull request's title"),
      "one.txt": "1\n",
    });
    // The fake sync exits non-zero when it sees a token, and the merged tree
    // holds pull request content.
    const token = process.env.GH_TOKEN;
    process.env.GH_TOKEN = "secret";
    let train: MergeTrain;
    try {
      train = w.step(on).train;
    } finally {
      if (token === undefined) Reflect.deleteProperty(process.env, "GH_TOKEN");
      else process.env.GH_TOKEN = token;
    }

    const tip = w.tip("feature/1");
    // The branch's head first, then the base tip: an ordinary "merge develop".
    expect(git(w.remote, "rev-list", "--parents", "-n1", tip)).toBe(
      `${tip} ${pr.head.sha} ${developTip}`,
    );
    expect(git(w.remote, "log", "-1", "--format=%s|%cn", tip)).toBe(
      "Merge branch 'develop' into feature/1|bot",
    );
    expect(show(w, `${tip}:${TEST_FILE}`)).toBe(
      testDoc(["dev"], "The pull request's title"),
    );
    expect(show(w, `${tip}:one.txt`)).toBe("1\n");
    // The merge was synced and checked like a train merge.
    expect(readFileSync(w.log, "utf8")).toBe("sync feature/1\n");
    expect(w.dispatches).toEqual([
      ["reprove.yml", { ref: "develop", inputs: { pull: "1", head: tip } }],
    ]);
    expect(w.comments).toEqual([
      [
        1,
        `Merged \`develop\` into this branch, keeping \`develop\`'s proof receipts in \`${TEST_FILE}\`; the stale tests are being re-proved. The merge train boards it again once its checks pass.`,
      ],
    ]);
    expect(pr.labels).toEqual([{ name: "train" }]);
    expect(opened(w)).toBe(false);
    expect(train.summary.join("\n")).toContain(
      "#1: merged develop into feature/1 keeping develop's proof receipts",
    );
    // No scratch worktree is left behind.
    expect(git(w.ws, "worktree", "list").split("\n")).toHaveLength(1);
  });

  test("a test file new on both sides takes the base branch's receipts", () => {
    const w = new World();
    const pr = w.open(1, { [TEST_FILE]: testDoc(["pr"]) });
    w.commit("develop", { [TEST_FILE]: testDoc(["dev"]) });
    w.step(on);
    expect(w.dispatches).toHaveLength(1);
    expect(show(w, `${w.tip("feature/1")}:${TEST_FILE}`)).toBe(
      testDoc(["dev"]),
    );
    expect(pr.labels).toEqual([{ name: "train" }]);
  });

  test("a conflict outside the receipts still ejects", () => {
    const { w, pr } = conflicted({
      [TEST_FILE]: testDoc(["pr"]),
      "README.md": "mine\n",
    });
    w.commit("develop", { "README.md": "theirs\n" });
    w.step(on);
    ejected(
      w,
      pr,
      `it conflicts with develop or an earlier pull request in the train (${TEST_FILE}, README.md)`,
    );
  });

  test("a test file both sides changed outside the receipts, or one side deleted or linked, ejects", () => {
    const retitled = conflicted(
      { [TEST_FILE]: testDoc(["pr"], "Mine") },
      testDoc(["dev"], "Theirs"),
    );
    retitled.w.step(on);
    ejected(retitled.w, retitled.pr, "it conflicts with develop");

    const w = new World();
    w.commit("develop", { [TEST_FILE]: testDoc(["r0"]) });
    const pr = w.open(1, { "one.txt": "1\n" });
    git(w.seed, "checkout", "-q", pr.head.ref);
    git(w.seed, "rm", "-q", TEST_FILE);
    git(w.seed, "commit", "-q", "-m", "delete the test");
    git(w.seed, "push", "-q", "origin", `HEAD:refs/heads/${pr.head.ref}`);
    pr.head.sha = git(w.seed, "rev-parse", "HEAD");
    w.pass(pr.head.sha);
    w.commit("develop", { [TEST_FILE]: testDoc(["dev"]) });
    w.step(on);
    ejected(w, pr, "it conflicts with develop");

    // A symlink is never written through.
    const linked = new World();
    linked.commit("develop", { [TEST_FILE]: testDoc(["r0"]) });
    const link = linked.open(1, { "one.txt": "1\n" });
    git(linked.seed, "checkout", "-q", link.head.ref);
    rmSync(path.join(linked.seed, TEST_FILE));
    symlinkSync("../../one.txt", path.join(linked.seed, TEST_FILE));
    git(linked.seed, "commit", "-q", "-a", "-m", "link the test");
    git(
      linked.seed,
      "push",
      "-q",
      "origin",
      `HEAD:refs/heads/${link.head.ref}`,
    );
    link.head.sha = git(linked.seed, "rev-parse", "HEAD");
    linked.pass(link.head.sha);
    linked.commit("develop", { [TEST_FILE]: testDoc(["dev"]) });
    linked.step(on);
    expect(link.labels).toEqual([]);
    expect(linked.tip(link.head.ref)).toBe(link.head.sha);
  });

  test("a receipt conflict with an earlier pull request only waits for the next train", () => {
    const w = new World();
    w.commit("develop", { [TEST_FILE]: testDoc(["r0"]) });
    w.open(1, { [TEST_FILE]: testDoc(["one"]) });
    const second = w.open(2, { [TEST_FILE]: testDoc(["two"]) });
    const { train } = w.step(on);
    expect(readMeta(w.trainPull().body)?.prs).toEqual([1]);
    expect(second.labels).toEqual([{ name: "train" }]);
    expect(w.comments).toEqual([]);
    expect(w.dispatches).toEqual([]);
    expect(w.tip("feature/2")).toBe(second.head.sha);
    expect(train.summary).toContain(
      "#2: left for the next train: its proof receipts conflict with an earlier pull request in this train",
    );
  });

  test("any other conflict with an earlier pull request ejects", () => {
    const w = new World();
    w.open(1, { "README.md": "one\n" });
    const second = w.open(2, { "README.md": "two\n" });
    w.step(on);
    ejected(w, second, "it conflicts with develop or an earlier pull request");
    expect(readMeta(w.trainPull().body)?.prs).toEqual([1]);
  });

  test("another conflict with an earlier pull request ejects although the base clashes only in receipts", () => {
    const w = new World();
    w.commit("develop", { [TEST_FILE]: testDoc(["r0"]) });
    w.open(1, { "README.md": "one\n" });
    const second = w.open(2, {
      "README.md": "two\n",
      [TEST_FILE]: testDoc(["pr"]),
    });
    w.commit("develop", { [TEST_FILE]: testDoc(["dev"]) });
    w.step(on);
    ejected(w, second, "it conflicts with develop or an earlier pull request");
  });

  test("a push refused for any other reason ejects and names the error", () => {
    const { w, pr } = conflicted({ [TEST_FILE]: testDoc(["pr"]) });
    const runner = w.runner();
    new MergeTrain(w.settings(on), {
      ...runner,
      exec(command, args, options) {
        if (args.includes("push") && args.join(" ").includes("feature/1"))
          return {
            status: 1,
            stdout: "",
            stderr:
              "To https://bot:s3cret@example.com/o/r\n ! [remote rejected] x -> feature/1 (protected branch hook declined)\n",
          };
        return runner.exec(command, args, options);
      },
    }).step();
    ejected(
      w,
      pr,
      "pushing the merge of develop into feature/1 failed (To https://example.com/o/r ! [remote rejected] x -> feature/1 (protected branch hook declined))",
    );
    expect(w.comments[0]?.[1]).not.toContain("s3cret");
  });

  test("without a re-prove workflow a receipt conflict ejects as before", () => {
    const { w, pr } = conflicted({ [TEST_FILE]: testDoc(["pr"]) });
    w.step();
    ejected(w, pr, "it conflicts with develop");
  });

  test("a merge that fails the check ejects and pushes nothing", () => {
    const { w, pr } = conflicted({
      [TEST_FILE]: testDoc(["pr"]),
      CHECK_FAILS: "x\n",
    });
    w.step(on);
    ejected(w, pr, "the check failed after merging develop into it");
  });

  test("a branch that moved while the base was merged is left alone, without ejecting", () => {
    const { w, pr } = conflicted({ [TEST_FILE]: testDoc(["pr"]) });
    const runner = w.runner();
    let moved = "";
    const train = new MergeTrain(w.settings(on), {
      ...runner,
      exec(command, args, options) {
        if (args.includes("push"))
          moved = w.commit("feature/1", { "late.txt": "late\n" });
        return runner.exec(command, args, options);
      },
    });
    train.step();
    expect(w.tip("feature/1")).toBe(moved);
    expect(pr.labels).toEqual([{ name: "train" }]);
    expect(w.comments).toEqual([]);
    expect(w.dispatches).toEqual([]);
    expect(train.summary.join("\n")).toContain(
      "#1: not updated, feature/1 moved while develop was being merged into it",
    );
  });

  test("a re-prove workflow that cannot be started is said on the pull request", () => {
    const { w, pr } = conflicted({ [TEST_FILE]: testDoc(["pr"]) });
    const runner = w.runner();
    new MergeTrain(w.settings(on), {
      ...runner,
      gh(args, input, as) {
        if (args.some((arg) => arg.endsWith("/dispatches")))
          throw new Error("HTTP 422");
        return runner.gh(args, input, as);
      },
    }).step();
    expect(w.comments[0]?.[1]).toContain(
      "the re-prove workflow reprove.yml could not be started (HTTP 422)",
    );
    expect(pr.labels).toEqual([{ name: "train" }]);
    expect(w.tip("feature/1")).not.toBe(pr.head.sha);
  });
});

describe("merge train workflow and action", () => {
  test("the re-prove workflow is off by default, wired to the action and set by Kibi's own train", () => {
    const env = {
      MERGE_TRAIN_BASE: "develop",
      GH_REPO: "o/r",
      MERGE_TRAIN_CHECKS: "all",
    };
    expect(settingsFromEnv(env).reproveWorkflow).toBe("");
    expect(
      settingsFromEnv({
        ...env,
        MERGE_TRAIN_REPROVE_WORKFLOW: " receipt-refresh.yml ",
      }).reproveWorkflow,
    ).toBe("receipt-refresh.yml");
    const parse = (...parts: string[]) =>
      Bun.YAML.parse(
        readFileSync(path.join(import.meta.dir, "..", "..", ...parts), "utf8"),
      ) as Loose;
    const action = parse("actions", "merge-train", "action.yml");
    expect(action.inputs["reprove-workflow"].default).toBe("");
    expect(action.runs.steps[0].env.MERGE_TRAIN_REPROVE_WORKFLOW).toBe(
      "${{ inputs.reprove-workflow }}",
    );
    const step = parse(
      ".github",
      "workflows",
      "merge-train.yml",
    ).jobs.train.steps.find(
      (s: { uses?: string }) => s.uses === "./actions/merge-train",
    );
    expect(step.with["reprove-workflow"]).toBe("receipt-refresh.yml");
    // The named workflow takes the inputs the train dispatches.
    expect(
      Object.keys(
        parse(".github", "workflows", step.with["reprove-workflow"]).on
          .workflow_dispatch.inputs,
      ),
    ).toEqual(["pull", "head"]);
  });

  const root = path.join(import.meta.dir, "..", "..");
  const yaml = (...parts: string[]) =>
    Bun.YAML.parse(readFileSync(path.join(root, ...parts), "utf8")) as Loose;

  test("Kibi's own train requires the aggregate checks and runs after the workflows that report them", () => {
    const workflow = yaml(".github", "workflows", "merge-train.yml");
    expect(workflow.concurrency).toEqual({
      group: "kibi-merge-train",
      "cancel-in-progress": false,
    });
    const names = ["ci.yml", "proof.yml"].map(
      (file) => yaml(".github", "workflows", file).name,
    );
    expect(workflow.on.workflow_run.workflows).toEqual(names);
    const step = workflow.jobs.train.steps.find(
      (s: { uses?: string }) => s.uses === "./actions/merge-train",
    );
    expect(step.with.checks.trim().split("\n")).toEqual([
      "ci-required",
      "proof-required",
    ]);
    expect(step.with.check).toBe(
      "KIBI_RUNNER=node sh ${{ github.workspace }}/scripts/proof-gate.sh",
    );
    // use-bundled-swipl downloads the archive the same run built, so the
    // train job needs the bundle job, which waits for the preflight.
    expect(
      workflow.jobs.train.steps.some(
        (s: { uses?: string }) =>
          s.uses === "./.github/actions/use-bundled-swipl",
      ),
    ).toBe(true);
    expect(workflow.jobs.preflight.needs).toBeUndefined();
    expect(workflow.jobs["swipl-bundle"].needs).toEqual(["preflight"]);
    expect(workflow.jobs["swipl-bundle"].uses).toBe(
      "./.github/workflows/swipl-ci-bundle.yml",
    );
    expect(workflow.jobs["swipl-bundle"].if).toBe(
      "${{ needs.preflight.outputs.work == 'true' }}",
    );
    expect(workflow.jobs.train.needs).toEqual(["swipl-bundle"]);
    expect(step.with["github-token"]).toBe(
      "${{ secrets.KIBI_MERGE_TOKEN || github.token }}",
    );
    expect(Object.keys(yaml(".github", "workflows", "ci.yml").jobs)).toContain(
      "ci-required",
    );
    expect(
      Object.keys(yaml(".github", "workflows", "proof.yml").jobs),
    ).toContain("proof-required");
  });

  test("a run with no open pull request into the base is skipped before the checkout, with a six-hour backstop", () => {
    // The train is driven by pull_request_target, workflow_run, push to the
    // base branch and workflow_dispatch; a six-hourly schedule is only a
    // backstop for a dropped event. The preflight skips runs when no pull
    // request into the base is open, so a push, tick or check run with
    // nothing waiting to land avoids a checkout, build and SWI-Prolog unpack.
    const guards: Array<[string, string, string]> = [
      [".github/workflows/merge-train.yml", "develop", "develop"],
      [
        "docs/examples/github/kibi-merge-train.yml",
        "${{ github.event.repository.default_branch }}",
        "main",
      ],
    ];
    for (const [file, base, pushBranch] of guards) {
      const workflow = yaml(file);
      expect(workflow.on.schedule).toEqual([{ cron: "23 */6 * * *" }]);
      expect(workflow.on.pull_request_target.types).toEqual([
        "labeled",
        "ready_for_review",
      ]);
      expect(workflow.on.push.branches).toEqual([pushBranch]);
      const preflight = workflow.jobs.preflight;
      expect(preflight.needs).toBeUndefined();
      expect(preflight.if).toBe(
        file.startsWith(".github")
          ? "${{ (github.event_name != 'pull_request_target' && github.event_name != 'issue_comment') || (github.event_name == 'issue_comment' && github.event.issue.pull_request && startsWith(github.event.comment.body, 'Kibi review')) || (github.event.action == 'labeled' && contains(fromJSON('[\"train\",\"release-fix\",\"size-override\"]'), github.event.label.name)) || (github.event.action == 'ready_for_review' && contains(github.event.pull_request.labels.*.name, 'train')) }}"
          : "${{ github.event_name != 'pull_request_target' || (github.event.action == 'labeled' && github.event.label.name == 'train') || (github.event.action == 'ready_for_review' && contains(github.event.pull_request.labels.*.name, 'train')) }}",
      );
      expect(preflight.outputs).toEqual({
        work: "${{ steps.scan.outputs.work }}",
      });
      expect(preflight.permissions).toEqual({
        contents: "read",
        "pull-requests": "read",
      });
      const scan = preflight.steps.find(
        (s: { id?: string }) => s.id === "scan",
      );
      expect(scan.env.BASE).toBe(base);
      // It counts the open pull requests and fails open when it cannot read
      // them, so a broken lookup never silences the train.
      expect(scan.run).toContain("state=open");
      expect(scan.run).toContain("if counted=$(");
      expect(scan.run).toContain("$GITHUB_OUTPUT");
      // Every job that waits for the preflight is gated on its answer, and
      // the train reaches the preflight through those jobs.
      const gated = Object.keys(workflow.jobs).filter((name) =>
        workflow.jobs[name].needs?.includes("preflight"),
      );
      expect(gated).toHaveLength(1);
      expect(workflow.jobs[gated[0]].if).toBe(
        "${{ needs.preflight.outputs.work == 'true' }}",
      );
    }
  });

  test("Kibi's own train turns the freeze, review and size rules on, and the action leaves them off", () => {
    const step = yaml(
      ".github",
      "workflows",
      "merge-train.yml",
    ).jobs.train.steps.find(
      (s: { uses?: string }) => s.uses === "./actions/merge-train",
    );
    expect(step.with).toMatchObject({
      "freeze-file": ".github/release-freeze.json",
      "freeze-lead-hours": "24",
      "freeze-label": "release-fix",
      "release-title": "chore(release): version packages for",
      "release-file": "packages/core/release.json",
      "refresh-branch": "receipt-refresh/",
      "require-review": "true",
      "review-brief": "docs/reviewer-brief.md",
      "max-lines": "2500",
      "max-files": "100",
      "size-label": "size-override",
    });
    const excluded = step.with["size-exclude"].trim().split("\n");
    expect(excluded).toContain(".kb/**");
    expect(excluded).toContain("bun.lock");
    // The brief the notes point to exists, and the freeze file and the
    // paths named are the ones the release flow touches.
    expect(existsSync(path.join(root, step.with["review-brief"]))).toBe(true);
    expect(existsSync(path.join(root, step.with["release-file"]))).toBe(true);
    const action = yaml("actions", "merge-train", "action.yml");
    const env = action.runs.steps[0].env as Record<string, string>;
    for (const input of [
      "freeze-file",
      "freeze-lead-hours",
      "freeze-label",
      "release-title",
      "release-file",
      "refresh-branch",
      "require-review",
      "review-brief",
      "max-lines",
      "max-files",
      "size-exclude",
      "size-label",
    ]) {
      const name = `MERGE_TRAIN_${input.toUpperCase().replaceAll("-", "_")}`;
      expect(env[name]).toBe(`\${{ inputs.${input} }}`);
    }
    for (const input of [
      "freeze-file",
      "release-title",
      "release-file",
      "refresh-branch",
      "review-brief",
      "max-lines",
      "max-files",
      "size-exclude",
    ])
      expect(action.inputs[input].default).toBe(
        input.startsWith("max-") ? "0" : "",
      );
    expect(action.inputs["require-review"].default).toBe("false");
  });

  test("the action runs the TypeScript source on Node, and the example uses it", () => {
    const action = yaml("actions", "merge-train", "action.yml");
    const run = action.runs.steps[0].run as string;
    expect(run).toContain(
      'node --experimental-strip-types --no-warnings "$GITHUB_ACTION_PATH/merge-train.mts"',
    );
    expect(action.inputs.checks.required).toBe(true);
    expect(action.inputs["train-checks"].default).toBe("");
    expect(action.runs.steps[0].env.MERGE_TRAIN_TRAIN_CHECKS).toBe(
      "${{ inputs.train-checks }}",
    );
    expect(action.inputs["direct-merge"].default).toBe("true");
    expect(action.runs.steps[0].env.MERGE_TRAIN_DIRECT).toBe(
      "${{ inputs.direct-merge }}",
    );
    const example = yaml("docs", "examples", "github", "kibi-merge-train.yml");
    expect(example.jobs.train.steps.at(-1).uses).toBe(
      "Looted/kibi/actions/merge-train@master",
    );
  });

  test("closing a superseded train cancels its in-flight and queued workflow runs", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.open(2, { "two.txt": "2\n" });
    w.step();
    const train = w.trainPull();
    w.runs.set(train.head.sha, [
      { id: 101, status: "in_progress", conclusion: null },
      { id: 102, status: "queued", conclusion: null },
      { id: 103, status: "completed", conclusion: "success" },
    ]);
    // Base moves while the train is running, so the train must close and re-assemble.
    w.commit("develop", { "base-move.txt": "moved\n" }, "move develop");
    const result = w.step();
    expect(kinds(result.actions)).toEqual(["close", "assemble 1,2"]);
    expect(train.state).toBe("closed");
    expect(w.calls).toContain("POST repos/o/r/actions/runs/101/cancel");
    expect(w.calls).toContain("POST repos/o/r/actions/runs/102/cancel");
    expect(w.calls).not.toContain("POST repos/o/r/actions/runs/103/cancel");
  });

  test("closing a train ignores errors from run listing or per-run cancel", () => {
    const w = new World();
    w.open(1, { "one.txt": "1\n" });
    w.step();
    const train = w.trainPull();
    w.runs.set(train.head.sha, [
      { id: 201, status: "in_progress", conclusion: null },
    ]);
    w.commit("develop", { "move1.txt": "1\n" }, "move develop 1");
    // Per-run cancel error is swallowed.
    const baseRunner = w.runner();
    const failingCancelRunner: Runner = {
      ...baseRunner,
      gh(args, input, as) {
        if (args.some((a) => a.endsWith("/cancel")))
          throw new Error("cancel already completed");
        return baseRunner.gh(args, input, as);
      },
    };
    const t1 = new MergeTrain(w.settings(), failingCancelRunner);
    expect(kinds(t1.step())).toEqual(["close", "assemble 1"]);
    expect(train.state).toBe("closed");

    // Listing error is also swallowed.
    const train2 = w.trainPull();
    w.commit("develop", { "move2.txt": "2\n" }, "move develop 2");
    const failingListRunner: Runner = {
      ...baseRunner,
      gh(args, input, as) {
        if (args.some((a) => a.includes("/actions/runs?head_sha=")))
          throw new Error("actions api unavailable");
        return baseRunner.gh(args, input, as);
      },
    };
    const t2 = new MergeTrain(w.settings(), failingListRunner);
    expect(kinds(t2.step())).toEqual(["close", "assemble 1"]);
    expect(train2.state).toBe("closed");
  });
});
