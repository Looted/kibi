import { spawn } from "node:child_process";
import path from "node:path";
import {
  type AwkwardRepo,
  createAwkwardRepo,
  writeRequirement,
} from "../../packages/cli/tests/helpers/awkward-workspace.js";
import type {
  CliResult,
  RunOptions,
  ScenarioContext,
} from "../../scripts/differential/types.js";

/** A git repository with `kibi init` run, driven through one side's CLI. */
export type Project = Readonly<{
  repo: AwkwardRepo;
  /** `kibi <args>` from the project root. */
  kibi(args: readonly string[], options?: RunOptions): Promise<CliResult>;
  /** `kibi <route> --input -` with a JSON payload. */
  route(
    route: string,
    payload: unknown,
    options?: RunOptions,
  ): Promise<CliResult>;
  sync(): Promise<CliResult>;
}>;

export async function newProject(
  context: ScenarioContext,
  name = "project",
  options: Readonly<{ level?: string }> = {},
): Promise<Project> {
  const repo = createAwkwardRepo(path.join(context.dir, name));
  const kibi = (
    args: readonly string[],
    run: RunOptions = {},
  ): Promise<CliResult> => context.kibi(args, { cwd: repo.root, ...run });
  await kibi(["init"]);
  if (options.level !== undefined) {
    const setup = JSON.parse(repo.read(".kb/setup.json")) as Record<
      string,
      unknown
    >;
    setup.level = options.level;
    repo.write(".kb/setup.json", `${JSON.stringify(setup, null, 2)}\n`);
  }
  return {
    repo,
    kibi,
    route: (route, payload, run) =>
      kibi([route, "--input", "-"], { input: JSON.stringify(payload), ...run }),
    sync: () => kibi(["sync"]),
  };
}

export { writeRequirement };

/** One line per command: exit status and the part of its output a reader needs. */
export function outcome(result: CliResult): string {
  const status = result.timedOut ? "timed out" : `exit ${result.code}`;
  return `${status}\n${[result.stdout, result.stderr].filter((text) => text.trim() !== "").join("\n")}`.trim();
}

/** A requirement, one symbol that implements it, committed and synced. */
export async function seedImplementation(
  project: Project,
  seed: Readonly<{
    id: string;
    title: string;
    statement: string;
    symbolId: string;
    symbolTitle: string;
    sourceFile: string;
    source: string;
    frontMatter?: readonly string[];
  }>,
): Promise<void> {
  const { repo } = project;
  writeRequirement(repo, {
    id: seed.id,
    title: seed.title,
    statement: seed.statement,
    frontMatter: seed.frontMatter,
  });
  repo.write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: ${seed.symbolId}\n    title: ${seed.symbolTitle}\n    sourceFile: ${seed.sourceFile}\n    relationships:\n      - type: implements\n        target: ${seed.id}\n`,
  );
  repo.write(seed.sourceFile, seed.source);
  repo.commitAll("base");
  await project.sync();
}

/** Records a firm requirement the way a person's words would, with its code. */
export async function recordFirm(
  project: Project,
  input: Readonly<{
    statement: string;
    why: string;
    quote: string;
    symbol: string;
    source: string;
    file?: string;
  }>,
): Promise<CliResult> {
  const file = input.file ?? "src/quota.ts";
  project.repo.write(file, input.source);
  return project.route("record", {
    statement: input.statement,
    why: input.why,
    saidBy: "user",
    quote: input.quote,
    code: [`${file}:${input.symbol}`],
  });
}

export const REFUND_CAP = {
  id: "REQ-customer-not-sent-more-than-five",
  statement: "A customer must not be sent more than five refunds per day.",
  why: "Finance wants refunds bounded to limit fraud loss across the day.",
  quote: "never more than five refunds a day per customer",
  symbol: "MAX_REFUNDS",
  source: "export const MAX_REFUNDS = 5;\n",
} as const;

/**
 * One MCP stdio session: sends `initialize`, then each request in turn,
 * waiting for its answer, then ends the server. Returns the answers as text.
 */
export async function mcpSession(
  context: ScenarioContext,
  options: Readonly<{
    cwd: string;
    env?: Readonly<Record<string, string | undefined>>;
    requests: readonly Readonly<{ method: string; params?: unknown }>[];
    timeoutMs?: number;
  }>,
): Promise<string> {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries({
    ...context.env,
    ...options.env,
  })) {
    if (value !== undefined) env[key] = value;
  }
  const child = spawn("node", [context.side.kibiMcp], {
    cwd: options.cwd,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const waiting = new Map<number, (message: string) => void>();
  let buffer = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    buffer += chunk;
    for (
      let newline = buffer.indexOf("\n");
      newline >= 0;
      newline = buffer.indexOf("\n")
    ) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      try {
        const message = JSON.parse(line) as { id?: number };
        if (typeof message.id === "number") waiting.get(message.id)?.(line);
      } catch {
        // not a JSON-RPC line
      }
    }
  });
  const answers: string[] = [];
  const send = (id: number, method: string, params: unknown): Promise<string> =>
    new Promise((resolve) => {
      const timer = setTimeout(
        () => resolve("(no answer)"),
        options.timeoutMs ?? 60_000,
      );
      waiting.set(id, (message) => {
        clearTimeout(timer);
        resolve(message);
      });
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
      );
    });
  try {
    await send(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "hunt-corpus", version: "0" },
    });
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
    );
    let id = 2;
    for (const request of options.requests) {
      answers.push(
        `${request.method}: ${await send(id, request.method, request.params ?? {})}`,
      );
      id += 1;
    }
  } finally {
    child.kill("SIGKILL");
  }
  return answers.join("\n");
}

/** The parts of a `kb_search` result the corpus reads. */
export type SearchData = Readonly<{
  results?: readonly { entity?: { id?: string }; line?: string }[];
  answer?: { governing?: readonly { id: string }[] };
  queryAnalysis?: {
    weak?: boolean;
    uncoveredTerms?: readonly string[];
    inferredSourceLocations?: readonly { path: string }[];
  };
  notes?: readonly string[];
}>;

/** `data` of a JSON route result, or undefined when stdout is not that. */
export function searchData(result: CliResult): SearchData | undefined {
  try {
    return (JSON.parse(result.stdout) as { data: SearchData }).data;
  } catch {
    return undefined;
  }
}
