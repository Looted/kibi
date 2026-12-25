// executable_for TEST-kibi-tree-sitter-language-packs
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

const TEST_TIMEOUT_MS = 90000;
const kibiBin = path.resolve(__dirname, "../../src/cli.ts");
const packages = path.resolve(__dirname, "../../..");
const PACK = "@getkibi/lang-gdscript";

/** A project that already uses the plugin and tracks a `.gd` file, without its pack. */
function godotProject(root: string): void {
  const plugin = path.join(packages, "plugin-treesitter");
  const approval = APPROVED_SOURCE_ANALYZERS.find(
    (entry) => entry.packageName === "@getkibi/plugin-treesitter",
  );
  if (!approval) throw new Error("Missing qualified Tree-sitter approval");
  for (const file of Object.keys(approval.files)) {
    const installed = path.join(
      root,
      "node_modules/@getkibi/plugin-treesitter",
      file,
    );
    mkdirSync(path.dirname(installed), { recursive: true });
    copyFileSync(path.join(plugin, file), installed);
  }
  symlinkSync(
    path.dirname(
      createRequire(path.join(plugin, "package.json")).resolve(
        "web-tree-sitter",
      ),
    ),
    path.join(root, "node_modules/web-tree-sitter"),
    "dir",
  );
  writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "godot-game",
      version: "1.0.0",
      private: true,
      devDependencies: { "@getkibi/plugin-treesitter": approval.version },
      kibi: {
        plugins: [
          {
            package: "@getkibi/plugin-treesitter",
            capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
          },
        ],
      },
    }),
  );
}

const script = (speed: number, rest = "") =>
  `extends Node\n\nvar speed = ${speed}\n\nfunc hopp_høyt():\n\tpass\n${rest}`;

describe("kibi check --staged on GDScript files", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (content: string) => {
    writeFileSync(path.join(root, "game.gd"), content);
    git("add game.gd");
  };
  const installPack = () => {
    mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
    symlinkSync(
      path.join(packages, "lang-gdscript"),
      path.join(root, "node_modules", PACK),
      "dir",
    );
  };
  const decline = () => {
    const file = path.join(root, "package.json");
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    manifest.kibi.declinedLanguagePacks = [PACK];
    writeFileSync(file, JSON.stringify(manifest));
    git("add package.json");
  };
  const stagedCheck = () => {
    const result = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    return {
      status: result.status,
      output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    };
  };

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "kibi-staged-gdscript-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    godotProject(root);
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    writeFileSync(path.join(root, "game.gd"), script(1));
    git("add -A");
    git('commit -m "initial" --no-verify');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  test(
    "refuses a staged GDScript change until the grammar pack is installed",
    () => {
      write(script(2));
      const missing = stagedCheck();
      expect(missing.status).toBe(1);
      expect(missing.output).toContain(`npm install --save-dev ${PACK}@1.0.0`);
      installPack();
      expect(stagedCheck().status).toBe(0);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "counts a declined GDScript pack from the commit after the decline",
    () => {
      write(script(2));
      decline();
      // Declined in the same change as the script, it does not count yet.
      const together = stagedCheck();
      expect(together.status).toBe(1);
      expect(together.output).toContain(PACK);
      git("restore --staged game.gd");
      expect(stagedCheck().status).toBe(0);
      git('commit -m "decline" --no-verify');
      git("add game.gd");
      expect(stagedCheck().status).toBe(0);
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "keeps reading GDScript while a declined pack is still installed",
    () => {
      installPack();
      decline();
      git('commit -m "decline" --no-verify');
      write(script(1, "\nfunc added():\n\tpass\n"));
      const result = stagedCheck();
      expect(result.status).toBe(1);
      expect(result.output).toContain("[BLOCKS COMMIT] added");
    },
    TEST_TIMEOUT_MS,
  );

  test(
    "reads a script whose names use other letters and that has a statement after `;`",
    () => {
      installPack();
      write(
        script(2, "\nfunc bytt_fart():\n\tvar q = speed; if not q: return 1\n"),
      );
      const result = stagedCheck();
      expect(result.output).toContain("[BLOCKS COMMIT] bytt_fart");
      expect(result.output).not.toContain("Source analysis partial");
    },
    TEST_TIMEOUT_MS,
  );
});
