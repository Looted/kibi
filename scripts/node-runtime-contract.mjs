// The checks node-runtime-contract-smoke.mjs makes on how it was invoked: its
// arguments and the runtime under it.
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(HERE, "..");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * @param {{
 *   globals?: { Bun?: unknown },
 *   nodeVersion?: string,
 *   expectedMajor?: number,
 * }} [options]
 */
export function assertPureNodeRuntime({
  globals = globalThis,
  nodeVersion = process.versions.node,
  expectedMajor,
} = {}) {
  assert(
    typeof globals.Bun === "undefined",
    "node-runtime-contract-smoke must execute under Node.js, not Bun",
  );
  const major = Number.parseInt(String(nodeVersion).split(".")[0] ?? "0", 10);
  assert(
    Number.isInteger(major) && major >= 22,
    `Expected Node.js >= 22, got ${nodeVersion}`,
  );
  if (expectedMajor !== undefined) {
    assert(
      major === expectedMajor,
      `Expected Node.js major ${expectedMajor}, got ${nodeVersion}`,
    );
  }
  return major;
}

export function parseSmokeArgs(argv) {
  let packagesDir;
  let expectedMajor;
  let repoRoot = DEFAULT_REPO_ROOT;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--tarballs") {
      packagesDir = argv[++index];
    } else if (arg === "--expect-node-major") {
      const raw = argv[++index];
      const parsed = Number.parseInt(String(raw ?? ""), 10);
      assert(
        Number.isInteger(parsed) && parsed >= 22,
        `Invalid --expect-node-major: ${raw}`,
      );
      expectedMajor = parsed;
    } else if (arg === "--repo-root") {
      repoRoot = argv[++index];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  assert(
    typeof packagesDir === "string" && packagesDir.length > 0,
    "Usage: node-runtime-contract-smoke.mjs --tarballs <packages dir> [--expect-node-major <22|24>]",
  );
  return {
    packagesDir: path.resolve(packagesDir),
    expectedMajor,
    repoRoot: path.resolve(repoRoot),
  };
}
