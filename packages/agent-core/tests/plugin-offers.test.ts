// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { canonicalKibiPackageName } from "../../plugin-sdk/src/validate";
import {
  canonicalPluginName,
  configuredPlugins,
  currentPluginOfferNote,
  describePluginOffer,
  documentsToEnrich,
  offerActivation,
  optionalPluginOffers,
  pluginOfferNote,
  pluginOfferSessionNote,
  trackedFiles,
  uiComponentFiles,
  workspaceKibiRelease,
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
  const configured = configuredPlugins(kibi);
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
      expect(canonicalPluginName(name)).toBe(canonicalKibiPackageName(name));
  });

  test("names what a kibi block activates and declines", () => {
    const none = { names: new Set<string>(), activated: new Set<string>() };
    expect(configuredPlugins(undefined)).toEqual(none);
    expect(
      configuredPlugins({
        plugins: [{ package: "kibi-plugin-ui" }, null, 3, { package: 4 }],
        declinedPlugins: [JEV, 5],
      }),
    ).toEqual({
      names: new Set(["@getkibi/plugin-ui", JEV]),
      activated: new Set(["@getkibi/plugin-ui"]),
    });
    expect(configuredPlugins({ plugins: "x", declinedPlugins: "y" })).toEqual(
      none,
    );
    for (const malformed of [null, [], "kibi", 1])
      expect(configuredPlugins(malformed)).toBeNull();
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
      mode: "replace",
      alsoActivate: {
        "kibi.vocabulary-alignment.v1": "augment",
        "kibi.property-alignment.v1": "augment",
        "kibi.ontology-pack.v1": "augment",
      },
      reason:
        "6 prose documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching",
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
    expect(offerActivation(jev as never)).toBe(
      '"kibi.semantic-classifier.v1": { "mode": "augment" }, "kibi.vocabulary-alignment.v1": { "mode": "augment" }',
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
      `- @getkibi/plugin-ui (1 UI component file(s) found): ${activation}`,
      "Ask the person once, together with your other questions. On yes, install the plugin as a dev dependency with the project's package manager and add it to package.json kibi.plugins with the capabilities above; on no, add it to kibi.declinedPlugins. Either answer stops this offer.",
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
    write("package.json", "null");
    expect(currentPluginOfferNote(root)).not.toBeNull();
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

  test("is read from the nearest installed core", () => {
    expect(workspaceKibiRelease(root)).toBe("unknown");
    write("packages/core/release.json", manifest("2026.1.0"));
    expect(workspaceKibiRelease(root)).toBe("2026.1.0");
    write("node_modules/@getkibi/core/release.json", manifest("2026.2.0"));
    expect(workspaceKibiRelease(root)).toBe("2026.2.0");
    mkdirSync(path.join(root, "packages", "app"), { recursive: true });
    expect(workspaceKibiRelease(path.join(root, "packages", "app"))).toBe(
      "2026.2.0",
    );
  });

  test("is read beside the CLI where only it is hoisted", () => {
    write("store/@getkibi/cli/package.json", "{}");
    write("store/@getkibi/core/release.json", manifest("2026.3.0"));
    mkdirSync(path.join(root, "node_modules", "@getkibi"), {
      recursive: true,
    });
    symlinkSync(
      path.join(root, "store", "@getkibi", "cli"),
      path.join(root, "node_modules", "@getkibi", "cli"),
    );
    expect(workspaceKibiRelease(root)).toBe("2026.3.0");
  });

  test("is read beside the MCP server where only it is hoisted", () => {
    write("store/@getkibi/mcp/package.json", "{}");
    write("store/@getkibi/core/release.json", manifest("2026.4.0"));
    mkdirSync(path.join(root, "node_modules", "@getkibi"), {
      recursive: true,
    });
    symlinkSync(
      path.join(root, "store", "@getkibi", "mcp"),
      path.join(root, "node_modules", "@getkibi", "mcp"),
    );
    expect(workspaceKibiRelease(root)).toBe("2026.4.0");
  });

  test("is not read from above the repository or without one", () => {
    write("node_modules/@getkibi/core/release.json", manifest("2026.5.0"));
    const inner = path.join(root, "inner");
    mkdirSync(inner);
    expect(workspaceKibiRelease(inner)).toBe("2026.5.0");
    mkdirSync(path.join(inner, ".git"));
    expect(workspaceKibiRelease(inner)).toBe("unknown");
    rmSync(path.join(root, ".git"), { recursive: true, force: true });
    rmSync(path.join(inner, ".git"), { recursive: true });
    expect(workspaceKibiRelease(inner)).toBe("unknown");
  });

  test("ignores a manifest that names no release", () => {
    for (const release of [
      "../x",
      "v2026.1.0",
      "2026.1.0-rc",
      ["2026.1.0"],
      7,
    ]) {
      write(
        "node_modules/@getkibi/core/release.json",
        JSON.stringify({ release }),
      );
      expect(workspaceKibiRelease(root)).toBe("unknown");
    }
    for (const release of ["2026.12.0", "2026.1.12"]) {
      write("node_modules/@getkibi/core/release.json", manifest(release));
      expect(workspaceKibiRelease(root)).toBe(release);
    }
  });
});
