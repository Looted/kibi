import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPiHarness } from "../../packages/pi/tests/harness";
import type { HostSession } from "./drivers";
import { FIRM_FILE, SOURCE_FILE, createWorkspace } from "./workspace";

/**
 * Pi through its extension's event handlers. A tool call runs both of them:
 * the model reads what either said in the call's result.
 */
export async function openPiSession(options?: {
  root?: string;
}): Promise<HostSession> {
  const root = options?.root ?? createWorkspace();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    KIBI_CONFIRM_FIRM_EDITS: "1",
  };
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  const stateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-matrix-pi-"));
  const pi = createPiHarness({
    cwd: root,
    env,
    stateRoot,
    sessionId: `matrix-pi-${path.basename(root)}`,
  });
  const beforeRun = async (): Promise<string> =>
    (await pi.beforeRun())?.content ?? "";
  const call = (tool: string, input: Record<string, unknown>) =>
    pi.tool(tool, input);
  const change = { oldText: "1", newText: "2" };
  return {
    root,
    sessionStart: async () => {
      await pi.start();
      return beforeRun();
    },
    prompt: async (text) => {
      await pi.input(text);
      return beforeRun();
    },
    read: () => call("read", { path: FIRM_FILE }),
    editFirm: () => call("write", { path: FIRM_FILE, content: "" }),
    changeLevel: () =>
      call("bash", { command: "npx kibi init --level remember" }),
    editSource: () => call("edit", { path: SOURCE_FILE, edits: [change] }),
    mcp: (operation, payload) => call(`mcp__kibi__${operation}`, payload),
    shell: (command) => call("bash", { command }),
    stop: async () => {
      const result = await pi.settle();
      return (result?.entries ?? [])
        .map((entry: { content: string }) => entry.content)
        .join("\n");
    },
    close: () => fs.rmSync(stateRoot, { recursive: true, force: true }),
  };
}
