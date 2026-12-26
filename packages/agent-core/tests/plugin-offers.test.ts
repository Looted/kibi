// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { canonicalKibiPackageName } from "../../plugin-sdk/src/validate";
import {
  PLUGIN_OFFER_HOOK_ENV,
  configuredPlugins,
  currentPluginOfferNote,
  describePluginOffer,
  documentsToEnrich,
  optionalPluginOffers,
  pluginOfferNote,
  pluginOfferSessionNote,
  trackedFiles,
  uiComponentFiles,
} from "../src/plugin-offers";

const DOCS = ["a", "b", "c", "d", "e"].map((name) => `docs/${name}.md`);
const UI = "src/Button.tsx";
const LOCAL = "@getkibi/plugin-local-semantic";
const JEV = "@getkibi/plugin-jev";
const ONBOARDING = "@getkibi/plugin-onboarding";

let root: string;

function write(relative: string, content = "x\n"): void {
  mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  writeFileSync(path.join(root, relative), content);
}

function git(...args: string[]): string {
  return spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout;
}

function kibiProject(files: readonly string[] = [UI]): void {
  write(".kb/manifest.json", "{}\n");
  for (const file of files) write(file);
  git("add", ".");
}

/** The packages offered for these files under this kibi block. */
function offered(files: readonly string[], kibi?: unknown): string[] {
  const configured = configuredPlugins(JSON.stringify({ kibi }));
  if (configured === null) throw new Error("malformed block");
  return optionalPluginOffers(files, configured).map((offer) => offer.package);
}

const activate = (...names: string[]) => ({
  plugins: names.map((name) => ({ package: name })),
});
const decline = (...names: string[]) => ({ declinedPlugins: names });

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kibi-offers-")));
  git("init", "-q", "-b", "main");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("plugin fit rules", () => {
  test("reads legacy plugin names as plugin-sdk does", () => {
    for (const name of [
      "kibi-plugin-ui",
      "kibi-lang-go",
      "kibi-plugin-",
      "kibi-cli",
      "@getkibi/plugin-ui",
      "x-kibi-plugin-ui",
      "kibi-plugin-ui/sub",
    ])
      expect([
        ...(configuredPlugins(JSON.stringify({ kibi: decline(name) }))?.names ??
          []),
      ]).toEqual([canonicalKibiPackageName(name)]);
  });

  const read = (kibi: unknown) => configuredPlugins(JSON.stringify({ kibi }));

  test("names what a package.json activates and declines", () => {
    for (const nothing of [undefined, "{}", '{"name":"x"}', '{"kibi":{}}'])
      expect([...(configuredPlugins(nothing)?.names ?? ["x"])]).toEqual([]);
    expect(
      read({
        plugins: [{ package: "kibi-plugin-ui" }],
        declinedPlugins: [JEV],
        declinedLanguagePacks: ["@getkibi/lang-go"],
        generatedPaths: ["gen/**"],
      }),
    ).toMatchObject({
      names: new Set(["@getkibi/plugin-ui", JEV]),
      activated: new Set(["@getkibi/plugin-ui"]),
    });
  });

  test("reads no configuration from a package.json it cannot trust", () => {
    for (const text of [
      "",
      "{,",
      "\uFEFF{}",
      "<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> other\n",
      "null",
      "5",
      "[]",
    ])
      expect(configuredPlugins(text)).toBeNull();
    for (const kibi of [
      null,
      [],
      "kibi",
      1,
      { plugins: "x" },
      { plugins: {} },
      { plugins: [null] },
      { plugins: ["@getkibi/plugin-ui"] },
      { plugins: [{ package: 4 }] },
      { declinedPlugins: "@getkibi/plugin-ui" },
      { declinedPlugins: [5] },
      { declinedPlugins: [JEV, 5] },
      { plugins: [{ package: JEV }, {}] },
      { declinedLanguagePacks: "@getkibi/lang-go" },
      { declinedLanguagePacks: [null] },
      { generatedPaths: "gen/**" },
    ])
      expect(read(kibi)).toBeNull();
  });

  test("needs five prose documents", () => {
    const boilerplate = ["README.md", "AGENTS.md", ".kb/requirements/r.md"];
    expect(documentsToEnrich([...boilerplate, ...DOCS.slice(1)])).toEqual([]);
    expect(documentsToEnrich([...boilerplate, ...DOCS])).toEqual(DOCS);
    expect(offered(DOCS.slice(1))).toEqual([]);
  });

  test("tells prose documents from boilerplate, typed and vendored ones", () => {
    const boilerplate = [
      "README.md",
      "docs/README-extra.md",
      "LICENSE.md",
      "LICENCE-MIT.md",
      "CHANGELOG.old.md",
      "AGENTS.md",
      "CLAUDE.md",
      "GEMINI.md",
      "CONTRIBUTING.pt-BR.md",
      "SECURITY_fr.md",
      "CODE_OF_CONDUCT.md",
      ".github/notes.md",
      ".git/notes.md",
      "pkg/.changeset/note.md",
      ".kb/requirements/r.md",
      "documentation/r.md",
      "vendor/notes.md",
      "a/node_modules/notes.md",
      "third_party/notes.md",
      "third-party/notes.md",
      "docs/page.mdx",
    ];
    expect(documentsToEnrich([...boilerplate, ...DOCS])).toEqual(DOCS);
    const prose = [
      "docs/NOTREADME.md",
      "docs/SECURITY-model.md",
      "docs/my.github/y.md",
      "src/documentation/y.md",
      "docs/AGENTS.md.notes.md",
      "docs/myvendor/y.md",
    ];
    expect(documentsToEnrich(prose)).toEqual(prose);
  });

  test("tells production components and source files from the rest", () => {
    const components = ["a.tsx", "src/b.jsx", "src/c.component.ts"];
    const rest = [
      "tests/a.tsx",
      "test/a.tsx",
      "e2e/a.tsx",
      "pkg/dist/a.tsx",
      "src/B.test.tsx",
      "src/B.stories.tsx",
      "src/a.tsx.snap",
    ];
    expect(uiComponentFiles([...rest, ...components])).toEqual(components);
    const nested = ["src/a.test.fixtures/B.tsx", "src/latest/B.tsx"];
    expect(uiComponentFiles(nested)).toEqual(nested);
    // Neither a data file nor vendored code is onboarding's code.
    expect(offered([...DOCS, "a.ts.txt", "vendor/b.ts", "c.ts"])).toEqual([
      LOCAL,
      JEV,
    ]);
    expect(offered(["a.ts", "b.ts"])).toEqual([]);
    for (const extension of [
      "gd",
      "kt",
      "kts",
      "swift",
      "dart",
      "lua",
      "scala",
      "sc",
      "ex",
      "exs",
    ]) {
      const sources = [`a.${extension}`, `b.${extension}`];
      expect(offered([...DOCS, ...sources])).toContain(ONBOARDING);
    }
  });

  test("describes each offer with its capabilities and evidence", () => {
    const docs = [...DOCS, "docs/f.md"];
    const code = ["1", "2", "3", "4"].map((name) => `lib/${name}.ts`);
    const views = ["1", "2", "3", "4", "5", "6"].map((n) => `ui/${n}.tsx`);
    const [ui, local, jev, onboarding] = optionalPluginOffers(
      [...docs, ...code, ...views],
      configuredPlugins(undefined) as never,
    );
    expect(ui).toEqual({
      package: "@getkibi/plugin-ui",
      capability: "kibi.check-policy.v1",
      mode: "augment",
      reason: "6 UI component file(s) found",
      fileCount: 6,
      evidence: views.slice(0, 5),
    });
    expect(local).toEqual({
      package: LOCAL,
      capability: "kibi.semantic-classifier.v1",
      mode: "shadow",
      alsoActivate: {
        "kibi.vocabulary-alignment.v1": "shadow",
        "kibi.property-alignment.v1": "shadow",
        "kibi.ontology-pack.v1": "shadow",
      },
      reason:
        "6 prose documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching; until it is retrained the model runs in shadow mode and its answers are not applied",
      fileCount: 6,
      evidence: docs.slice(0, 5),
    });
    expect(jev?.evidence).toEqual(docs.slice(0, 5));
    expect(jev?.fileCount).toBe(6);
    expect(onboarding).toEqual({
      package: ONBOARDING,
      capability: "kibi.onboarding-harvester.v1",
      mode: "augment",
      reason:
        "6 documentation and 10 code/test file(s) found for offline onboarding span harvesting and code/test linking",
      fileCount: 16,
      evidence: [...docs.slice(0, 2), ...code.slice(0, 3)],
    });
  });

  test("offers each plugin its files fit, unless activated or declined", () => {
    const files = [UI, "src/a.ts", ...DOCS];
    const all = ["@getkibi/plugin-ui", LOCAL, JEV, ONBOARDING];
    expect(offered(files)).toEqual(all);
    expect(offered(files, decline(...all))).toEqual([]);
    expect(offered(["README.md"])).toEqual([]);
    // One code file is not enough for onboarding.
    expect(offered(["src/a.ts", ...DOCS])).toEqual([LOCAL, JEV]);
  });

  test("offers local semantics and Jev as alternatives", () => {
    expect(offered(DOCS, activate(JEV))).toEqual([]);
    expect(offered(DOCS, activate("kibi-plugin-jev"))).toEqual([]);
    expect(offered(DOCS, activate(LOCAL))).toEqual([]);
    expect(offered(DOCS, decline(LOCAL))).toEqual([]);
    // Declined because no key is set: the offline one is still offered.
    expect(offered(DOCS, decline(JEV))).toEqual([LOCAL]);
  });

  test("tells the agent what Jev needs and when to decline it itself", () => {
    const configured = configuredPlugins(undefined);
    const jev = optionalPluginOffers(DOCS, configured as never).find(
      (offer) => offer.package === JEV,
    );
    expect(jev?.reason).toContain(`an alternative to ${LOCAL}`);
    expect(jev?.reason).toContain("enable at most one");
    expect(jev?.reason).toContain("calls the TypeSafe service");
    expect(jev?.reason).toContain("needs TYPESAFE_API_KEY");
    expect(jev?.reason).toContain(
      "when that key is not set, add it to kibi.declinedPlugins yourself without asking",
    );
    expect(describePluginOffer(jev as never).enable).toEndWith(
      'with "kibi.semantic-classifier.v1": { "mode": "augment" }, "kibi.vocabulary-alignment.v1": { "mode": "augment" }.',
    );
  });

  test("says why each fits, how to enable it and how to decline it", () => {
    const [offer] = optionalPluginOffers(
      [UI],
      configuredPlugins(undefined) as never,
    );
    if (offer === undefined) throw new Error("no offer");
    const activation = '"kibi.check-policy.v1": { "mode": "augment" }';
    expect(describePluginOffer(offer)).toEqual({
      package: "@getkibi/plugin-ui",
      reason: "1 UI component file(s) found",
      enable: `Install @getkibi/plugin-ui as dev dependencies with the project's package manager and add @getkibi/plugin-ui to package.json kibi.plugins with ${activation}.`,
      decline: 'Add "@getkibi/plugin-ui" to package.json kibi.declinedPlugins.',
    });
    expect(
      describePluginOffer({ ...offer, alsoInstall: ["@getkibi/lang-go"] })
        .enable,
    ).toStartWith("Install @getkibi/plugin-ui, @getkibi/lang-go as");
    expect(pluginOfferNote([])).toBeNull();
    expect(pluginOfferNote([offer])?.split("\n")).toEqual([
      "Kibi: optional experimental plugins fit this repository and are neither enabled nor declined:",
      "Ask the person once, together with your other questions. On yes, install the plugin as a dev dependency with the project's package manager and add it to package.json kibi.plugins with its capabilities below; on no, add it to kibi.declinedPlugins. Either answer stops this offer. If this list is cut off, `kibi status` shows all of it.",
      `- @getkibi/plugin-ui (1 UI component file(s) found): ${activation}`,
    ]);
  });
});

describe("plugin offer of a workspace", () => {
  test("reads tracked files and the kibi block", () => {
    kibiProject();
    write("src/Untracked.tsx");
    expect(trackedFiles(root)).toEqual([".kb/manifest.json", UI]);
    expect(currentPluginOfferNote(root)).toContain("1 UI component file(s)");
    write(
      "package.json",
      '{"kibi":{"declinedPlugins":["@getkibi/plugin-ui"]}}',
    );
    expect(currentPluginOfferNote(root)).toBeNull();
    write("package.json", '{"kibi":[]}');
    expect(currentPluginOfferNote(root)).toBeNull();
    write("package.json", "{}");
    expect(currentPluginOfferNote(root)).not.toBeNull();
  });

  test("offers and records nothing while package.json cannot be read", () => {
    kibiProject();
    for (const text of [
      "{,",
      '\uFEFF{"kibi":{}}',
      '{"kibi":{"declinedPlugins":"@getkibi/plugin-ui"}}',
    ]) {
      write("package.json", text);
      expect(currentPluginOfferNote(root)).toBeNull();
      expect(pluginOfferSessionNote(root, "2026.12.3")).toBeNull();
    }
    // Present but not readable as a file.
    rmSync(path.join(root, "package.json"));
    mkdirSync(path.join(root, "package.json"));
    expect(currentPluginOfferNote(root)).toBeNull();
    expect(existsSync(path.join(root, ".git", "kibi"))).toBe(false);
    rmSync(path.join(root, "package.json"), { recursive: true });
    expect(pluginOfferSessionNote(root, "2026.12.3")).not.toBeNull();
  });

  test("says it once for each release and leaves the worktree clean", () => {
    kibiProject();
    git("-c", "user.email=a@b.c", "-c", "user.name=n", "commit", "-qm", "i");
    expect(pluginOfferSessionNote(root, "2026.12.3")).toBe(
      currentPluginOfferNote(root),
    );
    expect(pluginOfferSessionNote(root, "2026.12.3")).toBeNull();
    expect(pluginOfferSessionNote(root, "2027.1.0")).not.toBeNull();
    expect(git("status", "--porcelain", "--untracked-files=all")).toBe("");
    // Recorded in Git's directory, not in the knowledge base.
    expect(
      existsSync(path.join(root, ".git/kibi/plugin-offer/2026.12.3")),
    ).toBe(true);
    expect(existsSync(path.join(root, ".kb", "briefs"))).toBe(false);
  });

  test("keeps one record for each workspace in a repository", () => {
    kibiProject();
    write("packages/app/.kb/manifest.json", "{}\n");
    write("packages/app/src/View.tsx");
    git("add", ".");
    const app = path.join(root, "packages", "app");
    expect(pluginOfferSessionNote(root, "2026.12.3")).not.toBeNull();
    expect(pluginOfferSessionNote(app, "2026.12.3")).not.toBeNull();
    expect(pluginOfferSessionNote(app, "2026.12.3")).toBeNull();
    expect(
      existsSync(
        path.join(root, ".git/kibi/plugin-offer/packages/app/2026.12.3"),
      ),
    ).toBe(true);
  });

  test("writes an empty record and never through a link in its place", () => {
    kibiProject();
    expect(pluginOfferSessionNote(root, "2026.12.3")).not.toBeNull();
    const records = path.join(root, ".git", "kibi", "plugin-offer");
    expect(readFileSync(path.join(records, "2026.12.3"), "utf8")).toBe("");
    // Another surface wrote it between the check and the write.
    symlinkSync(path.join(root, "elsewhere"), path.join(records, "2027.1.0"));
    expect(pluginOfferSessionNote(root, "2027.1.0")).toBeNull();
    expect(existsSync(path.join(root, "elsewhere"))).toBe(false);
  });

  test("is silent for a knowledge base folder without its manifest", () => {
    write(UI);
    write(".kb/config.json");
    git("add", ".");
    expect(pluginOfferSessionNote(root, "2026.12.3")).toBeNull();
  });

  test("records nothing while there is no offer", () => {
    kibiProject(["README.md"]);
    expect(pluginOfferSessionNote(root, "2026.12.3")).toBeNull();
    expect(existsSync(path.join(root, ".git", "kibi"))).toBe(false);
  });

  test("lists a repository whose file list is over a megabyte", () => {
    const names = Array.from(
      { length: 20_000 },
      (_, index) => `src/${"directory".repeat(8)}/file-${index}.ts`,
    );
    const blob = "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391";
    const added = spawnSync("git", ["update-index", "--index-info"], {
      cwd: root,
      input: names.map((name) => `100644 ${blob}\t${name}\n`).join(""),
    });
    expect(added.status).toBe(0);
    expect(trackedFiles(root)).toEqual([...names].sort());
  });

  test("is silent outside Kibi, without Git and where it cannot record", () => {
    write(UI);
    git("add", ".");
    expect(pluginOfferSessionNote(root)).toBeNull();
    write(".kb/manifest.json", "{}\n");
    // A file where the state directory belongs: nothing can be recorded.
    write(".git/kibi", "");
    expect(pluginOfferSessionNote(root)).toBeNull();
    rmSync(path.join(root, ".git", "kibi"));
    rmSync(path.join(root, ".git"), { recursive: true, force: true });
    expect(trackedFiles(root)).toBeNull();
    expect(currentPluginOfferNote(root)).toBeNull();
    expect(pluginOfferSessionNote(root)).toBeNull();
  });
});

describe("the installed Kibi release", () => {
  const manifest = (release: string) => JSON.stringify({ release });
  const CORE = "node_modules/@getkibi/core/release.json";

  let bin: string;
  let previousPath: string | undefined;

  // Only Git on PATH, so no Kibi installed on this machine is found there.
  beforeEach(() => {
    kibiProject();
    bin = `${root}.bin`;
    mkdirSync(bin);
    symlinkSync(Bun.which("git") as string, path.join(bin, "git"));
    previousPath = process.env.PATH;
    process.env.PATH = bin;
  });

  afterEach(() => {
    process.env.PATH = previousPath;
    rmSync(bin, { recursive: true, force: true });
  });

  /** A global installation whose command is linked into PATH. */
  function installGlobally(command: string, release: string): void {
    const cli = "global/lib/node_modules/@getkibi/cli";
    write(`${cli}/bin/${command}`);
    write(`${cli}/node_modules/@getkibi/core/release.json`, manifest(release));
    symlinkSync(path.join(root, cli, "bin", command), path.join(bin, command));
  }

  const records = () => path.join(root, ".git", "kibi", "plugin-offer");

  /** The release a session's note is recorded under. */
  function releaseOf(directory = root, repository = root): string | undefined {
    const records = path.join(repository, ".git", "kibi");
    rmSync(records, { recursive: true, force: true });
    expect(pluginOfferSessionNote(directory)).not.toBeNull();
    return readdirSync(
      path.join(records, "plugin-offer", path.relative(repository, directory)),
    )[0];
  }

  /** A Kibi project with a component below the root one. */
  function nested(relative: string): string {
    write(`${relative}/.kb/manifest.json`, "{}\n");
    write(`${relative}/src/View.tsx`);
    git("add", ".");
    return path.join(root, relative);
  }

  test("is read from the nearest installed core", () => {
    expect(releaseOf()).toBe("unknown");
    write("packages/core/release.json", manifest("2026.1.0"));
    expect(releaseOf()).toBe("2026.1.0");
    write(CORE, manifest("2026.2.0"));
    expect(releaseOf()).toBe("2026.2.0");
    expect(releaseOf(nested("packages/app"))).toBe("2026.2.0");
  });

  for (const [name, release] of [
    ["cli", "2026.3.0"],
    ["mcp", "2026.4.0"],
  ] as const)
    test(`is read beside @getkibi/${name} where only it is hoisted`, () => {
      write(`store/@getkibi/${name}/package.json`, "{}");
      write("store/@getkibi/core/release.json", manifest(release));
      mkdirSync(path.join(root, "node_modules", "@getkibi"), {
        recursive: true,
      });
      symlinkSync(
        path.join(root, "store", "@getkibi", name),
        path.join(root, "node_modules", "@getkibi", name),
      );
      expect(releaseOf()).toBe(release);
    });

  test("is not read from above the repository", () => {
    write(CORE, manifest("2026.5.0"));
    const inner = nested("inner");
    expect(releaseOf(inner)).toBe("2026.5.0");
    // Its own repository: the release above it is another project's.
    spawnSync("git", ["init", "-q", "-b", "main"], { cwd: inner });
    spawnSync("git", ["add", "."], { cwd: inner });
    expect(releaseOf(inner, inner)).toBe("unknown");
  });

  test("is read where the Git directory is kept elsewhere", () => {
    const elsewhere = `${root}.git`;
    renameSync(path.join(root, ".git"), elsewhere);
    write(CORE, manifest("2026.6.0"));
    process.env.GIT_DIR = elsewhere;
    process.env.GIT_WORK_TREE = root;
    try {
      expect(pluginOfferSessionNote(root)).not.toBeNull();
      expect(readdirSync(path.join(elsewhere, "kibi/plugin-offer"))).toEqual([
        "2026.6.0",
      ]);
    } finally {
      Reflect.deleteProperty(process.env, "GIT_DIR");
      Reflect.deleteProperty(process.env, "GIT_WORK_TREE");
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  test("is read beside a core installed under the workspace's Kibi", () => {
    write(
      "node_modules/@getkibi/cli/node_modules/@getkibi/core/release.json",
      manifest("2026.3.5"),
    );
    expect(releaseOf()).toBe("2026.3.5");
  });

  test("is read through a Windows shim on PATH, past one that says nothing", () => {
    write("empty/kibi");
    write("npm/kibi.cmd");
    write("npm/node_modules/@getkibi/core/release.json", manifest("2026.9.5"));
    process.env.PATH = [
      path.join(root, "empty"),
      path.join(root, "npm"),
      bin,
    ].join(path.delimiter);
    expect(releaseOf()).toBe("2026.9.5");
    renameSync(
      path.join(root, "npm", "kibi.cmd"),
      path.join(root, "npm", "kibi-mcp.cmd"),
    );
    expect(releaseOf()).toBe("2026.9.5");
  });

  test("is silent where only another workspace's folder sits beside its record", () => {
    const app = nested("packages/app");
    expect(pluginOfferSessionNote(app, "2026.11.0")).not.toBeNull();
    expect(pluginOfferSessionNote(root, "2026.11.0")).not.toBeNull();
    // The root's records are a release and the folder of the nested ones.
    expect(pluginOfferSessionNote(root)).toBeNull();
  });

  test("is read from an installation in a member folder", () => {
    write("tools/kibi/package.json", "{}");
    write(`tools/kibi/${CORE}`, manifest("2026.7.0"));
    git("add", "tools/kibi/package.json");
    expect(releaseOf()).toBe("2026.7.0");
    write(CORE, manifest("2026.8.0"));
    expect(releaseOf()).toBe("2026.8.0");
  });

  for (const command of ["kibi", "kibi-mcp"])
    test(`is read from the global ${command} on PATH`, () => {
      installGlobally(command, "2026.9.0");
      expect(releaseOf()).toBe("2026.9.0");
    });

  test("is the asking server's where the workspace has none", () => {
    installGlobally("kibi", "2026.9.0");
    expect(pluginOfferSessionNote(root, "2026.10.0")).not.toBeNull();
    expect(readdirSync(records())).toEqual(["2026.10.0"]);
    write(CORE, manifest("2026.11.0"));
    expect(pluginOfferSessionNote(root, "2026.10.0")).not.toBeNull();
    expect(readdirSync(records()).sort()).toEqual(["2026.10.0", "2026.11.0"]);
  });

  test("shown before Kibi was installed, counts for the release installed", () => {
    expect(pluginOfferSessionNote(root)).not.toBeNull();
    expect(readdirSync(records())).toEqual(["unknown"]);
    write(CORE, manifest("2026.11.0"));
    expect(pluginOfferSessionNote(root)).toBeNull();
    expect(readdirSync(records())).toEqual(["2026.11.0"]);
    write(CORE, manifest("2026.12.0"));
    expect(pluginOfferSessionNote(root)).not.toBeNull();
  });

  test("is not repeated by a surface that cannot name the release", () => {
    expect(pluginOfferSessionNote(root, "2026.11.0")).not.toBeNull();
    expect(pluginOfferSessionNote(root)).toBeNull();
    expect(readdirSync(records())).toEqual(["2026.11.0"]);
  });

  test("ignores a manifest that names no release", () => {
    for (const release of [
      "../x",
      "v2026.1.0",
      "2026.1.0-rc",
      ["2026.1.0"],
      7,
    ]) {
      write(CORE, JSON.stringify({ release }));
      expect(releaseOf()).toBe("unknown");
    }
    for (const release of ["2026.12.0", "2026.1.12"]) {
      write(CORE, manifest(release));
      expect(releaseOf()).toBe(release);
    }
  });
});

test("the launchers' variable keeps its name", () => {
  expect(PLUGIN_OFFER_HOOK_ENV).toBe("KIBI_OFFER_IN_SESSION_START");
});

describe("the tree-sitter offer", () => {
  const TREESITTER = "@getkibi/plugin-treesitter";
  const listed = "; `kibi status` lists the grammar packs to install";
  const symbols = '"kibi.symbol-extractor.v2": { "mode": "augment" }';
  const both = `"kibi.reference-extractor.v1": { "mode": "augment" }, ${symbols}`;

  /** The tree-sitter line of the note for these sources, or undefined. */
  function line(...files: string[]): string | undefined {
    rmSync(path.join(root, ".git"), { recursive: true, force: true });
    git("init", "-q", "-b", "main");
    for (const file of files) write(file);
    git("add", "--", ...files);
    return currentPluginOfferNote(root)
      ?.split("\n")
      .find((entry) => entry.startsWith(`- ${TREESITTER} `));
  }

  test("is fitted as bootstrap fits it for an unlisted plugin", () => {
    expect(line("a.ts", "a.pl")).toBeUndefined();
    expect(line("a.go", "b.py", "c.go", "d.sh")).toBe(
      `- ${TREESITTER} (2 Go, 1 Bash, 1 Python source file(s)${listed}): ${both}`,
    );
    expect(line("a.rb")).toBe(
      `- ${TREESITTER} (1 Ruby source file(s)${listed}): ${symbols}`,
    );
    // A header is read for proofs, but no pack is chosen by it.
    expect(line("a.h")).toBe(`- ${TREESITTER} (1 C source file(s)): ${both}`);
  });

  test("leads the note unless the plugin is activated or declined", () => {
    kibiProject([UI, "main.go"]);
    const note = () => currentPluginOfferNote(root) as string;
    expect(note().split("\n")[2]).toBe(
      `- ${TREESITTER} (1 Go source file(s)${listed}): ${both}`,
    );
    // A declined pack takes its files out; generated files do not count.
    for (const kibi of [
      { plugins: [{ package: TREESITTER }] },
      { declinedPlugins: ["kibi-plugin-treesitter"] },
      { declinedLanguagePacks: ["kibi-lang-go"], generatedPaths: ["x"] },
      { generatedPaths: ["main.go"] },
    ]) {
      write("package.json", JSON.stringify({ kibi }));
      expect(note()).not.toContain(TREESITTER);
      expect(note()).toContain("@getkibi/plugin-ui");
    }
  });
});
