/** An installed runtime of the binaries' sizes, as far as the cache shows. */
import { mkdirSync, truncateSync, writeFileSync } from "node:fs";
import path from "node:path";

import { RUNTIME_BINARIES, binaryPath } from "../src/config.js";
import { HOST_PLATFORM, runtimeEntry } from "../src/runtime-store.js";

export function sized(file: string, size: number): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "");
  truncateSync(file, size);
}

export function installFake(
  directory: string,
  platform = HOST_PLATFORM,
  entry = "exports.InferenceSession = {};",
): void {
  const root = path.join(directory, "node_modules", "onnxruntime-node");
  for (const [name, size] of Object.entries(RUNTIME_BINARIES[platform] ?? {}))
    sized(path.join(root, binaryPath(platform, name)), size);
  mkdirSync(path.dirname(runtimeEntry(directory)), { recursive: true });
  writeFileSync(runtimeEntry(directory), entry);
}
