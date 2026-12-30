// executable_for TEST-kibi-tree-sitter-language-packs
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";
import { execSync, spawnSync } from "../helpers/isolated-env.js";

const kibiBin = path.resolve(__dirname, "../../src/cli.ts");
const packages = path.resolve(__dirname, "../../..");
const PLUGIN = "@getkibi/plugin-treesitter";
// File, pack language, a first declaration and one added after it.
const SOURCES = [
  ["Game.kt", "kotlin", "fun hop() {}", "fun addedKotlin() {}"],
  ["Game.swift", "swift", "func hop() {}", "func addedSwift() {}"],
  ["game.dart", "dart", "void hop() {}", "void addedDart() {}"],
  ["Game.scala", "scala", "object Game", "object AddedScala"],
  ["game.lua", "lua", "function hop() end", "function addedLua() end"],
  ["game.ex", "elixir", "defmodule Hop do end", "defmodule AddedElixir do end"],
  ["game.ps1", "powershell", "function hop {}", "function addedShell {}"],
  ["game.zig", "zig", "fn hop() void {}", "fn addedZig() void {}"],
  ["game.m", "objc", "void hop(void) {}", "void addedObjc() {}"],
  ["game.mm", "objcpp", "void hop() {}", "void addedObjcpp() {}"],
] as const;
const FILES = SOURCES.map(([file]) => file).join(" ");
const pack = (language: string) => `@getkibi/lang-${language}`;

function pluginProject(root: string): void {
  const plugin = path.join(packages, "plugin-treesitter");
  const approval = APPROVED_SOURCE_ANALYZERS.find(
    (entry) => entry.packageName === PLUGIN,
  );
  if (!approval) throw new Error("Missing qualified Tree-sitter approval");
  for (const file of Object.keys(approval.files)) {
    const installed = path.join(root, "node_modules", PLUGIN, file);
    fs.mkdirSync(path.dirname(installed), { recursive: true });
    fs.copyFileSync(path.join(plugin, file), installed);
  }
  const runtime = createRequire(path.join(plugin, "package.json"));
  fs.symlinkSync(
    path.dirname(runtime.resolve("web-tree-sitter")),
    path.join(root, "node_modules/web-tree-sitter"),
    "dir",
  );
  const manifest = {
    name: "mobile-app",
    version: "1.0.0",
    private: true,
    devDependencies: { [PLUGIN]: approval.version },
    kibi: {
      plugins: [
        {
          package: PLUGIN,
          capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
        },
      ],
    },
  };
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
  fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n");
}

describe("kibi check --staged on files of each language a pack adds", () => {
  let root: string;
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: root, stdio: "pipe" });
  const write = (note: string, withAdded = false) => {
    for (const [file, , first, added] of SOURCES)
      fs.writeFileSync(
        path.join(root, file),
        `${/\.lua$/.test(file) ? "--" : /\.(ex|ps1)$/.test(file) ? "#" : "//"} ${note}\n${first}\n${withAdded ? `${added}\n` : ""}`,
      );
    git(`add ${FILES}`);
  };
  const installPacks = () => {
    fs.mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
    for (const [, language] of SOURCES)
      fs.symlinkSync(
        path.join(packages, `lang-${language}`),
        path.join(root, "node_modules", pack(language)),
        "dir",
      );
  };
  const decline = () => {
    const file = path.join(root, "package.json");
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    manifest.kibi.declinedLanguagePacks = SOURCES.map(([, id]) => pack(id));
    fs.writeFileSync(file, JSON.stringify(manifest));
    git("add package.json");
  };
  const stagedCheck = () => {
    const result = spawnSync("bun", [kibiBin, "check", "--staged"], {
      cwd: root,
      encoding: "utf8",
    });
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
    return { status: result.status, output };
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-staged-packs-"));
    git("init -b main");
    git('config user.email "test@example.com"');
    git('config user.name "Test User"');
    pluginProject(root);
    execSync(`KB_PATH=.kb/branches/main bun ${kibiBin} init`, {
      cwd: root,
      stdio: "pipe",
    });
    // The fixture has no installed Kibi for the hooks `init` writes to run.
    fs.rmSync(path.join(root, ".git/hooks"), { recursive: true, force: true });
    write("first");
    git("add -A");
    git('commit -m "initial"');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test("refuses a staged change in each language until its grammar pack is installed", () => {
    write("second");
    const missing = stagedCheck();
    expect(missing.status).toBe(1);
    expect(missing.output).toContain("npm install --save-dev @getkibi/lang-");
    installPacks();
    expect(stagedCheck().status).toBe(0);
  }, 90000);

  test("counts declined packs from the commit after the decline", () => {
    write("second");
    decline();
    const together = stagedCheck();
    expect(together.status).toBe(1);
    expect(together.output).toContain("@getkibi/lang-");
    git(`restore --staged ${FILES}`);
    expect(stagedCheck().status).toBe(0);
    git('commit -m "decline"');
    git(`add ${FILES}`);
    expect(stagedCheck().status).toBe(0);
  }, 90000);

  test("keeps reading a language while its declined pack is still installed", () => {
    installPacks();
    decline();
    git('commit -m "decline"');
    write("first", true);
    const result = stagedCheck();
    expect(result.status).toBe(1);
    for (const [, , , added] of SOURCES)
      expect(result.output).toContain(
        `[BLOCKS COMMIT] ${added.split(" ")[1]?.replace("()", "")}`,
      );
  }, 90000);

  test("asks for review of Kotlin context receivers only where they are changed", () => {
    installPacks();
    const file = path.join(root, "Receivers.kt");
    const source = (receiver: string, note: string) =>
      `context(${receiver})\nfun log() {}\n\n// ${note}\nfun hop() {}\n`;
    fs.writeFileSync(file, source("Logger", "first"));
    git("add -A");
    git('commit -m "receivers"');
    fs.writeFileSync(file, source("Logger", "second"));
    git("add Receivers.kt");
    const away = stagedCheck();
    expect(away.status).toBe(0);
    expect(away.output).not.toContain("fall outside every declaration");
    fs.writeFileSync(file, source("Tracer", "first"));
    git("add Receivers.kt");
    const touched = stagedCheck();
    expect(touched.status).toBe(0);
    expect(touched.output).toContain(
      "staged line(s) 1 of Receivers.kt fall outside every declaration",
    );
  }, 90000);
});
