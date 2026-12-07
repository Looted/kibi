import { describe, expect, test } from "bun:test";

import { planBootstrapSpec } from "@getkibi/cli/operations";
import { handleKbPlanBootstrap } from "../../src/tools/plan-bootstrap.js";

// executable_for TEST-KIBI-BOOTSTRAP-PLAN-APPLY
describe("bootstrap MCP adapter", () => {
  test("delegates to the shared executor without changing the wire result", async () => {
    // Given: one exact input and a port-backed cold-start context.
    const input = {
      includeGenericMarkdown: false,
      bootstrapContext: { projectSummary: "Adapter parity" },
    };
    const context = {
      workspaceRoot: "/workspace/bootstrap-adapter",
      signal: new AbortController().signal,
      clock: () => new Date(0),
      fs: {
        readFile: async () => {
          throw new Error("missing");
        },
        writeFile: async () => undefined,
        mkdir: async () => undefined,
        stat: async () => {
          throw new Error("missing");
        },
        glob: async () => [],
      },
      git: {
        revParse: async () => "develop",
        showToplevel: async () => "/workspace/bootstrap-adapter",
        ignoredPaths: async () => [],
      },
    };

    // When: MCP and shared surfaces execute the same request.
    const [adapter, shared] = await Promise.all([
      handleKbPlanBootstrap(input, context),
      planBootstrapSpec.execute(input, context),
    ]);

    // Then: the adapter preserves the shared result exactly.
    expect(JSON.stringify(adapter)).toBe(JSON.stringify(shared));
  });
});
