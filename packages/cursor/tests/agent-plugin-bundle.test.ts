import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAgentPluginHookBundle,
  buildAgentPluginMcpLauncher,
} from "../scripts/build-agent-plugin";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("the committed hook bundle matches the source (no drift)", () => {
  const target = mkdtempSync(path.join(tmpdir(), "kibi-agent-bundle-"));
  try {
    buildAgentPluginHookBundle(target);
    const built = readFileSync(path.join(target, "bin/hook-runner.mjs"));
    const committed = readFileSync(
      path.join(packageRoot, "agent-plugin/bin/hook-runner.mjs"),
    );
    expect(built.equals(committed)).toBe(true);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test("the committed MCP launcher matches its sources (no drift)", () => {
  const target = mkdtempSync(path.join(tmpdir(), "kibi-agent-bundle-"));
  try {
    mkdirSync(path.join(target, "bin"));
    buildAgentPluginMcpLauncher(path.resolve(packageRoot, "../.."), target);
    for (const name of ["mcp-launcher.mjs", "kibi-mcp-launcher.cjs"]) {
      const built = readFileSync(path.join(target, "bin", name));
      const committed = readFileSync(
        path.join(packageRoot, "agent-plugin/bin", name),
      );
      expect(built.equals(committed)).toBe(true);
    }
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});
