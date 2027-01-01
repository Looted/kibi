import { afterEach, describe, expect, it } from "bun:test";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  createOnboardingPlugin,
  loadVerifiedKlomBundle,
} from "../src/index.js";

const packageRoot = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);
const MODEL = "assets/klom-v1.int8.bin";

const dirs: string[] = [];
function installedCopy(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "klom-load-"));
  dirs.push(dir);
  mkdirSync(path.join(dir, "assets"));
  for (const file of ["integrity.json", MODEL, "assets/parity.json"])
    cpSync(path.join(packageRoot, file), path.join(dir, file));
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

const harvest = (dir: string) =>
  createOnboardingPlugin(
    dir,
    "0.0.0",
  ).capabilities.onboardingHarvester?.harvest({
    symbols: [],
    testBlocks: [],
    requirements: [],
  } as never);

describe("asset integrity when the plugin loads its model", () => {
  it("loads an installed copy whose assets match", () => {
    expect(() => loadVerifiedKlomBundle(installedCopy())).not.toThrow();
  });

  it("refuses a model changed after installation", async () => {
    const dir = installedCopy();
    const model = readFileSync(path.join(dir, MODEL));
    model[model.length - 1] = (model[model.length - 1] as number) ^ 1;
    writeFileSync(path.join(dir, MODEL), model);
    await expect(async () => await harvest(dir)).toThrow(/SHA-256 mismatch/);
  });

  it("refuses an asset that is gone", () => {
    const dir = installedCopy();
    rmSync(path.join(dir, "assets/parity.json"));
    expect(() => loadVerifiedKlomBundle(dir)).toThrow(/missing on disk/);
  });

  it("refuses a bundle whose manifest does not list the model", () => {
    const dir = installedCopy();
    writeFileSync(path.join(dir, "integrity.json"), '{"files":[]}');
    expect(() => loadVerifiedKlomBundle(dir)).toThrow(/does not list/);
  });
});
