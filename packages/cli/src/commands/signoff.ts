import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { InputError } from "../cli-errors.js";
import type { RuntimeOperationSpec } from "../public/operations/runtime-types.js";
import {
  coverageSpec,
  withFullListing,
} from "../public/operations/specs/reporting.js";
import {
  certificateRejectionLines,
  earliestUnmetGate,
} from "../report/html-report.js";
import {
  ASSUME_INPUT_EXAMPLE,
  parseAssumptionsInput,
  writeAssumptions,
} from "../signoff/assumption-input.js";
import {
  type SignoffCollectDeps,
  type SignoffScope,
  collectChangeDecisions,
  collectSignoffQuestions,
  collectSignoffSummary,
  parseSignoffQuestionsInput,
} from "../signoff/collect.js";
import {
  parseDecisionApprovalsInput,
  writeDecisionApprovals,
} from "../signoff/decision-approvals.js";
import { renderSignoffHtml } from "../signoff/html.js";
import {
  renderQuestionsMarkdownBody,
  renderSignoffChatMarkdown,
  renderSignoffMarkdown,
  renderSummaryMarkdownBody,
} from "../signoff/markdown.js";
import {
  SIGNOFF_LATEST_HTML,
  SIGNOFF_LATEST_JSON,
  SIGNOFF_LATEST_MARKDOWN,
  type SignoffEvidenceFloor,
  type SignoffProof,
  type SignoffView,
} from "../signoff/model.js";
import { assertGitWorkspace } from "../vcs/git-boundary.js";
import { openReport } from "./report.js";

export type SignoffOptions = Readonly<{
  staged?: boolean;
  questions?: string;
  approve?: string;
  assume?: string;
  format?: string;
  output?: string;
  open?: boolean;
  proof?: boolean;
}>;

export type SignoffCommandDeps = SignoffCollectDeps &
  Readonly<{
    cwd?: () => string;
    readStdin?: () => string;
    write?: (text: string) => void;
    writeNote?: (text: string) => void;
    env?: NodeJS.ProcessEnv;
    openReport?: (filePath: string) => Promise<void>;
  }>;

const FORMATS = new Set(["chat", "md", "html", "json"]);

/** Sets the default signoff format for a host (`chat`, `md`, `html`, `json`). */
export const SIGNOFF_FORMAT_ENV = "KIBI_SIGNOFF_FORMAT";

/**
 * The format `kibi signoff` prints when `--format` is not given. A fenced
 * block only helps where a host renderer draws it (the OpenCode TUI, which
 * sets KIBI_SIGNOFF_FORMAT=md for its shell); every other host renders
 * assistant or message Markdown directly and shows a fence as code, so the
 * default is the unfenced `chat` Markdown.
 */
export function defaultSignoffFormat(env: NodeJS.ProcessEnv): string {
  const configured = env[SIGNOFF_FORMAT_ENV]?.trim().toLowerCase();
  return configured && FORMATS.has(configured) ? configured : "chat";
}

async function writeAtomically(filePath: string, contents: string) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${randomUUID()}.tmp`,
  );
  try {
    // writeFile encodes a string as UTF-8.
    await writeFile(temporary, contents);
    await rename(temporary, filePath);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

function signoffFloor(
  value: unknown,
): { evidenceFloor: SignoffEvidenceFloor } | Record<string, never> {
  const floor = record(value);
  return typeof floor.required === "string" &&
    floor.required !== "unverified" &&
    typeof floor.status === "string"
    ? {
        evidenceFloor: {
          required: floor.required,
          source: typeof floor.source === "string" ? floor.source : "explicit",
          status: floor.status,
        },
      }
    : {};
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Proof state per requirement from the requirement coverage report. */
async function loadProof(): Promise<ReadonlyMap<string, SignoffProof>> {
  const { createCliRuntime } = await import("../runtime/cli-runtime.js");
  const runtime = createCliRuntime();
  const spec = coverageSpec as RuntimeOperationSpec<unknown, unknown>;
  const context = await runtime.open(spec);
  let result: Awaited<ReturnType<typeof coverageSpec.execute>>;
  try {
    result = await coverageSpec.execute(
      withFullListing({
        by: "req",
        tags: [],
        includePassing: true,
        includeTransitive: true,
        limit: 100_000,
        offset: 0,
      }),
      context,
    );
  } catch (error) {
    await runtime.close(context, { status: "error", error });
    throw error;
  }
  const rows = (result.structuredContent?.rows ?? []) as readonly Record<
    string,
    unknown
  >[];
  await runtime.close(context, { status: "success", result: rows.length });
  const proof = new Map<string, SignoffProof>();
  for (const row of rows) {
    if (typeof row.id !== "string") continue;
    const conflicts = (record(record(row.proofStages).contradictions)
      .conflicts ?? []) as unknown[];
    proof.set(row.id, {
      status: typeof row.proofStatus === "string" ? row.proofStatus : "missing",
      gate: earliestUnmetGate(row),
      testCount: typeof row.testCount === "number" ? row.testCount : 0,
      ...(typeof row.evidenceLevel === "string"
        ? { evidenceLevel: row.evidenceLevel }
        : {}),
      ...signoffFloor(row.evidenceFloor),
      ...(certificateRejectionLines(row).length > 0
        ? { certificateRejections: certificateRejectionLines(row) }
        : {}),
      contradictions: conflicts
        .map(record)
        .filter((conflict) => conflict.status === "contradiction")
        .map((conflict) =>
          typeof conflict.reason === "string"
            ? conflict.reason
            : "Two current requirements encode incompatible claims.",
        ),
    });
  }
  return proof;
}

function readInputSource(
  what: string,
  example: string,
  flag: string,
  source: string,
  cwd: string,
  readStdin: () => string,
): string {
  try {
    return source === "-"
      ? readStdin()
      : readFileSync(path.resolve(cwd, source), "utf8");
  } catch (error) {
    const reason =
      (error as NodeJS.ErrnoException | null)?.code === "ENOENT"
        ? "it does not exist"
        : error instanceof Error
          ? error.message
          : String(error);
    throw new InputError(
      "INPUT_READ_FAILED",
      source === "-"
        ? `Unable to read the ${what} from standard input: ${reason}. Pipe the JSON in, for example: echo '${example}' | kibi signoff ${flag} -`
        : `Unable to read the ${what} file '${source}': ${reason}. Pass the path of a JSON file (${example}), or - to read standard input.`,
    );
  }
}

function readQuestionsSource(
  source: string,
  cwd: string,
  readStdin: () => string,
): string {
  return readInputSource(
    "questions",
    '{"questions":[{"statement":"..."}]}',
    "--questions",
    source,
    cwd,
    readStdin,
  );
}

/**
 * `kibi signoff --approve`: record the person's answer to each decision only
 * they make (a moved Kibi level, a lowered required_evidence), as one file
 * per decision under `.kb/decision-approvals/`. The input quotes the
 * person's own words; an approval without the person's name or words is
 * refused. `kibi check --staged` blocks the commit of such a change until a
 * staged or committed approval matches it, so stage the files it prints.
 */
export function approveDecisionsCommand(
  source: string,
  deps: SignoffCommandDeps = {},
): string[] {
  const cwd = (deps.cwd ?? (() => process.cwd()))();
  const write = deps.write ?? ((text: string) => process.stdout.write(text));
  const approvals = parseDecisionApprovalsInput(
    readInputSource(
      "approvals",
      '{"approvals":[{"kind":"level","from":"test","to":"remember","approvedBy":"...","ref":"..."}]}',
      "--approve",
      source,
      cwd,
      deps.readStdin ?? (() => readFileSync(0, "utf8")),
    ),
    (deps.now ?? (() => new Date()))(),
  );
  const written = writeDecisionApprovals(cwd, approvals);
  write(
    `Recorded ${written.length === 1 ? "1 approval" : `${written.length} approvals`}:\n${written.map((file) => `  ${file}`).join("\n")}\nStage them (git add) with the change they approve.\n`,
  );
  return written;
}

/**
 * `kibi signoff --assume`: record the agent's own choice where only the person
 * decides and no code edit carries it, as open assumptions under
 * `.kb/assumptions/`. Stage the files it prints with the change.
 */
export function assumeDecisionsCommand(
  source: string,
  deps: SignoffCommandDeps = {},
): string[] {
  const cwd = (deps.cwd ?? (() => process.cwd()))();
  const write = deps.write ?? ((text: string) => process.stdout.write(text));
  const raw = readInputSource(
    "assumptions",
    ASSUME_INPUT_EXAMPLE,
    "--assume",
    source,
    cwd,
    deps.readStdin ?? (() => readFileSync(0, "utf8")),
  );
  const written = writeAssumptions(
    cwd,
    parseAssumptionsInput(
      raw,
      cwd,
      collectChangeDecisions(cwd),
      (deps.now ?? (() => new Date()))(),
    ),
  );
  write(
    `Recorded ${written.length === 1 ? "1 assumption" : `${written.length} assumptions`}:\n${written.map((file) => `  ${file}`).join("\n")}\nStage them (git add) with the change. They are yours, not the person's approval: carry on, end your final message with each question, and open no pull request until they answer.\n`,
  );
  return written;
}

/**
 * `kibi signoff`: print the requirements signoff view for the current change
 * (or, with `--questions`, the decisions the agent asks the person to
 * confirm) as chat Markdown, a fenced Markdown block, HTML or JSON, and keep the latest view
 * in `.kb/briefs/signoff/` (latest.json, latest.md, latest.html) for editor
 * plugins.
 */
export async function signoffCommand(
  options: SignoffOptions,
  deps: SignoffCommandDeps = {},
): Promise<SignoffView> {
  const format = (
    options.format ?? defaultSignoffFormat(deps.env ?? process.env)
  )
    .trim()
    .toLowerCase();
  if (!FORMATS.has(format)) {
    throw new InputError(
      "VALIDATION_FAILED",
      `Unknown signoff format "${options.format}": use chat, md, html or json`,
    );
  }
  const cwd = (deps.cwd ?? (() => process.cwd()))();
  const write = deps.write ?? ((text: string) => process.stdout.write(text));
  const scope: SignoffScope = options.staged ? "staged" : "working";
  if (options.questions === undefined)
    assertGitWorkspace(cwd, "change_signoff", "kibi signoff");

  const view: SignoffView =
    options.questions !== undefined
      ? collectSignoffQuestions(
          cwd,
          parseSignoffQuestionsInput(
            readQuestionsSource(
              options.questions,
              cwd,
              deps.readStdin ?? (() => readFileSync(0, "utf8")),
            ),
          ),
          deps.now,
        )
      : await collectSignoffSummary(cwd, scope, {
          ...(deps.git ? { git: deps.git } : {}),
          ...(deps.loadAffected ? { loadAffected: deps.loadAffected } : {}),
          ...(deps.now ? { now: deps.now } : {}),
          ...(options.proof === false
            ? {}
            : { loadProof: deps.loadProof ?? loadProof }),
        });

  const html = renderSignoffHtml(view);
  await writeAtomically(
    path.join(cwd, SIGNOFF_LATEST_JSON),
    `${JSON.stringify(view, null, 2)}\n`,
  );
  await writeAtomically(
    path.join(cwd, SIGNOFF_LATEST_MARKDOWN),
    `${
      view.kind === "summary"
        ? renderSummaryMarkdownBody(view, Number.POSITIVE_INFINITY)
        : renderQuestionsMarkdownBody(view)
    }\n`,
  );
  await writeAtomically(path.join(cwd, SIGNOFF_LATEST_HTML), html);

  if (format === "json") {
    write(`${JSON.stringify(view, null, 2)}\n`);
  } else if (format === "md") {
    write(renderSignoffMarkdown(view));
  } else if (format === "chat") {
    write(`${renderSignoffChatMarkdown(view)}\n`);
    // The page path goes to stderr so stdout stays pasteable as the reply.
    (deps.writeNote ?? ((text: string) => process.stderr.write(text)))(
      `Kibi signoff page: ${path.join(cwd, SIGNOFF_LATEST_HTML)} (publish it as a rendered page, such as a Claude Artifact, when the host has a page tool; an attached .html file shows as raw source in chat apps)\n`,
    );
  } else {
    const target = options.output?.trim()
      ? path.resolve(cwd, options.output.trim())
      : path.join(cwd, SIGNOFF_LATEST_HTML);
    if (target !== path.join(cwd, SIGNOFF_LATEST_HTML)) {
      await writeAtomically(target, html);
    }
    write(`Kibi signoff page written to ${target}\n`);
    if (options.open === true) {
      await (deps.openReport ?? openReport)(target);
      write("Opened the signoff page in the default browser\n");
    }
  }
  return view;
}
