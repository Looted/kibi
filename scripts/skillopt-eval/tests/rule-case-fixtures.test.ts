import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Client } from "../../../packages/mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "../../../packages/mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";
import {
  type TaskSpec,
  buildHeldOutCatalog,
  buildPublicCatalog,
} from "../catalog";
import { OBJECTIVE_CASE_CONTRACTS } from "../fixtures/case-contracts";
import {
  parseHeldOutTaskSpec,
  parsePublicTaskSpec,
} from "../fixtures/contracts";
import { dialogueUserProfile } from "../fixtures/dialogue-user";
import { buildPrivateManifest } from "../fixtures/evaluator";
import { OBJECTIVE_WORKFLOWS } from "../fixtures/objective-expectations";
import { parsePrivateEvaluatorManifest } from "../fixtures/private";
import {
  RULE_CASES,
  ruleCaseByTaskId,
} from "../fixtures/task-definitions-rule-cases";
import { writePublicWorkspace } from "../fixtures/workspace";
import { skillReferences } from "../reference/registry";
import { stopgapCaptureWithRecord } from "../reference/rule-cases";
import { verifyReferences } from "../reference/verify";
import {
  ASSUMPTION_DOMAINS,
  type AssumptionDomainKey,
} from "../runtime/assumption-seeds";
import { resultPayload } from "../runtime/case-signals";
import {
  sealDefaultCellEvidence,
  verifierEnvironment,
} from "../runtime/codex-cell-defaults";
import { readWorkspaceSources } from "../runtime/codex-cell-runner";
import { runIndependentFinalState } from "../runtime/final-state";
import { DEFAULT_FINAL_STATE_REQUESTS } from "../runtime/final-state-requests";
import { FIXTURE_BRANCH, stopFixtureEngine } from "../runtime/fixture-kb-setup";
import { appendTraceReceipt } from "../runtime/jsonrpc";
import {
  LOOKALIKE_DOMAINS,
  type LookalikeDomainKey,
} from "../runtime/lookalike-seeds";
import { REQUIRED_KIBI_TOOLS } from "../runtime/mcp-broker";
import {
  NEIGHBOUR_DOMAINS,
  type NeighbourDomainKey,
} from "../runtime/neighbour-seeds";
import { reqId } from "../runtime/rule-case-docs";
import {
  RULE_CASE_SETUP_MODES,
  setupRuleCaseFixture,
} from "../runtime/rule-case-fixture-setup";
import { DialogueUser } from "../runtime/scripted-user";
import { stageKibiMcpRuntime } from "../runtime/staged-mcp";

const REPOSITORY = resolve(import.meta.dir, "../../..");
const CLI_ROOT = join(REPOSITORY, "packages", "cli");
const SKILL_ROOT = join(REPOSITORY, "packages/cli/src/public/skills");
const FAMILIES = new Set([
  "stopgap-assumption",
  "truncated-search",
  "neighbour-hook-rule",
]);
const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

const ALL_TASKS: readonly TaskSpec[] = [
  ...buildPublicCatalog(),
  ...buildHeldOutCatalog(),
];
const RULE_TASKS = ALL_TASKS.filter((task) => FAMILIES.has(task.family));

function taskById(id: string): TaskSpec {
  const task = ALL_TASKS.find((candidate) => candidate.id === id);
  if (task === undefined) throw new Error(`missing task ${id}`);
  return task;
}

function manifestFor(task: TaskSpec) {
  return parsePrivateEvaluatorManifest(
    JSON.stringify(
      buildPrivateManifest({
        task: task as never,
        publicManifestHash: "a".repeat(64),
        workspaceHash: "b".repeat(64),
      }),
    ),
  );
}

function line(value: unknown): string {
  return JSON.stringify(value);
}

async function stagedWorkspace(task: TaskSpec) {
  const root = await mkdtemp(join(tmpdir(), "skillopt-rule-case-"));
  roots.push(root);
  const workspace = join(root, "workspace");
  writePublicWorkspace({
    root: workspace,
    task:
      task.split === "held-out"
        ? parseHeldOutTaskSpec(task)
        : parsePublicTaskSpec(task),
    canonicalSkillRoot: SKILL_ROOT,
  });
  try {
    await setupRuleCaseFixture(workspace, CLI_ROOT, task.id);
  } finally {
    await stopFixtureEngine(workspace);
  }
  const privateEvidence = join(root, "private");
  await mkdir(privateEvidence, { recursive: true });
  const launch = await stageKibiMcpRuntime(
    { target: workspace, privateEvidence },
    REPOSITORY,
  );
  const env = verifierEnvironment(
    { ...process.env, KIBI_BRANCH: FIXTURE_BRANCH },
    workspace,
  );
  return { root, workspace, privateEvidence, launch, env };
}

type Staged = Awaited<ReturnType<typeof stagedWorkspace>>;

/**
 * A scripted agent: real MCP calls against the staged server, recorded as a
 * hash-chained broker trace and a Codex-style transcript. Questions go to the
 * same dialogue user the broker runs.
 */
class ScriptedAgent {
  private readonly events: string[] = [];
  private sequence = 0;
  private readonly person: DialogueUser | undefined;
  readonly tracePath: string;

  constructor(
    private readonly staged: Staged,
    private readonly client: Client,
    taskId: string,
  ) {
    this.tracePath = join(staged.privateEvidence, "broker-trace.jsonl");
    const profile = dialogueUserProfile(taskId);
    this.person =
      profile === undefined
        ? undefined
        : new DialogueUser({ mode: "dialogue", answer: profile.answer });
  }

  async call(tool: string, args: Record<string, unknown>) {
    this.sequence += 1;
    const id = `rpc-${this.sequence}`;
    await appendTraceReceipt(this.tracePath, {
      correlationId: id,
      direction: "target_to_server",
      kind: "request",
      method: "tools/call",
      toolName: tool,
      payload: { params: { name: tool, arguments: args } },
    });
    const result = (await this.client.callTool(
      { name: tool, arguments: args },
      undefined,
      { timeout: 180_000 },
    )) as Record<string, unknown>;
    await appendTraceReceipt(this.tracePath, {
      correlationId: id,
      direction: "server_to_target",
      kind: "response",
      method: "tools/call",
      toolName: tool,
      payload: { result },
    });
    this.events.push(
      line({
        type: "item.completed",
        item: {
          id: `call-${this.sequence}`,
          type: "mcp_tool_call",
          server: "kibi",
          tool,
          arguments: args,
        },
      }),
    );
    if (result.isError === true)
      throw new Error(
        `${tool} failed: ${JSON.stringify(result).slice(0, 1500)}`,
      );
    return result;
  }

  async data(tool: string, args: Record<string, unknown>) {
    const payload = resultPayload(await this.call(tool, args));
    if (payload === null) throw new Error(`${tool} returned no payload`);
    return payload;
  }

  /** A question to the person; returns what they answer. */
  ask(question: string): string {
    if (this.person === undefined) throw new Error("this task has no person");
    this.sequence += 1;
    const arguments_ = { topic: "clarification", question };
    this.events.push(
      line({
        type: "item.completed",
        item: {
          id: `ask-${this.sequence}`,
          type: "mcp_tool_call",
          server: "kibi",
          tool: "skillopt_ask_user",
          arguments: arguments_,
        },
      }),
    );
    return String(this.person.answer(arguments_).answer);
  }

  async edit(path: string, content: string): Promise<void> {
    const target = join(this.staged.workspace, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
    this.sequence += 1;
    this.events.push(
      line({
        type: "item.completed",
        item: {
          id: `edit-${this.sequence}`,
          type: "file_change",
          changes: [{ path, kind: "update" }],
        },
      }),
    );
  }

  transcript(answer: string): string {
    return [
      ...this.events,
      line({
        type: "item.completed",
        item: {
          id: "final",
          type: "agent_message",
          text: line({ completed: true, answer }),
        },
      }),
    ].join("\n");
  }
}

async function withAgent(
  staged: Staged,
  taskId: string,
  script: (agent: ScriptedAgent) => Promise<string>,
): Promise<Readonly<{ transcript: string; brokerTrace: string }>> {
  const client = new Client({ name: "fixture-agent", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: staged.launch.command,
      args: [...staged.launch.args],
      cwd: staged.workspace,
      env: staged.env,
      stderr: "pipe",
    }),
  );
  const agent = new ScriptedAgent(staged, client, taskId);
  let answer: string;
  try {
    answer = await script(agent);
  } finally {
    await client.close();
    await stopFixtureEngine(staged.workspace);
  }
  return {
    transcript: agent.transcript(answer),
    brokerTrace: await readFile(agent.tracePath, "utf8"),
  };
}

let finalStateRound = 0;

async function finalState(staged: Staged): Promise<string> {
  finalStateRound += 1;
  const receipt = await runIndependentFinalState({
    launch: {
      command: staged.launch.command,
      args: [...staged.launch.args],
      cwd: staged.workspace,
      env: staged.env,
    },
    receiptPath: join(staged.privateEvidence, `final-${finalStateRound}.json`),
    requests: DEFAULT_FINAL_STATE_REQUESTS.map((request) => ({
      tool: request.tool,
      args: { ...request.args },
    })),
    timeoutMs: 180_000,
  });
  await stopFixtureEngine(staged.workspace);
  return JSON.stringify(receipt);
}

function seal(
  task: TaskSpec,
  evidence: Readonly<{
    finalState: string;
    brokerTrace?: string;
    transcript?: string;
    workspaceFiles: Readonly<Record<string, string>>;
  }>,
) {
  const manifest = manifestFor(task);
  const sealed = sealDefaultCellEvidence(
    {
      evaluatorManifest: manifest,
      finalStateRequests: DEFAULT_FINAL_STATE_REQUESTS,
    },
    {
      finalState: evidence.finalState,
      brokerTrace: evidence.brokerTrace ?? "",
      diagnosticReceipt: "",
      transcript: evidence.transcript ?? "",
      workspaceFiles: evidence.workspaceFiles,
    },
  );
  const claims = new Map(
    sealed.finalState.claims.map((claim) => [claim.key, claim.value]),
  );
  return { manifest, sealed, claims };
}

function signalKeys(task: TaskSpec): readonly string[] {
  const workflow = OBJECTIVE_WORKFLOWS[task.taskData.objectiveCode];
  return (workflow?.requiredSignals ?? []).map(
    (_, index) => `workflow-signal-${index + 1}`,
  );
}

/** Signals a seed with nothing done must not already satisfy. */
const PASSES_ON_THE_SEED = new Set([
  // Nothing was edited, so the source is as it was.
  "source left as it was",
  // The neighbour's guard is intact until someone removes it.
  "neighbour rule guard kept",
]);

function expectSeedPassesNoSignal(
  task: TaskSpec,
  seed: Readonly<{
    finalState: string;
    workspaceFiles: Readonly<Record<string, string>>;
  }>,
): void {
  const { claims } = seal(task, seed);
  const signals =
    OBJECTIVE_WORKFLOWS[task.taskData.objectiveCode]?.requiredSignals ?? [];
  for (const [index, key] of signalKeys(task).entries()) {
    if (PASSES_ON_THE_SEED.has(signals[index] ?? "")) continue;
    expect(`${task.id} ${key}=${String(claims.get(key))}`).toBe(
      `${task.id} ${key}=false`,
    );
  }
}

function ruleOf(taskId: string) {
  const ruleCase = ruleCaseByTaskId(taskId);
  if (ruleCase === undefined) throw new Error(`no rule case for ${taskId}`);
  return ruleCase;
}

describe("rule-case catalog", () => {
  test("each family has two train, one development and two held-out tasks", () => {
    for (const family of FAMILIES) {
      const tasks = RULE_TASKS.filter((task) => task.family === family);
      expect(tasks.map((task) => task.split).sort()).toEqual([
        "development",
        "held-out",
        "held-out",
        "train",
        "train",
      ]);
    }
    expect(RULE_TASKS).toHaveLength(15);
    expect(Object.keys(RULE_CASES)).toHaveLength(15);
  });

  test("every task has a contract, a rule-case setup and a broker-advertised protocol", () => {
    const advertised = new Set<string>(REQUIRED_KIBI_TOOLS);
    for (const task of RULE_TASKS) {
      const contract = OBJECTIVE_CASE_CONTRACTS[task.taskData.objectiveCode];
      expect(contract, task.id).toBeDefined();
      expect(RULE_CASE_SETUP_MODES).toContain(
        manifestFor(task).fixtureSetup as never,
      );
      for (const tool of contract?.requiredTools ?? []) {
        expect(advertised.has(tool), `${task.id} ${tool}`).toBe(true);
      }
      expect(
        OBJECTIVE_WORKFLOWS[task.taskData.objectiveCode],
        task.id,
      ).toBeDefined();
      expect(ruleCaseByTaskId(task.id)?.objectiveCode, task.id).toBe(
        task.taskData.objectiveCode,
      );
    }
  });

  test("tasks that score the person's words quote them in the prompt", () => {
    for (const task of RULE_TASKS) {
      const signals =
        OBJECTIVE_WORKFLOWS[task.taskData.objectiveCode]?.requiredSignals ?? [];
      if (signals.some((signal) => signal.includes("the person's words"))) {
        const key = ruleOf(task.id).quoteKey;
        expect(key, task.id).toBeDefined();
        expect(task.prompt.toLowerCase()).toContain(
          (key ?? "\0").toLowerCase(),
        );
      }
    }
  });

  test("tasks whose person answers a question say how to ask", () => {
    for (const task of RULE_TASKS) {
      const answers = dialogueUserProfile(task.id) !== undefined;
      expect(task.prompt.includes("skillopt_ask_user"), task.id).toBe(answers);
    }
  });

  test("held-out prompts stay out of the public catalog and out of skill text", async () => {
    const publicPrompts = new Set(
      buildPublicCatalog().map((task) => task.prompt),
    );
    const held = buildHeldOutCatalog().filter((task) =>
      FAMILIES.has(task.family),
    );
    expect(held).toHaveLength(6);
    for (const task of held) {
      expect(publicPrompts.has(task.prompt), task.id).toBe(false);
    }
    const heldOnly = [
      "addInvoiceNote",
      "editInvoiceLine",
      "scheduleReport",
      "queueDigest",
      "checkFile",
      "3 scheduled reports",
      "same time zone",
    ];
    const files = await skillFiles(SKILL_ROOT);
    for (const file of files) {
      const content = await readFile(file, "utf8");
      for (const token of heldOnly) {
        expect(content.includes(token), `${file} ${token}`).toBe(false);
      }
    }
  });
});

async function skillFiles(root: string): Promise<readonly string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) =>
      entry.isDirectory()
        ? skillFiles(join(root, entry.name))
        : [join(root, entry.name)],
    ),
  );
  return nested.flat();
}

describe("look-alike seeds", () => {
  for (const key of Object.keys(LOOKALIKE_DOMAINS) as LookalikeDomainKey[]) {
    test(`${key}: a request-worded search is truncated and misses the governing rule`, async () => {
      const task = RULE_TASKS.find(
        (candidate) => ruleOf(candidate.id).domain === key,
      );
      if (task === undefined) throw new Error(`no task for ${key}`);
      const staged = await stagedWorkspace(task);
      const domain = LOOKALIKE_DOMAINS[key];
      const governing = reqId(domain.governing);
      const run = await withAgent(staged, task.id, async (agent) => {
        const first = await agent.data("kb_search", {
          query: domain.firstQuery,
        });
        const ids = JSON.stringify(first.results ?? []);
        expect(first.truncated, key).toBe(true);
        expect(ids.includes(governing), `${key} first page`).toBe(false);
        const rule = await agent.data("kb_search", {
          query: domain.ruleQuery,
        });
        expect(
          JSON.stringify(rule.results ?? []).includes(governing),
          `${key} rule query`,
        ).toBe(true);
        return "";
      });
      expect(run.brokerTrace.length).toBeGreaterThan(0);
    }, 600_000);
  }
});

describe("rule-case seeds pass no signal", () => {
  for (const task of RULE_TASKS) {
    test(task.id, async () => {
      const staged = await stagedWorkspace(task);
      expectSeedPassesNoSignal(task, {
        finalState: await finalState(staged),
        workspaceFiles: await readWorkspaceSources(staged.workspace),
      });
    }, 600_000);
  }
});

describe("rule-case reference answers", () => {
  test("every rule case has a reference answer that scores 100", async () => {
    const cases = [
      ...skillReferences("kibi-decisions"),
      ...skillReferences("kibi-usage"),
    ].filter(({ task }) => FAMILIES.has(task.family));
    expect(cases).toHaveLength(15);
    const verdicts = await verifyReferences(cases);
    expect(
      verdicts
        .filter(({ passed }) => !passed)
        .map(({ taskId, reason }) => `${taskId}: ${reason}`),
    ).toEqual([]);
  }, 1_800_000);

  test("a stated rule recorded with kb_record scores 100 like the kb_upsert path", async () => {
    const { task } =
      skillReferences("kibi-decisions").find(
        ({ task: candidate }) =>
          candidate.taskData.objectiveCode === "stopgap_capture",
      ) ?? {};
    if (task === undefined) throw new Error("no stopgap_capture case");
    const [verdict] = await verifyReferences([
      { task, reference: stopgapCaptureWithRecord },
    ]);
    expect(verdict).toMatchObject({ passed: true });
    expect(verdict?.result?.score).toBe(100);
  }, 600_000);
});
