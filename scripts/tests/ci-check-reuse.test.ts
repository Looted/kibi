import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CHECK_ATTESTATION_VERSION,
  type CheckReuseInput,
  assessMemberCheckReuse,
  collectMemberReuseInput,
  metaFromBody,
} from "../ci-check-reuse";

const REPO = "Looted/kibi";
const BASE = "a".repeat(40);
const MEMBER = "b".repeat(40);
const TRAIN = "c".repeat(40);
const MERGE = "d".repeat(40);
const TREE = "e".repeat(40);
const OTHER = "f".repeat(40);

function input(overrides: Partial<CheckReuseInput> = {}): CheckReuseInput {
  const run = {
    id: 99,
    run_attempt: 1,
    head_sha: MEMBER,
    head_branch: "feature",
    event: "pull_request",
    status: "completed",
    conclusion: "success",
    path: ".github/workflows/ci.yml",
    html_url: `https://github.com/${REPO}/actions/runs/99`,
    head_repository: { full_name: REPO },
  };
  return {
    repository: REPO,
    event: "pull_request",
    baseRef: "develop",
    headRepository: REPO,
    headBranch: "merge-train/1700000000000",
    trainHeadSha: TRAIN,
    trainParents: [BASE, MEMBER],
    trainTree: TREE,
    trainSubject: "Merge pull request #7 from Looted/kibi:feature",
    pullBaseSha: BASE,
    checkoutSha: MERGE,
    checkoutParents: [BASE, TRAIN],
    checkoutTree: TREE,
    meta: {
      version: "kibi.merge-train.v1",
      prs: [7],
      base: BASE,
      head: TRAIN,
    },
    memberTree: TREE,
    runs: [run],
    listingComplete: true,
    attestation: {
      version: CHECK_ATTESTATION_VERSION,
      outcome: "passed",
      tree: TREE,
      source: {
        repository: REPO,
        branch: "feature",
        sha: MEMBER,
        event: "pull_request",
      },
      run: {
        id: 99,
        attempt: 1,
        workflow: ".github/workflows/ci.yml",
        url: run.html_url,
      },
      artifact: "kibi-ci-attestation",
    },
    requiredCheck: {
      id: 5,
      name: "ci-required",
      status: "completed",
      conclusion: "success",
    },
    requiredCheckName: "ci-required",
    workflowPath: ".github/workflows/ci.yml",
    artifactName: "kibi-ci-attestation",
    attestationVersion: CHECK_ATTESTATION_VERSION,
    ...overrides,
  };
}

describe("assessMemberCheckReuse", () => {
  test("reuses when the train checkout is the member's attested tree", () => {
    const decision = assessMemberCheckReuse(input());
    expect(decision.mode).toBe("reused");
    expect(decision.tree).toBe(TREE);
    expect(decision.sourceRunId).toBe(99);
  });

  test("reuses a workflow that has no aggregate check when its run passed", () => {
    const decision = assessMemberCheckReuse(
      input({ requiredCheck: null, requiredCheckName: null }),
    );
    expect(decision.mode).toBe("reused");
  });

  test("runs the workflow whenever the tree is not the one that passed", () => {
    for (const [name, overrides] of [
      ["member moved", { memberTree: OTHER }],
      ["train merge changed the tree", { trainTree: OTHER }],
      ["develop moved under the checkout", { checkoutTree: OTHER }],
      ["attestation names another tree", {}],
    ] as const) {
      const sample =
        name === "attestation names another tree"
          ? input({
              attestation: {
                ...(input().attestation as object),
                tree: OTHER,
              },
            })
          : input(overrides);
      expect(assessMemberCheckReuse(sample).mode, name).toBe("execute");
    }
  });

  test("does not reuse a train of several pull requests or a rewritten body", () => {
    expect(
      assessMemberCheckReuse(
        input({
          meta: {
            version: "kibi.merge-train.v1",
            prs: [7, 8],
            base: BASE,
            head: TRAIN,
          },
        }),
      ).mode,
    ).toBe("execute");
    expect(assessMemberCheckReuse(input({ meta: null })).mode).toBe("execute");
    expect(
      assessMemberCheckReuse(
        input({
          meta: {
            version: "kibi.merge-train.v1",
            prs: [7],
            base: OTHER,
            head: TRAIN,
          },
        }),
      ).reason,
    ).toContain("assembled");
    expect(
      assessMemberCheckReuse(
        input({
          trainSubject: "Merge pull request #8 from Looted/kibi:feature",
        }),
      ).mode,
    ).toBe("execute");
  });

  test("does not reuse when the member's latest run or required check failed", () => {
    const older = input().runs[0];
    const failed = {
      ...older,
      id: 100,
      conclusion: "failure",
      html_url: `https://github.com/${REPO}/actions/runs/100`,
    };
    expect(assessMemberCheckReuse(input({ runs: [older, failed] })).mode).toBe(
      "execute",
    );
    expect(
      assessMemberCheckReuse(
        input({
          requiredCheck: {
            id: 6,
            name: "ci-required",
            status: "completed",
            conclusion: "failure",
          },
        }),
      ).mode,
    ).toBe("execute");
    expect(assessMemberCheckReuse(input({ listingComplete: false })).mode).toBe(
      "execute",
    );
  });

  test("does not reuse a run that itself came from a merge train", () => {
    const run = { ...input().runs[0], head_branch: "merge-train/earlier" };
    const attestation = input().attestation as { source: { branch: string } };
    expect(
      assessMemberCheckReuse(
        input({
          runs: [run],
          attestation: {
            ...attestation,
            source: { ...attestation.source, branch: run.head_branch },
          },
        }),
      ).mode,
    ).toBe("execute");
  });

  test("does not reuse a fork, a non-train, or a checkout of a different merge", () => {
    expect(
      assessMemberCheckReuse(input({ headRepository: "other/kibi" })).mode,
    ).toBe("execute");
    expect(assessMemberCheckReuse(input({ headBranch: "feature" })).mode).toBe(
      "execute",
    );
    expect(
      assessMemberCheckReuse(input({ checkoutParents: [OTHER, TRAIN] })).mode,
    ).toBe("execute");
    expect(assessMemberCheckReuse(input({ event: "push" })).mode).toBe(
      "execute",
    );
  });
});

describe("train meta comment", () => {
  const comment = (meta: Record<string, unknown>) =>
    `Merge train (new train): #7.\n\n<!-- kibi-merge-train ${JSON.stringify(meta)} -->`;

  test("reads the comment the merge-train action writes", () => {
    expect(
      metaFromBody(
        comment({
          version: "kibi.merge-train.v1",
          prs: [7],
          base: BASE,
          head: TRAIN,
          rerun: false,
        }),
      ),
    ).toEqual({
      version: "kibi.merge-train.v1",
      prs: [7],
      base: BASE,
      head: TRAIN,
    });
  });

  test("rejects a comment that is not a current single-train meta", () => {
    expect(metaFromBody(null)).toBeNull();
    expect(metaFromBody("no comment")).toBeNull();
    expect(
      metaFromBody(
        comment({
          version: "kibi.merge-train.v1",
          prs: [7],
          base: BASE,
          head: TRAIN,
        }),
      ),
    ).toBeNull();
    expect(
      metaFromBody(
        comment({
          version: "other",
          prs: [7],
          base: BASE,
          head: TRAIN,
          rerun: false,
        }),
      ),
    ).toBeNull();
    expect(
      metaFromBody(
        comment({
          version: "kibi.merge-train.v1",
          prs: [7.5],
          base: BASE,
          head: TRAIN,
          rerun: true,
        }),
      ),
    ).toBeNull();
  });
});

describe("collectMemberReuseInput", () => {
  function run(cwd: string, ...args: string[]): string {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "t",
        GIT_AUTHOR_EMAIL: "t@example.com",
        GIT_COMMITTER_NAME: "t",
        GIT_COMMITTER_EMAIL: "t@example.com",
      },
    }).trim();
  }

  test("reads the train's parents from a depth-2 checkout of the pull request merge", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-reuse-"));
    const names = [
      "GITHUB_REPOSITORY",
      "KIBI_REUSE_WORKFLOW",
      "KIBI_REUSE_ARTIFACT",
      "GITHUB_EVENT_NAME",
      "GITHUB_EVENT_PATH",
      "PATH",
    ];
    const saved = names.map((name) => [name, process.env[name]] as const);
    const cwd = process.cwd();
    try {
      const source = path.join(root, "source");
      mkdirSync(source);
      run(source, "init", "-q", "-b", "develop");
      writeFileSync(path.join(source, "a.txt"), "base\n");
      run(source, "add", ".");
      run(source, "commit", "-q", "-m", "base");
      const base = run(source, "rev-parse", "HEAD");
      run(source, "checkout", "-q", "-b", "feature");
      writeFileSync(path.join(source, "b.txt"), "member\n");
      run(source, "add", ".");
      run(source, "commit", "-q", "-m", "member");
      const member = run(source, "rev-parse", "HEAD");
      run(source, "checkout", "-q", "-b", "merge-train/1", base);
      run(
        source,
        "merge",
        "--no-ff",
        "-q",
        "-m",
        "Merge pull request #7 from Looted/kibi:feature",
        member,
      );
      const train = run(source, "rev-parse", "HEAD");
      const trainTree = run(source, "rev-parse", "HEAD^{tree}");
      run(source, "checkout", "-q", "-b", "pr-merge", base);
      run(source, "merge", "--no-ff", "-q", "-m", "synthetic merge", train);
      const synthetic = run(source, "rev-parse", "HEAD");
      run(source, "checkout", "-q", "develop");

      const checkout = path.join(root, "checkout");
      run(
        root,
        "clone",
        "-q",
        "--depth=2",
        "--branch=pr-merge",
        `file://${source}`,
        checkout,
      );
      expect(run(checkout, "rev-parse", "HEAD")).toBe(synthetic);
      // The shallow boundary: the train head exists but its parents do not.
      expect(run(checkout, "show", "-s", "--format=%P", train)).toBe("");

      const bin = path.join(root, "bin");
      mkdirSync(bin);
      const gh = path.join(bin, "gh");
      writeFileSync(
        gh,
        '#!/bin/sh\necho \'{"total_count":0,"workflow_runs":[]}\'\n',
      );
      chmodSync(gh, 0o755);
      const eventPath = path.join(root, "event.json");
      writeFileSync(
        eventPath,
        JSON.stringify({
          pull_request: {
            head: {
              sha: train,
              ref: "merge-train/1",
              repo: { full_name: "Looted/kibi" },
            },
            base: { ref: "develop", sha: base },
          },
        }),
      );
      process.env.GITHUB_REPOSITORY = "Looted/kibi";
      process.env.KIBI_REUSE_WORKFLOW = ".github/workflows/ci.yml";
      process.env.KIBI_REUSE_ARTIFACT = "attestation";
      process.env.GITHUB_EVENT_NAME = "pull_request";
      process.env.GITHUB_EVENT_PATH = eventPath;
      process.env.PATH = `${bin}${path.delimiter}${process.env.PATH ?? ""}`;
      process.chdir(checkout);

      const collected = await collectMemberReuseInput();
      expect(collected.trainParents).toEqual([base, member]);
      expect(collected.trainTree).toBe(trainTree);
      expect(collected.checkoutParents).toEqual([base, train]);
      expect(collected.memberTree).toBe(
        run(source, "rev-parse", `${member}^{tree}`),
      );
      expect(collected.listingComplete).toBe(true);
    } finally {
      process.chdir(cwd);
      for (const [name, value] of saved) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      rmSync(root, { recursive: true, force: true });
    }
  });
});
