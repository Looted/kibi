import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  opencodeCampaignDependencies,
  runOpencodeCanary,
  runOpencodePreflight,
} from "../opencode-campaign";
import * as realWorkflow from "../real-workflow";
import * as canaryRuntime from "../runtime/canary-runtime";
import { RequiredMcpStartupError } from "../runtime/canary-runtime";
import { CodexOptimizerError } from "../runtime/codex-optimizer";
import * as brokerStage from "../runtime/mcp-broker-stage";
import { runOpencodeSkillOptStep } from "../runtime/opencode-optimizer";
import * as processRunner from "../runtime/process";
import { sha256Text } from "../variants";

// TEST-skillopt-opencode-host

const roots: string[] = [];
const restores: Array<() => void> = [];
const savedEnv = { ...process.env };

const PRICING = JSON.stringify({
  coder: {
    inputPerMillionTokens: 0,
    cachedInputPerMillionTokens: 0,
    outputPerMillionTokens: 0,
  },
});

function modelEnv(): NodeJS.ProcessEnv {
  return {
    KIBI_SKILLOPT_TARGET_MODEL: "coder",
    KIBI_SKILLOPT_OPTIMIZER_MODEL: "coder",
    KIBI_SKILLOPT_MODEL_PRICING: PRICING,
  };
}

beforeEach(() => {
  Object.assign(process.env, modelEnv());
});

afterEach(async () => {
  while (restores.length > 0) restores.pop()?.();
  for (const root of roots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});

async function temporaryRoot(): Promise<string> {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "skillopt-opencode-campaign-")),
  );
  roots.push(root);
  return root;
}

async function fakeOpencode(root: string, body: string): Promise<string> {
  const opencode = join(root, "opencode");
  await writeFile(opencode, `#!/bin/sh\n${body}\n`);
  await chmod(opencode, 0o755);
  return opencode;
}

async function cleanRepo(root: string): Promise<string> {
  const repo = join(root, "source");
  await mkdir(repo);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: repo, encoding: "utf8" });
  git("init", "-q");
  await writeFile(join(repo, "file.txt"), "x\n");
  git("add", ".");
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "init",
  );
  return repo;
}

function stubBroker(probe: () => Promise<unknown>) {
  const stage = spyOn(brokerStage, "stageKibiMcpBroker").mockImplementation(
    (async () => ({ command: "/py", args: ["/bridge.py"], cwd: "/" })) as never,
  );
  const probed = spyOn(canaryRuntime, "probeRequiredMcp").mockImplementation(
    probe as never,
  );
  restores.push(
    () => stage.mockRestore(),
    () => probed.mockRestore(),
  );
  return { stage, probed };
}

describe("OpenCode preflight", () => {
  test("passes with a clean source, a working opencode and a brokered MCP", async () => {
    const root = await temporaryRoot();
    const source = await cleanRepo(root);
    const opencode = await fakeOpencode(root, "echo 1.19.6");
    const { probed } = stubBroker(async () => ({ tools: [] }));
    const artifactRoot = join(root, "artifacts");
    const receipt = await runOpencodePreflight({
      runId: "run-1",
      sourceWorktree: source,
      artifactRoot,
      env: {
        ...modelEnv(),
        PATH: process.env.PATH,
        KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode,
      },
    });
    expect(receipt).toStrictEqual({
      verdict: "pass",
      runId: "run-1",
      targetModel: "coder",
      optimizerModel: "coder",
      skilloptCommit: "b860a5cf88ce75e2bd02ca981ac21fb28cffba83",
      codexVersion: "opencode 1.19.6",
      authMode: null,
      bwrap: false,
      sourceClean: true,
      configValid: true,
      paidModelCalls: 0,
    });
    const launch = probed.mock.calls[0]?.[0] as { env: NodeJS.ProcessEnv };
    expect(launch.env.OPENCODE_CONFIG).toBeString();
    expect(await readdir(artifactRoot)).toStrictEqual([]);
  });

  test("a dirty source is refused before anything is staged", async () => {
    const root = await temporaryRoot();
    const source = await cleanRepo(root);
    await writeFile(join(source, "dirty.txt"), "x\n");
    const receipt = await runOpencodePreflight({
      runId: "run-2",
      sourceWorktree: source,
      artifactRoot: join(root, "artifacts"),
      env: { PATH: process.env.PATH, ...modelEnv() },
    });
    expect(receipt).toMatchObject({
      verdict: "no-go",
      reason: "source_not_clean",
      sourceClean: false,
      codexVersion: null,
    });
  });

  test("names a failing opencode, a missing executable, bad pricing or MCP startup", async () => {
    const root = await temporaryRoot();
    const source = await cleanRepo(root);
    const failing = await fakeOpencode(root, "exit 1");
    stubBroker(async () => {
      throw new RequiredMcpStartupError("no tools");
    });
    const preflight = (env: NodeJS.ProcessEnv) =>
      runOpencodePreflight({
        runId: "run-3",
        sourceWorktree: source,
        artifactRoot: join(root, "artifacts"),
        env: { PATH: process.env.PATH, ...env },
      });
    expect(
      await preflight({
        ...modelEnv(),
        KIBI_SKILLOPT_OPENCODE_EXECUTABLE: failing,
      }),
    ).toMatchObject({ verdict: "no-go", reason: "missing_host:opencode" });
    expect(
      await preflight({
        ...modelEnv(),
        KIBI_SKILLOPT_OPENCODE_EXECUTABLE: join(root, "absent"),
      }),
    ).toMatchObject({
      verdict: "no-go",
      reason: "missing_isolation:opencode_executable",
    });
    expect(
      (await preflight({ ...modelEnv(), KIBI_SKILLOPT_MODEL_PRICING: "{}" }))
        .reason,
    ).toStartWith("missing pricing for model");
    const working = await fakeOpencode(root, "echo 1.19.6");
    expect(
      await preflight({
        ...modelEnv(),
        KIBI_SKILLOPT_OPENCODE_EXECUTABLE: working,
      }),
    ).toMatchObject({
      verdict: "no-go",
      reason: "required_mcp_startup:no tools",
      codexVersion: "opencode 1.19.6",
      configValid: false,
    });
  });

  test("an unexpected failure propagates after the workspace is cleaned", async () => {
    const root = await temporaryRoot();
    const source = await cleanRepo(root);
    const opencode = await fakeOpencode(root, "echo 1.19.6");
    stubBroker(async () => {
      throw new Error("boom");
    });
    const artifactRoot = join(root, "artifacts");
    await expect(
      runOpencodePreflight({
        runId: "run-4",
        sourceWorktree: source,
        artifactRoot,
        env: {
          ...modelEnv(),
          PATH: process.env.PATH,
          KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode,
        },
      }),
    ).rejects.toThrow("boom");
    expect(await readdir(artifactRoot)).toStrictEqual([]);
  });

  test("defaults to the process environment and working directory", async () => {
    const root = await temporaryRoot();
    process.env.KIBI_SKILLOPT_OPENCODE_EXECUTABLE = join(root, "absent");
    const receipt = await runOpencodePreflight({
      runId: "run-5",
      artifactRoot: join(root, "artifacts"),
    });
    expect(receipt.verdict).toBe("no-go");
  });
});

describe("OpenCode capability canary", () => {
  function canaryStream(): string {
    return `${[
      { type: "text", part: { text: '{"completed":true,"answer":"canary"}' } },
      {
        type: "step_finish",
        part: { reason: "stop", tokens: { input: 5, output: 3 }, cost: 0 },
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n")}\n`;
  }

  async function canaryWith(outputs: string[]) {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root, "exit 0");
    let call = 0;
    const runner = spyOn(processRunner, "runBoundedProcess").mockImplementation(
      (async () => ({
        exitCode: 0,
        stdout: outputs[Math.min(call++, outputs.length - 1)] ?? "",
        stderr: "",
      })) as never,
    );
    restores.push(() => runner.mockRestore());
    return runOpencodeCanary({
      runId: "canary-run",
      artifactRoot: join(root, "artifacts"),
      env: { ...modelEnv(), KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode },
    });
  }

  test("passes when both roles answer the probe", async () => {
    const receipt = await canaryWith([canaryStream()]);
    expect(receipt.verdict).toBe("pass");
    expect(receipt.paidModelCalls).toBe(2);
    expect(receipt.modelInvocationAttempts).toBe(2);
    expect(receipt.events).toStrictEqual([
      {
        type: "opencode.canary",
        role: "target",
        passed: true,
        hostReportedCostUsd: 0,
      },
      {
        type: "opencode.canary",
        role: "optimizer",
        passed: true,
        hostReportedCostUsd: 0,
      },
    ]);
    expect(receipt.modelRuns.map((entry) => entry.model)).toStrictEqual([
      "coder",
      "coder",
    ]);
    expect("reason" in receipt).toBe(false);
  });

  test("stops at the first failing role and reports why", async () => {
    const receipt = await canaryWith(["garbage\n"]);
    expect(receipt).toMatchObject({
      verdict: "no-go",
      paidModelCalls: 1,
      phase: "model",
      reason: "missing_turn_completed",
    });
    expect(receipt.events).toStrictEqual([
      {
        type: "opencode.canary",
        role: "target",
        passed: false,
        hostReportedCostUsd: 0,
        reason: "missing_turn_completed",
      },
    ]);
  });

  test("uses the process environment by default", async () => {
    const root = await temporaryRoot();
    process.env.KIBI_SKILLOPT_OPENCODE_EXECUTABLE = join(root, "absent");
    await expect(
      runOpencodeCanary({
        runId: "canary-env",
        artifactRoot: join(root, "artifacts"),
      }),
    ).rejects.toThrow("missing_isolation:opencode_executable");
  });
});

describe("OpenCode campaign dependencies", () => {
  test("route every command through the OpenCode host", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root, "exit 0");
    const dependencies = opencodeCampaignDependencies({
      KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode,
    });
    expect(dependencies.runPreflight).toBe(runOpencodePreflight);
    expect(dependencies.runCanary).toBe(runOpencodeCanary);
    expect(dependencies.runOptimizerStep).toBe(runOpencodeSkillOptStep);
    expect(dependencies.optimizerModelSource).toBe("runOpencodeSkillOptStep");
    const lease = await dependencies.createRuntimeLease?.({
      artifactRoot: join(root, "artifacts"),
    } as never);
    expect(lease?.codexExecutable).toBe(opencode);
    await lease?.cleanup();
    expect(opencodeCampaignDependencies().runPreflight).toBe(
      runOpencodePreflight,
    );
  });
});

const REQUIRED_GUIDANCE = [
  "npx --no-install kibi",
  "bunx --no-install kibi",
  "Do not read or edit files inside `.kb` directly",
  "kb_search",
  "kb_query",
  "kb_upsert",
  "kb_check",
  "kb_model",
  'mode: "analyze"',
  'mode: "predicates"',
  'mode: "requirement"',
  "dryRun: true",
  "fact_kind: predicate",
  "predicate_name",
  "predicate_args",
  "canonical_key",
  "polarity",
  "predicate_schema",
  "requires_predicate",
  "logic_claims",
  "semantic_inventory",
  "propositions",
  "interpretations",
  "projectLocalSchemas",
  "nonlogical",
  "review:ambiguity",
  "review:ontology-gap",
  "polarity: deny",
  "kibi.logic.v1",
  "fact_kind: rule_schema",
  "fact_kind: rule",
  "requires_rule",
  "rule-safety",
  "rule-verifiability",
  "semantic-completeness",
  "claim_key",
  "claim_text",
  "logic-coverage",
  "taskOutcome",
  "kbState",
  "verificationState",
  "proofState",
  "limitationDisposition",
  "quality diagnostic",
  "fixed",
  "accepted",
  "deferred",
  "contract hash",
  "freshness window",
  "temporary",
].join("\n");
const COMPLETE_BODY = `# Kibi Usage\n\n${REQUIRED_GUIDANCE}\n\n${"Operational guidance. ".repeat(60)}`;

const INSERTION_BASELINE = "Preamble.\n\n## Closeout fields\nTail.\n";
const INSERTION_PLAN = {
  currentBaselineBodyHash: sha256Text(INSERTION_BASELINE),
  frontmatterHash: "a".repeat(64),
  resourcesHash: "b".repeat(64),
  headingAnchor: "## Closeout fields",
  objective: "Repair the closeout without exposing fixture metadata",
} as const;
const INSERTION_PARAGRAPH =
  "Read the supplied request, keep its actual target and intended edges, search and query those targets, validate the same payload, fix diagnosed pre-commit errors, perform the authorized same-payload kb_upsert, exact-read back every affected endpoint, and finish with an unfiltered kb_check and kb_status final check; validation is not completion.";

function reply(message: string): string {
  return `${[
    "not json",
    JSON.stringify({ type: "text", part: { text: "thinking aloud" } }),
    JSON.stringify({ type: "text", part: { text: message } }),
    JSON.stringify({
      type: "step_finish",
      part: { reason: "stop", tokens: { input: 9, output: 4 }, cost: 0 },
    }),
  ].join("\n")}\n`;
}

type Reply = { exitCode: number; stdout: string; stderr?: string } | Error;

function stubOpencode(replies: Reply[]) {
  const calls: Array<{
    argv: readonly string[];
    stdin?: string;
    env?: NodeJS.ProcessEnv;
    cwd?: string;
  }> = [];
  const spy = spyOn(processRunner, "runBoundedProcess").mockImplementation(
    (async (options: {
      argv: readonly string[];
      stdin?: string;
      env?: NodeJS.ProcessEnv;
    }) => {
      calls.push(options);
      const next = replies.shift() ?? replies.at(-1);
      if (next instanceof Error) throw next;
      if (next === undefined) throw "no reply";
      return {
        argv: options.argv,
        stdout: next.stdout,
        stderr: next.stderr ?? "",
        exitCode: next.exitCode,
        signal: null,
      };
    }) as never,
  );
  restores.push(() => spy.mockRestore());
  return calls;
}

function request(currentBody = "old body") {
  return {
    skill: "kibi-usage" as const,
    step: 1,
    maxSteps: 1,
    currentBody,
    trainTrajectories: [
      { taskId: "t1", family: "discovery-exact-lookup", reflection: "{}" },
    ],
    previousDevelopment: { mean: 0.2, hardPasses: 0, worstFamilyMean: 0.1 },
  };
}

async function options(extra: Record<string, unknown> = {}) {
  const root = await temporaryRoot();
  return {
    sourceWorktree: process.cwd(),
    artifactRoot: join(root, "artifacts"),
    runId: "run-opencode-opt",
    request: request(),
    env: { ...process.env },
    codexExecutable: "/opt/opencode",
    timeoutMs: 1_000,
    ...extra,
  };
}

describe("runOpencodeSkillOptStep", () => {
  test("returns the body from a tool-less run, unwrapping a code fence", async () => {
    const calls = stubOpencode([
      {
        exitCode: 0,
        stdout: reply(
          `\`\`\`json\n${JSON.stringify({ body: COMPLETE_BODY })}\n\`\`\``,
        ),
      },
    ]);
    const result = await runOpencodeSkillOptStep(await options());
    expect(result.body).toContain("kb_search");
    const argv = calls[0]?.argv ?? [];
    expect(argv[0]).toBe("/opt/opencode");
    expect(argv[argv.indexOf("--model") + 1]).toBe("km-ai-192/coder");
    expect(calls[0]?.stdin).toContain("Current body:\nold body\n");
    // No tools and no MCP server: the private config only denies.
    const config = JSON.parse(
      await readFile(calls[0]?.env?.OPENCODE_CONFIG ?? "", "utf8").catch(
        () => "{}",
      ),
    );
    expect(config.mcp ?? {}).toEqual({});
  });

  test("the optimizer's config denies every tool and defines no broker", async () => {
    let captured = "";
    const spy = spyOn(processRunner, "runBoundedProcess").mockImplementation(
      (async (run: { env: NodeJS.ProcessEnv; argv: readonly string[] }) => {
        captured = await readFile(run.env.OPENCODE_CONFIG ?? "", "utf8");
        return {
          argv: run.argv,
          stdout: reply(JSON.stringify({ body: COMPLETE_BODY })),
          stderr: "",
          exitCode: 0,
          signal: null,
        };
      }) as never,
    );
    restores.push(() => spy.mockRestore());
    await runOpencodeSkillOptStep(await options());
    const config = JSON.parse(captured);
    expect(config.permission).toEqual({ "*": "deny" });
    expect(config.mcp).toEqual({});
    expect(config.instructions).toBeUndefined();
  });

  test("resolves opencode from the environment when no executable is given", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root, "exit 0");
    const calls = stubOpencode([
      { exitCode: 0, stdout: reply(JSON.stringify({ body: COMPLETE_BODY })) },
    ]);
    const base = await options();
    await runOpencodeSkillOptStep({
      ...base,
      codexExecutable: undefined,
      env: { ...base.env, KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode },
    });
    expect(calls[0]?.argv[0]).toBe(opencode);
  });

  test("an answer that is not the body object is repaired once", async () => {
    const calls = stubOpencode([
      { exitCode: 0, stdout: reply("Here is a better skill, no JSON.") },
      { exitCode: 0, stdout: reply(JSON.stringify({ body: COMPLETE_BODY })) },
    ]);
    const result = await runOpencodeSkillOptStep(await options());
    expect(result.body).toContain("kb_search");
    expect(calls).toHaveLength(2);
  });

  test("a failing optimizer run surfaces as an optimizer error", async () => {
    stubOpencode([{ exitCode: 2, stdout: "", stderr: "rate limited" }]);
    const error = await runOpencodeSkillOptStep(await options()).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(CodexOptimizerError);
    expect(String((error as Error).message)).toStartWith("optimizer_exit:2");
  });

  test("other failures are wrapped as optimizer errors", async () => {
    stubOpencode([new Error("spawn failed")]);
    await expect(runOpencodeSkillOptStep(await options())).rejects.toThrow(
      new CodexOptimizerError("spawn failed"),
    );
    restores.pop()?.();
    stubOpencode([]);
    await expect(runOpencodeSkillOptStep(await options())).rejects.toThrow(
      new CodexOptimizerError("optimizer_failed"),
    );
  });

  test("a baseline insertion is composed into the baseline", async () => {
    const surface = spyOn(realWorkflow, "surface").mockImplementation(
      (async () => ({
        body: INSERTION_BASELINE,
        frontmatterHash: INSERTION_PLAN.frontmatterHash,
        resourcesHash: INSERTION_PLAN.resourcesHash,
      })) as never,
    );
    restores.push(() => surface.mockRestore());
    stubOpencode([
      {
        exitCode: 0,
        stdout: reply(JSON.stringify({ body: INSERTION_PARAGRAPH })),
      },
    ]);
    const result = await runOpencodeSkillOptStep(
      await options({
        request: {
          ...request(INSERTION_BASELINE),
          trainTrajectories: [
            {
              taskId: "t1",
              family: "fact-predicate-modeling",
              reflection: "Public observation: claims were split.",
            },
          ],
        },
        baselineInsertion: INSERTION_PLAN,
      }),
    );
    expect(result.body).toContain(INSERTION_PARAGRAPH);
    expect(result.body).toContain("## Closeout fields");
  });
});
