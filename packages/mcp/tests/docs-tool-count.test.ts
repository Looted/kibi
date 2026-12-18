import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MCP_TOOL_ORDER } from "../src/tools-config";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The pages whose prose states how many tools the MCP catalog has. */
const PAGES = [
  "README.md",
  "docs/install.md",
  "docs/cli-reference.md",
  "docs/mcp-reference.md",
  "docs-site/content/connect-an-agent.md",
  "packages/cli/src/public/skills/kibi-usage/resources/operation-access.md",
  "packages/runtime/src/skills/kibi-usage/resources/operation-access.md",
];

describe("the tool count in the docs", () => {
  test.each(PAGES)("%s states the catalog's tool count", (page) => {
    const counts = [
      ...readFileSync(resolve(root, page), "utf8").matchAll(/\b(\d+) tools\b/g),
    ].map((match) => Number(match[1]));
    expect(counts.length).toBeGreaterThan(0);
    for (const count of counts) expect(count).toBe(MCP_TOOL_ORDER.length);
  });
});
