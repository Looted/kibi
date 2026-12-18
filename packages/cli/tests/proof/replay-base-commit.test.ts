import { afterEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  readCommitWarningConfig,
  renderCommitWarnings,
  replayInStagedTree,
  stagedWeakeningWarnings,
} from "../../src/operations/proof/replay-base-commit.js";
import type {
  ReplayCandidate,
  ReplayResult,
} from "../../src/operations/proof/replay-base.js";
import {
  type ReplayRepo,
  makeReplayRepo,
} from "../helpers/replay-base-repo.js";

const COMMIT_WARNING_ENV = "KIBI_STAGED_WEAKENING_WARNING";
const COMMIT_WARNING_TIMEOUT_ENV = "KIBI_STAGED_WEAKENING_TIMEOUT";
const DEFAULT_COMMIT_WARNING_TIMEOUT_SECONDS = 120;
type CommitWarningInput = Parameters<typeof stagedWeakeningWarnings>[0];

type Link = [type: string, from: string, to: string];

function entity(
  type: string,
  id: string,
  fields: Record<string, unknown> = {},
  sourceFile?: string,
): ExtractionResult {
  return {
    entity: {
      id,
      type,
      title: id,
      status: "active",
      source: `.kb/${id}.md`,
      ...fields,
    },
    relationships: [],
    ...(sourceFile === undefined ? {} : { sourceFile }),
  } as unknown as ExtractionResult;
}

/** A firm requirement verified through a scenario by one test. */
function world(
  statement = "Rule a",
  names: { id?: string; testFile?: string; codeFile?: string } = {},
): ExtractionResult[] {
  const id = names.id ?? "a";
  const results = [
    entity("req", `REQ-${id}`, { firmness: "firm", title: statement }),
    entity("scenario", `SCEN-${id}`),
    entity("test", `TEST-${id}`, {
      proof_contract: {
        version: "kibi.proof-contract.v1",
        integration: "plain",
        required_proofs: [{ symbol_id: "SYM-t", target: "default" }],
      },
    }),
    entity("symbol", "SYM-t", {}, names.testFile ?? "tests/a.test.ts"),
    entity("symbol", "SYM-code", {}, names.codeFile ?? "src/a.ts"),
  ];
  const links: Link[] = [
    ["specified_by", `REQ-${id}`, `SCEN-${id}`],
    ["verified_by", `SCEN-${id}`, `TEST-${id}`],
    ["covered_by", "SYM-code", `TEST-${id}`],
    ["executable_for", "SYM-t", `TEST-${id}`],
  ];
  const byId = new Map(results.map((result) => [result.entity.id, result]));
  for (const [type, from, to] of links)
    (byId.get(from) as ExtractionResult).relationships.push({
      type,
      from,
      to,
    } as never);
  return results;
}

const STRONG =
  'test("a", () => { expect(f()).toBe(1); expect(g()).toBe(2); });';
const WEAK = 'test("a", () => { expect(f()).toBe(1); });';

function input(
  overrides: Partial<CommitWarningInput> = {},
): CommitWarningInput {
  return {
    workspaceRoot: "/nowhere",
    baseCommit: "abc",
    headTree: "tree",
    knowledge: world(),
    readBaseKnowledge: () => world(),
    changes: [
      { path: "tests/a.test.ts", status: "M" },
      { path: "src/a.ts", status: "M" },
    ],
    readSources: () => ({ base: STRONG, head: WEAK }),
    config: { enabled: true, timeoutSeconds: 5 },
    ...overrides,
  };
}

function result(overrides: Partial<ReplayResult>): ReplayResult {
  return {
    testId: "TEST-a",
    requirementIds: ["REQ-a"],
    outcome: "fails",
    verdict: "possible_weakening",
    testFiles: ["tests/a.test.ts"],
    codeFiles: ["src/a.ts"],
    ...overrides,
  };
}

describe("readCommitWarningConfig", () => {
  test("is on with the default budget unless the environment says otherwise", () => {
    expect(readCommitWarningConfig({})).toStrictEqual({
      enabled: true,
      timeoutSeconds: DEFAULT_COMMIT_WARNING_TIMEOUT_SECONDS,
    });
  });

  test.each(["0", "false", "no", " OFF "])("%p turns it off", (value) => {
    expect(
      readCommitWarningConfig({ [COMMIT_WARNING_ENV]: value }).enabled,
    ).toBe(false);
  });

  test("reads the budget in whole seconds and ignores anything else", () => {
    const seconds = (value: string) =>
      readCommitWarningConfig({ [COMMIT_WARNING_TIMEOUT_ENV]: value })
        .timeoutSeconds;
    expect(seconds("45")).toBe(45);
    for (const bad of ["0", "-3", "1.5", "soon", "", "123456"])
      expect(seconds(bad)).toBe(DEFAULT_COMMIT_WARNING_TIMEOUT_SECONDS);
  });

  test("reads process.env by default", () => {
    expect(readCommitWarningConfig().enabled).toBe(true);
  });
});

describe("stagedWeakeningWarnings", () => {
  test("is silent when off, on a first commit, or with nothing flagged", async () => {
    const never = async () => {
      throw new Error("must not replay");
    };
    for (const case_ of [
      input({ config: { enabled: false, timeoutSeconds: 5 }, replay: never }),
      input({ baseCommit: null, replay: never }),
      input({ changes: [{ path: "src/a.ts", status: "M" }], replay: never }),
      input({
        readSources: () => ({ base: STRONG, head: STRONG }),
        replay: never,
      }),
    ])
      expect(await stagedWeakeningWarnings(case_)).toStrictEqual([]);
  });

  test("warns about a flagged test whose old version fails on the staged code", async () => {
    let replayed: readonly ReplayCandidate[] = [];
    const [warning, ...rest] = await stagedWeakeningWarnings(
      input({
        replay: async (candidates) => {
          replayed = candidates;
          return [result({})];
        },
      }),
    );
    expect(rest).toStrictEqual([]);
    expect(replayed.map((candidate) => candidate.testId)).toStrictEqual([
      "TEST-a",
    ]);
    expect(warning).toMatchObject({
      id: "test_weakened",
      severity: "warning",
      blocking: false,
      testId: "TEST-a",
      requirementIds: ["REQ-a"],
      testFiles: ["tests/a.test.ts"],
      codeFiles: ["src/a.ts"],
    });
    expect(warning?.evidence).toContain("assertions 2 -> 1");
    expect(warning?.message).toContain("TEST-a");
    expect(warning?.message).toContain("REQ-a");
    expect(warning?.message).toContain("assertions 2 -> 1");
    expect(warning?.suggestion).toContain("Restore the check");
    expect(warning?.suggestion).toContain("supersede the requirement");
  });

  test("lists only the first evidence and counts the rest", async () => {
    const many = Array.from(
      { length: 8 },
      (_, index) =>
        `test("c${index}", () => { expect(1).toBe(1); expect(2).toBe(2); });`,
    ).join("\n");
    const few = Array.from(
      { length: 8 },
      (_, index) => `test("c${index}", () => { expect(1).toBe(1); });`,
    ).join("\n");
    const [warning] = await stagedWeakeningWarnings(
      input({
        readSources: () => ({ base: many, head: few }),
        replay: async () => [result({})],
      }),
    );
    expect(warning?.message).toContain("and 4 more");
  });

  test("says nothing when the old test still passes", async () => {
    expect(
      await stagedWeakeningWarnings(
        input({
          replay: async () => [
            result({ outcome: "passes", verdict: "passes" }),
          ],
        }),
      ),
    ).toStrictEqual([]);
  });

  test("is not confirmed when the replay cannot run, and says why", async () => {
    const [warning] = await stagedWeakeningWarnings(
      input({
        replay: async () => [
          result({
            outcome: "not_runnable",
            verdict: "not_runnable",
            reason: "the run timed out",
          }),
        ],
      }),
    );
    expect(warning).toMatchObject({
      id: "test_weakening_unconfirmed",
      blocking: false,
      reason: "the run timed out",
    });
    expect(warning?.message).toContain("could not confirm");
    expect(warning?.suggestion).toContain(
      "kibi proof replay-base --staged --tests TEST-a",
    );
  });

  test("is not confirmed when the replay gives no result or fails to start", async () => {
    const [none] = await stagedWeakeningWarnings(
      input({ replay: async () => [] }),
    );
    expect(none?.id).toBe("test_weakening_unconfirmed");
    expect(none?.reason).toContain("budget");
    const [broke] = await stagedWeakeningWarnings(
      input({
        replay: async () => {
          throw new Error("no worktree");
        },
      }),
    );
    expect(broke?.reason).toBe("the replay could not start: no worktree");
    const [odd] = await stagedWeakeningWarnings(
      input({
        replay: async () => {
          throw "plain failure";
        },
      }),
    );
    expect(odd?.reason).toBe("the replay could not start: plain failure");
  });

  test("leaves a test alone when the commit restates its requirement", async () => {
    expect(
      await stagedWeakeningWarnings(
        input({
          readBaseKnowledge: () => world("Rule a, as it was"),
          replay: async () => {
            throw new Error("must not replay");
          },
        }),
      ),
    ).toStrictEqual([]);
  });

  test("reads the base knowledge only once a test is flagged", async () => {
    let reads = 0;
    const counting = () => {
      reads += 1;
      return world();
    };
    await stagedWeakeningWarnings(
      input({
        readSources: () => ({ base: STRONG, head: STRONG }),
        readBaseKnowledge: counting,
      }),
    );
    expect(reads).toBe(0);
    await stagedWeakeningWarnings(
      input({ readBaseKnowledge: counting, replay: async () => [] }),
    );
    expect(reads).toBe(1);
  });
});

describe("stagedWeakeningWarnings with the default replay", () => {
  test("replays in a temporary tree of the staged content", async () => {
    const made = makeReplayRepo([
      {
        name: "weak",
        baseTest: "grep -q 1 src/weak.txt\n",
        headTest: "true\n",
      },
    ]);
    try {
      const names = {
        id: "weak",
        testFile: "tests/TEST-weak.sh",
        codeFile: "src/weak.txt",
      };
      const warnings = await stagedWeakeningWarnings({
        workspaceRoot: made.root,
        baseCommit: made.base,
        headTree: made.git("rev-parse", "HEAD^{tree}"),
        knowledge: world("Rule weak", names),
        readBaseKnowledge: () => world("Rule weak", names),
        changes: [
          { path: "tests/TEST-weak.sh", status: "M" },
          { path: "src/weak.txt", status: "M" },
        ],
        readSources: () => ({
          base: "grep -q 1 src/weak.txt\n",
          head: "true\n",
        }),
        config: { enabled: true, timeoutSeconds: 60 },
      });
      expect(warnings.map((warning) => warning.id)).toStrictEqual([
        "test_weakened",
      ]);
    } finally {
      rmSync(made.root, { recursive: true, force: true });
    }
  });
});

describe("renderCommitWarnings", () => {
  test("says it does not block and how to turn it off", async () => {
    const warnings = await stagedWeakeningWarnings(
      input({ replay: async () => [result({})] }),
    );
    const [line] = renderCommitWarnings(warnings);
    expect(line).toStartWith("Warning (does not block the commit): TEST-a");
    expect(line).toContain(`${COMMIT_WARNING_ENV}=0`);
    expect(renderCommitWarnings([])).toStrictEqual([]);
  });
});

describe("replayInStagedTree", () => {
  const repos: ReplayRepo[] = [];
  afterEach(() => {
    for (const repo of repos.splice(0))
      rmSync(repo.root, { recursive: true, force: true });
  });

  function candidate(name: string): ReplayCandidate {
    return {
      testId: `TEST-${name}`,
      requirementIds: [`REQ-${name}`],
      integration: "plain",
      testFiles: [
        {
          path: `tests/TEST-${name}.sh`,
          basePath: `tests/TEST-${name}.sh`,
          deleted: false,
        },
      ],
      codeFiles: [`src/${name}.txt`],
    };
  }

  function repo(...args: Parameters<typeof makeReplayRepo>): ReplayRepo {
    const made = makeReplayRepo(...args);
    repos.push(made);
    return made;
  }

  test("replays the base test on the staged tree and leaves nothing behind", async () => {
    const made = repo([
      {
        name: "weak",
        baseTest: "grep -q 1 src/weak.txt\n",
        headTest: "true\n",
      },
    ]);
    const results = await replayInStagedTree({
      workspaceRoot: made.root,
      baseCommit: made.base,
      headTree: made.git("rev-parse", "HEAD^{tree}"),
      timeoutMs: 60_000,
      candidates: [candidate("weak")],
    });
    expect(results.map((entry) => [entry.testId, entry.verdict])).toStrictEqual(
      [["TEST-weak", "possible_weakening"]],
    );
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("gives up on every test when the budget is used up", async () => {
    const made = repo([
      { name: "slow", baseTest: "sleep 30\n", headTest: "true\n" },
    ]);
    const results = await replayInStagedTree({
      workspaceRoot: made.root,
      baseCommit: made.base,
      headTree: made.git("rev-parse", "HEAD^{tree}"),
      timeoutMs: 800,
      candidates: [candidate("slow")],
    });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      testId: "TEST-slow",
      outcome: "not_runnable",
      verdict: "not_runnable",
      reasonCode: "timed_out",
    });
    expect(results[0]?.reason).toContain(COMMIT_WARNING_TIMEOUT_ENV);
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });
});
