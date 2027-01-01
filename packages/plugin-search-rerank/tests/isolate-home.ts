/**
 * Keeps a test away from the user's real cache: the home directory is a
 * temporary one while a test runs, so that even code that ignores the cache
 * variable a test sets cannot write under the real one.
 */
import { afterEach, beforeEach, spyOn } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { cacheDirectory } from "../src/store.js";

const REAL_HOME = os.homedir();
const VARIABLES = ["HOME", "USERPROFILE", "XDG_CACHE_HOME"] as const;

export function isolateHome(): void {
  let home = "";
  let homedir: ReturnType<typeof spyOn> | undefined;
  const before = new Map<string, string | undefined>();
  beforeEach(() => {
    home = mkdtempSync(path.join(os.tmpdir(), "rerank-home-"));
    for (const name of VARIABLES) before.set(name, process.env[name]);
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    process.env.XDG_CACHE_HOME = path.join(home, ".cache");
    // Bun reads the home directory once, so the variable alone is not enough.
    homedir = spyOn(os, "homedir").mockReturnValue(home);
    const real = path.join(REAL_HOME, ".cache");
    for (const env of [{}, process.env])
      if (cacheDirectory(env).startsWith(`${real}${path.sep}`))
        throw new Error(`a test would use the real cache under ${real}`);
  });
  afterEach(() => {
    homedir?.mockRestore();
    for (const [name, value] of before)
      if (value === undefined) Reflect.deleteProperty(process.env, name);
      else process.env[name] = value;
    rmSync(home, { recursive: true, force: true });
  });
}
