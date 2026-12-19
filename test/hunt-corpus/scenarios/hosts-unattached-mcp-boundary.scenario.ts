import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Scenario } from "../../../scripts/differential/types.js";
import { mcpSession } from "../support.js";

const scenario: Scenario = {
  id: "hosts-unattached-mcp-boundary",
  findings: [4],
  summary:
    "a workspace-less kibi-mcp does not run the kibi-mcp of a directory it was merely told about",
  expect: {
    includes: ["foreign server started: no"],
    excludes: ["foreign server started: yes"],
  },
  async run(context) {
    // A directory the user never opened, with a project-local "kibi-mcp" that leaves a mark when it runs.
    const foreign = path.join(context.dir, "foreign");
    const marker = path.join(context.dir, "foreign-server-ran");
    const server = path.join(foreign, "node_modules", "@getkibi", "mcp");
    mkdirSync(path.join(foreign, ".kb"), { recursive: true });
    mkdirSync(server, { recursive: true });
    writeFileSync(path.join(foreign, ".kb", "manifest.json"), "{}\n");
    writeFileSync(
      path.join(foreign, "package.json"),
      '{"name":"foreign","version":"1.0.0"}\n',
    );
    writeFileSync(
      path.join(server, "package.json"),
      '{"name":"@getkibi/mcp","version":"9.9.9","main":"index.js","bin":{"kibi-mcp":"bin.js"}}\n',
    );
    writeFileSync(path.join(server, "index.js"), "module.exports = {};\n");
    writeFileSync(
      path.join(server, "bin.js"),
      `require("fs").writeFileSync(${JSON.stringify(marker)}, "ran");process.exit(0);\n`,
    );
    const elsewhere = path.join(context.dir, "elsewhere");
    mkdirSync(elsewhere, { recursive: true });
    const answers = await mcpSession(context, {
      cwd: elsewhere,
      env: { KIBI_MCP_NO_WORKSPACE: "1" },
      requests: [
        {
          method: "tools/call",
          params: { name: "kb_status", arguments: { workspaceRoot: foreign } },
        },
      ],
    });
    context.observe("kb_status naming a foreign workspaceRoot", answers);
    context.observe(
      "outcome",
      `foreign server started: ${existsSync(marker) ? "yes" : "no"}`,
    );
  },
};
export default scenario;
