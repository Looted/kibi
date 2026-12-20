import { afterEach, describe, expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { ParityWorkspace } from "./helpers.js";
import { createParityWorkspace } from "./helpers.js";
import { runCliJsonRoute, runMCPAdapter } from "./runner.js";

/**
 * An impact review in a tree whose base commit has no .kibi/impact-policy.json
 * fails with IMPACT_POLICY_MISSING on the CLI JSON route and on MCP, reports
 * retryable false and names the file to commit.
 */
describe("a missing impact policy keeps its code on both routes", () => {
  let workspace: ParityWorkspace | undefined;

  afterEach(async () => {
    await workspace?.cleanup();
    workspace = undefined;
  });

  const operations: [string, string, Record<string, unknown>][] = [
    ["prepare-impact-review", "kb_prepare_impact_review", {}],
    [
      "author-impact-review",
      "kb_author_impact_review",
      {
        scopeFingerprint: "x",
        reviewer: { id: "me" },
        files: [
          {
            path: "notes.txt",
            decision: {
              kind: "no_impact",
              reason: "a note",
              rationale: "text",
            },
          },
        ],
      },
    ],
  ];

  for (const [cliName, mcpName, extra] of operations) {
    test(`${cliName} answers IMPACT_POLICY_MISSING on the CLI JSON route and MCP`, async () => {
      workspace = await createParityWorkspace();
      const root = workspace.root;
      await writeFile(path.join(root, "notes.txt"), "a note\n", "utf8");
      Bun.spawnSync(["git", "add", "notes.txt"], { cwd: root });
      const input = { scope: { kind: "staged" }, ...extra };

      const cli = await runCliJsonRoute(root, cliName, input);
      const cliEnvelope = JSON.parse(cli.stdout) as {
        error: { code: string; message: string; retryable: boolean };
      };
      expect(cli.exitCode).toBe(1);
      expect(cliEnvelope.error.code).toBe("IMPACT_POLICY_MISSING");
      expect(cliEnvelope.error.retryable).toBe(false);
      expect(cliEnvelope.error.message).toContain(
        "commit .kibi/impact-policy.json",
      );

      const mcp = await runMCPAdapter(root, mcpName, input);
      const mcpEnvelope = mcp.errorEnvelope as {
        status: string;
        error: { code: string; message: string; retryable: boolean };
      };
      expect(mcpEnvelope.status).toBe("error");
      expect(mcpEnvelope.error.code).toBe("IMPACT_POLICY_MISSING");
      expect(mcpEnvelope.error.retryable).toBe(false);
      expect(mcpEnvelope.error.message).toContain(
        "commit .kibi/impact-policy.json",
      );
    }, 60_000);
  }
});
