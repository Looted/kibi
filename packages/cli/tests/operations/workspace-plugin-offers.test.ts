// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { doctorCommand } from "../../src/commands/doctor.js";
import { statusCommand } from "../../src/commands/status.js";
import * as bootstrapOffers from "../../src/operations/bootstrap/plugin-offers.js";
import { workspacePluginOfferReport } from "../../src/operations/workspace-plugin-offers.js";

const roots: string[] = [];
const initialCwd = process.cwd();

function project(files: Readonly<Record<string, string>>, git = true): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-workspace-offers-")),
  );
  roots.push(root);
  if (git) spawnSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  if (git) spawnSync("git", ["add", "."], { cwd: root });
  return root;
}

const KIBI = { ".kb/manifest.json": "{}\n" };

/** What a command prints, run from the given project. */
async function printed(root: string, run: () => unknown): Promise<string> {
  const lines: string[] = [];
  const log = spyOn(console, "log").mockImplementation((...args) => {
    lines.push(args.join(" "));
  });
  try {
    process.chdir(root);
    await run();
  } finally {
    process.chdir(initialCwd);
    log.mockRestore();
  }
  return lines.join("\n");
}

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("plugin offers of a workspace", () => {
  test("are read from the tracked files of a Kibi project", async () => {
    const root = project({ ...KIBI, "src/Button.tsx": "" });
    const report = await workspacePluginOfferReport(root);
    expect(report.notices.map((notice) => notice.package)).toEqual([
      "@getkibi/plugin-ui",
    ]);
    expect(report.note).toContain("- @getkibi/plugin-ui (");
  });

  test("name what tree-sitter found, leaving how to enable it to enable", async () => {
    const report = await workspacePluginOfferReport(
      project({ ...KIBI, "main.go": "package main\n" }),
    );
    expect(report.notices[0]?.reason).toBe("1 Go source file(s)");
    expect(report.notices[0]?.enable).toContain("@getkibi/lang-go");
    expect(report.note).toContain(
      "- @getkibi/plugin-treesitter (1 Go source file(s)): ",
    );
  });

  test("keep the whole reason of every other plugin", async () => {
    const docs = Object.fromEntries(
      ["a", "b", "c", "d", "e"].map((name) => [`docs/${name}.md`, "# x\n"]),
    );
    const { notices } = await workspacePluginOfferReport(
      project({ ...KIBI, ...docs }),
    );
    expect(
      notices.find((notice) => notice.package === "@getkibi/plugin-jev")
        ?.reason,
    ).toContain("when that key is not set");
  });

  test("are empty without a manifest in the knowledge base folder", async () => {
    const root = project({ ".kb/config.json": "{}\n", "src/Button.tsx": "" });
    expect(await workspacePluginOfferReport(root)).toEqual({
      notices: [],
      note: null,
    });
  });

  test("are empty outside Kibi, without Git and when a read fails", async () => {
    const nothing = { notices: [], note: null };
    expect(
      await workspacePluginOfferReport(project({ "src/Button.tsx": "" })),
    ).toEqual(nothing);
    expect(
      await workspacePluginOfferReport(
        project({ ...KIBI, "src/Button.tsx": "" }, false),
      ),
    ).toEqual(nothing);
    const failing = spyOn(bootstrapOffers, "pluginOffers").mockRejectedValue(
      new Error("unreadable"),
    );
    try {
      expect(
        await workspacePluginOfferReport(
          project({ ...KIBI, "src/Button.tsx": "" }),
        ),
      ).toEqual(nothing);
    } finally {
      failing.mockRestore();
    }
  });
});

describe("kibi status and kibi doctor", () => {
  test("print the offer under the status table, and JSON carries it", async () => {
    const root = project({ ...KIBI, "src/Button.tsx": "" });
    expect(await printed(root, () => statusCommand({}))).toContain(
      "- @getkibi/plugin-ui (",
    );
    const json = JSON.parse(
      await printed(root, () => statusCommand({ format: "json" })),
    );
    expect(json.pluginOffers[0].package).toBe("@getkibi/plugin-ui");
  }, 60_000);

  test("doctor says why tree-sitter fits and how to enable it", async () => {
    const root = project({
      ...KIBI,
      "main.go": "package main\n",
      "src/Button.tsx": "",
    });
    const output = await printed(root, () => doctorCommand({ format: "json" }));
    const checks = JSON.parse(output).checks as Array<{
      name: string;
      message: string;
      remediation?: string;
    }>;
    const row = checks.find((check) => check.name === "Plugin offers");
    expect(row?.message).toContain(
      "@getkibi/plugin-treesitter fits (1 Go source file(s))",
    );
    expect(row?.remediation).toContain(
      "To enable @getkibi/plugin-treesitter: Install @getkibi/plugin-treesitter, @getkibi/lang-go",
    );
    expect(row?.remediation).toContain(
      'Add "@getkibi/plugin-treesitter" to package.json kibi.declinedPlugins.',
    );
    expect(row?.remediation).toContain("To enable @getkibi/plugin-ui:");
  }, 60_000);

  test("leave out a tree-sitter plugin active for symbols only", async () => {
    const root = project({
      ...KIBI,
      "main.go": "package main\n",
      "package.json": JSON.stringify({
        kibi: {
          plugins: [
            {
              package: "@getkibi/plugin-treesitter",
              capabilities: {
                "kibi.symbol-extractor.v2": { mode: "augment" },
              },
            },
          ],
        },
      }),
    });
    expect(await workspacePluginOfferReport(root)).toEqual({
      notices: [],
      note: null,
    });
  });
});
