import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { SkillOptStepResult } from "../optimize";
import { resolveIsolationArtifactRoot } from "./artifact-root";
import {
  CodexOptimizerError,
  type CodexOptimizerOptions,
  completeSkillOptStep,
  validateBaselineInsertionSource,
} from "./codex-optimizer";
import { createIsolationWorkspace } from "./isolation-workspace";
import {
  buildOpencodeExecArgv,
  openOpencodeSession,
  opencodeConfig,
  opencodeConfigPath,
  opencodeJsonAnswer,
  opencodeLastMessage,
  resolveOpencodeExecutable,
} from "./opencode-host";
import { runBoundedProcess } from "./process";

/**
 * The SkillOpt optimizer step on the OpenCode CLI. Prompts, the format
 * repair, failure evidence and accepted output are shared with the Codex
 * step; only the model call differs. The optimizer gets no tools and no MCP
 * server: it sees only the prompt and answers with a `{ body }` JSON object,
 * which OpenCode cannot enforce with a schema, so a code fence or surrounding
 * prose is stripped and anything else goes through the shared format repair.
 */
export async function runOpencodeSkillOptStep(
  options: CodexOptimizerOptions,
): Promise<SkillOptStepResult> {
  if (options.baselineInsertion !== undefined) {
    await validateBaselineInsertionSource(options);
  }
  const env = options.env ?? process.env;
  const workspace = await createIsolationWorkspace({
    artifactRoot: resolveIsolationArtifactRoot(
      resolve(options.artifactRoot, "optimizer-runtime"),
      options.sourceWorktree,
    ),
    runId: `${options.runId}-${options.request.skill}-${options.request.step}`,
    role: "optimizer",
  });
  try {
    const opencodeExecutable =
      options.codexExecutable ?? (await resolveOpencodeExecutable(env));
    const argv = buildOpencodeExecArgv({
      opencodeExecutable,
      role: "optimizer",
      env,
    });
    const timeoutMs = options.timeoutMs ?? 15 * 60 * 1000;
    const session = await openOpencodeSession({
      env,
      role: "optimizer",
      opencodeExecutable,
      privateConfigDir: workspace.codexHome,
      sandboxHome: workspace.sandboxHome,
    });
    try {
      await writeFile(
        opencodeConfigPath(workspace.codexHome),
        JSON.stringify(
          opencodeConfig({
            role: "optimizer",
            tools: "none",
            env,
            workspaceRoot: workspace.target,
            deniedRoots: [],
          }),
        ),
        { mode: 0o600 },
      );
      return await completeSkillOptStep(options, async (stdin) => {
        const result = await runBoundedProcess({
          argv,
          cwd: workspace.target,
          env: session.env,
          timeoutMs,
          stdin,
        });
        return {
          result,
          lastMessage: opencodeJsonAnswer(opencodeLastMessage(result.stdout)),
        };
      });
    } finally {
      await session.finalize();
    }
  } catch (error) {
    if (error instanceof CodexOptimizerError) throw error;
    throw new CodexOptimizerError(
      error instanceof Error ? error.message : "optimizer_failed",
    );
  } finally {
    await workspace.cleanup();
  }
}
