import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { useCoreModuleGoal } from "../../src/prolog/codec.js";
import {
  resolveSwipl,
  swiplChildEnv,
} from "../../src/prolog/swipl-resolver.js";

const CORE_SRC = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../core/src",
);

describe("useCoreModuleGoal", () => {
  test("asks the engine's kb.pl for the module of the same name", () => {
    expect(useCoreModuleGoal("/opt/a/kibi-core/src/checks.pl")).toBe(
      "kb:kb_use_core_module('checks.pl')",
    );
  });

  test("normalizes Windows separators and quotes the file name", () => {
    expect(useCoreModuleGoal("C:\\Users\\O'Hara\\core\\src\\it's.pl")).toBe(
      "kb:kb_use_core_module('it''s.pl')",
    );
  });

  test("a path with no directory names the file itself", () => {
    expect(useCoreModuleGoal("checks.pl")).toBe(
      "kb:kb_use_core_module('checks.pl')",
    );
  });
});

describe("useCoreModuleGoal against a second copy of the core", () => {
  // Two installs of one release share one engine. The engine has loaded
  // kb.pl and discovery.pl from copy A; a client of copy B asks for its own
  // discovery.pl.
  function runWithTwoCores(clientGoal: (moduleB: string) => string) {
    const dir = mkdtempSync(path.join(os.tmpdir(), "kibi-two-cores-"));
    try {
      const coreA = path.join(dir, "a", "src");
      const coreB = path.join(dir, "b", "src");
      cpSync(CORE_SRC, coreA, { recursive: true });
      cpSync(CORE_SRC, coreB, { recursive: true });
      const quoted = (file: string) => `'${file.replaceAll("'", "''")}'`;
      const discoveryB = path.join(coreB, "discovery.pl");
      const goal = `use_module(${quoted(path.join(coreA, "kb.pl"))}), use_module(${quoted(path.join(coreA, "discovery.pl"))}), catch((${clientGoal(discoveryB)}, module_property(discovery, file(F)), format("loaded ~w~n", [F])), E, (print_message(error, E), format("error ~q~n", [E]))), halt`;
      const swipl = resolveSwipl();
      const result = spawnSync(swipl.bin, ["-q", "-g", goal, "-t", "halt(1)"], {
        encoding: "utf8",
        env: swiplChildEnv(swipl),
        timeout: 120_000,
      });
      return { stdout: result.stdout, coreA };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  test("a plain use_module of the client's copy is refused", () => {
    const { stdout } = runWithTwoCores(
      (moduleB) => `use_module('${moduleB.replaceAll("'", "''")}')`,
    );
    expect(stdout).toContain("permission_error(redefine,module,discovery)");
  }, 130_000);

  test("the goal loads the engine's own copy instead", () => {
    const { stdout, coreA } = runWithTwoCores((moduleB) =>
      useCoreModuleGoal(moduleB),
    );
    expect(stdout).toContain(`loaded ${path.join(coreA, "discovery.pl")}`);
    expect(stdout).not.toContain("error");
  }, 130_000);
});
