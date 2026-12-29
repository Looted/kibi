import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isolatedCliSandboxEnv } from "../helpers/isolated-env.js";
import {
  type ParityWorkspace,
  createParityWorkspace,
} from "../parity/helpers.js";

const kibiBin = fileURLToPath(new URL("../../bin/kibi", import.meta.url));

describe("kb_upsert against a source lock another writer holds", () => {
  let workspace: ParityWorkspace;

  beforeAll(async () => {
    workspace = await createParityWorkspace();
  }, 60_000);

  afterAll(async () => {
    await workspace?.cleanup();
  });

  test("a holder owned by another user is waited for, not recovered", async () => {
    const lock = path.join(
      workspace.root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    mkdirSync(lock, { recursive: true });
    writeFileSync(
      path.join(lock, "owner.json"),
      JSON.stringify({ pid: process.pid, token: "other", acquiredAt: 1 }),
    );
    // Signalling another user's process answers EPERM; raise it for the
    // holder so the test does not depend on the user running it.
    const preload = path.join(workspace.root, "eperm-preload.js");
    writeFileSync(
      preload,
      `const kill = process.kill.bind(process);
process.kill = (pid, signal) => {
  if (pid !== ${process.pid}) return kill(pid, signal);
  throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
};
`,
    );

    const child = Bun.spawn(
      ["bun", "--preload", preload, kibiBin, "upsert", "--input", "-"],
      {
        cwd: workspace.root,
        env: isolatedCliSandboxEnv({ KIBI_WORKSPACE: workspace.root }),
        stdin: new Blob([
          JSON.stringify({
            type: "req",
            id: "REQ-WAITS",
            properties: { title: "Waits for the lock", status: "open" },
          }),
        ]),
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const output = `${stdout}\n${stderr}`;
    expect(exitCode, output).not.toBe(0);
    expect(output).toContain("SOURCE_MUTATION_LOCK_TIMEOUT");
    expect(output).not.toContain("SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED");
  }, 90_000);
});
