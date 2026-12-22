/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KIBI_PROTOCOL_VERSION } from "../../packages/cli/src/public/operations/result-envelope.ts";
import {
  type ChangesetEntry,
  OPERATION_PROTOCOL_VERSION,
  RELEASE_HISTORY_PATH,
  RELEASE_MANIFEST_PATH,
  type ReleaseManifest,
  type RepoIo,
  SHALLOW_CLONE_MESSAGE,
  buildDraftNotes,
  changesetReleaseProblems,
  checkRelease,
  currentCompatibility,
  fsRepo,
  isReleaseVersion,
  main,
  nextReleaseVersion,
  parseChangesetEntry,
  parseReleaseManifest,
  pendingDraftNotes,
  prepareRelease,
  releaseDate,
  releaseNotes,
  serializeManifest,
  writeRelease,
} from "../kibi-release.ts";
import { PACKAGE_CATALOG } from "../package-catalog.ts";

const repoRoot = join(import.meta.dir, "..", "..");
const NOV_4 = new Date("2026-11-04T05:00:00Z");

/** An in-memory repository holding every publishable package at `versions`. */
function memoryRepo(
  versions: Record<string, string> = {},
  files: Record<string, string> = {},
  unpublished: readonly string[] = [],
): RepoIo & { files: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(files));
  for (const entry of PACKAGE_CATALOG) {
    if (!entry.publishable) continue;
    map.set(
      `packages/${entry.dir}/package.json`,
      JSON.stringify({
        name: entry.npmName,
        version: versions[entry.npmName] ?? "1.0.0",
      }),
    );
  }
  return {
    root: "/memory",
    files: map,
    read: (p) => map.get(p),
    write: (p, content) => {
      map.set(p, content);
    },
    isPublished: (release) => !unpublished.includes(release),
    list: (dir) =>
      [...map.keys()]
        .filter((p) => p.startsWith(`${dir}/`))
        .map((p) => p.slice(dir.length + 1))
        .filter((p) => !p.includes("/")),
  };
}

/** A changeset that bumps `pkg` and carries a valid release entry. */
function changeset(
  marker = "fix",
  title = "Fixed thing.",
  text = "What users notice.",
  pkg = "@getkibi/cli",
): string {
  return `---\n"${pkg}": patch\n---\n\n<!-- release: ${marker} -->\n\n**${title}** ${text}\n\nTechnical summary.\n`;
}

function allPackages(version = "1.0.0"): Record<string, string> {
  return Object.fromEntries(
    PACKAGE_CATALOG.filter((e) => e.publishable).map((e) => [
      e.npmName,
      version,
    ]),
  );
}

function manifest(overrides: Partial<ReleaseManifest> = {}): ReleaseManifest {
  return {
    release: "2026.11.0",
    date: "2026-11-03",
    packages: allPackages(),
    compatibility: currentCompatibility(),
    ...overrides,
  };
}

function released(
  m: ReleaseManifest,
  history: ReleaseManifest[] = [m],
): Record<string, string> {
  return {
    [RELEASE_MANIFEST_PATH]: serializeManifest(m),
    [RELEASE_HISTORY_PATH]: `${JSON.stringify(history, null, 2)}\n`,
  };
}

describe("nextReleaseVersion", () => {
  test("starts a month at .0 and counts releases within it", () => {
    expect(nextReleaseVersion(undefined, NOV_4)).toBe("2026.11.0");
    expect(nextReleaseVersion("2026.10.7", NOV_4)).toBe("2026.11.0");
    expect(
      nextReleaseVersion("2025.12.3", new Date("2026-01-02T00:00:00Z")),
    ).toBe("2026.1.0");
    expect(nextReleaseVersion("2026.11.0", NOV_4)).toBe("2026.11.1");
    expect(nextReleaseVersion("2026.11.9", NOV_4)).toBe("2026.11.10");
  });

  test("never goes backwards when the clock is behind the last release", () => {
    expect(nextReleaseVersion("2026.12.2", NOV_4)).toBe("2026.12.3");
    expect(nextReleaseVersion("2027.1.0", NOV_4)).toBe("2027.1.1");
  });

  test("rejects a malformed previous version", () => {
    expect(() => nextReleaseVersion("2026.13.0", NOV_4)).toThrow(
      "Invalid Kibi release version '2026.13.0'",
    );
    expect(() => nextReleaseVersion("2026.11.01", NOV_4)).toThrow();
  });

  test("release versions are calendar triples", () => {
    expect(isReleaseVersion("2026.11.0")).toBe(true);
    expect(isReleaseVersion("2026.0.1")).toBe(false);
    expect(isReleaseVersion("2.41.0")).toBe(false);
    expect(isReleaseVersion(2026)).toBe(false);
  });
});

describe("parseReleaseManifest", () => {
  test("accepts a complete manifest", () => {
    expect(parseReleaseManifest(serializeManifest(manifest()))).toStrictEqual(
      manifest(),
    );
  });

  test("names every bad field", () => {
    expect(() =>
      parseReleaseManifest(
        JSON.stringify({ release: "x", date: "today", packages: { a: 1 } }),
      ),
    ).toThrow(
      "Invalid Kibi release manifest: bad release, date, packages, compatibility",
    );
    expect(() =>
      parseReleaseManifest(
        JSON.stringify({
          ...manifest(),
          compatibility: { ...currentCompatibility(), pluginApi: 1 },
        }),
      ),
    ).toThrow("bad compatibility");
  });
});

describe("compatibility", () => {
  test("declares the versions the source code uses", () => {
    expect(OPERATION_PROTOCOL_VERSION).toBe(KIBI_PROTOCOL_VERSION);
    const compat = currentCompatibility();
    expect(compat.kbSchema.migratesFrom).toBeLessThanOrEqual(
      compat.kbSchema.current,
    );
    expect(compat.pluginApi).toBe("kibi.plugin.v1");
  });
});

describe("prepareRelease", () => {
  test("does nothing without pending changesets", () => {
    const repo = memoryRepo({}, { ".changeset/README.md": "docs" });
    expect(prepareRelease(repo, NOV_4)).toStrictEqual({ action: "none" });
    expect(repo.files.has(".changeset/kibi-release-manifest.md")).toBe(false);
  });

  test("adds a @getkibi/core patch changeset when nothing bumps @getkibi/core", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/feature.md": changeset("new"),
      },
    );
    expect(prepareRelease(repo, NOV_4)).toStrictEqual({
      action: "added-carrier",
      release: "2026.11.1",
      draft: "releases/notes/2026.11.1.md",
    });
    expect(repo.files.get(".changeset/kibi-release-manifest.md")).toBe(
      '---\n"@getkibi/core": patch\n---\n\n<!-- release: internal -->\n\n**Release manifest.** Ships the release manifest for Kibi 2026.11.1.\n',
    );
    expect(changesetReleaseProblems(repo)).toStrictEqual([]);
  });

  test("leaves an existing @getkibi/core bump alone", () => {
    const repo = memoryRepo(
      {},
      {
        ".changeset/core.md": changeset(
          "fix",
          "Core.",
          "Fixed.",
          "@getkibi/core",
        ),
      },
    );
    expect(prepareRelease(repo, NOV_4)).toStrictEqual({
      action: "already-carried",
      release: "2026.11.0",
      draft: "releases/notes/2026.11.0.md",
    });
    expect(repo.files.has(".changeset/kibi-release-manifest.md")).toBe(false);
  });
});

describe("writeRelease", () => {
  test("keeps the current release when no package version moved", () => {
    const repo = memoryRepo({}, released(manifest()));
    const before = new Map(repo.files);
    const result = writeRelease(repo, NOV_4);
    expect(result.action).toBe("unchanged");
    expect(result.manifest.release).toBe("2026.11.0");
    expect(repo.files).toStrictEqual(before);
  });

  test("assigns the next release and prepends it to the history", () => {
    const previous = manifest();
    const repo = memoryRepo(
      { "@getkibi/core": "1.0.1", "@getkibi/cli": "1.1.0" },
      released(previous),
    );
    const result = writeRelease(repo, NOV_4);
    expect(result.action).toBe("released");
    expect(result.manifest.release).toBe("2026.11.1");
    expect(result.manifest.date).toBe("2026-11-04");
    expect(result.manifest.packages["@getkibi/cli"]).toBe("1.1.0");
    const history = JSON.parse(
      repo.files.get(RELEASE_HISTORY_PATH) ?? "[]",
    ) as ReleaseManifest[];
    expect(history.map((entry) => entry.release)).toStrictEqual([
      "2026.11.1",
      "2026.11.0",
    ]);
    expect(checkRelease(repo)).toStrictEqual([]);
  });

  test("refuses a release in which @getkibi/core cannot ship the manifest", () => {
    const repo = memoryRepo({ "@getkibi/cli": "1.1.0" }, released(manifest()));
    expect(() => writeRelease(repo, NOV_4)).toThrow(
      "@getkibi/core was not bumped",
    );
  });

  test("writes the first release when no manifest exists", () => {
    const repo = memoryRepo();
    expect(writeRelease(repo, NOV_4).manifest.release).toBe("2026.11.0");
    expect(checkRelease(repo)).toStrictEqual([]);
  });
});

describe("an unpublished release", () => {
  test("prepare names the manifest's release instead of the next one", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/feature.md": changeset("new"),
      },
      ["2026.11.0"],
    );
    expect(prepareRelease(repo, NOV_4)).toStrictEqual({
      action: "added-carrier",
      release: "2026.11.0",
      draft: "releases/notes/2026.11.0.md",
    });
  });

  test("write keeps the number, refreshes the date and versions, and replaces its history entry", () => {
    const older = manifest({ release: "2026.10.3", date: "2026-10-30" });
    const unpublished = manifest();
    const repo = memoryRepo(
      { "@getkibi/core": "1.0.1", "@getkibi/cli": "1.1.0" },
      released(unpublished, [unpublished, older]),
      ["2026.11.0"],
    );
    const result = writeRelease(repo, NOV_4);
    expect(result.action).toBe("released");
    expect(result.manifest.release).toBe("2026.11.0");
    expect(result.manifest.date).toBe("2026-11-04");
    expect(result.manifest.packages["@getkibi/cli"]).toBe("1.1.0");
    const history = JSON.parse(
      repo.files.get(RELEASE_HISTORY_PATH) ?? "[]",
    ) as ReleaseManifest[];
    expect(history.map((entry) => entry.release)).toStrictEqual([
      "2026.11.0",
      "2026.10.3",
    ]);
    expect(history[0]?.packages["@getkibi/cli"]).toBe("1.1.0");
    expect(checkRelease(repo)).toStrictEqual([]);
  });

  test("a published release still gets the next number", () => {
    const repo = memoryRepo(
      { "@getkibi/core": "1.0.1" },
      released(manifest()),
      ["2026.11.7"],
    );
    expect(writeRelease(repo, NOV_4).manifest.release).toBe("2026.11.1");
  });
});

describe("fsRepo isPublished", () => {
  function git(cwd: string, ...args: string[]) {
    const result = Bun.spawnSync(["git", ...args], { cwd });
    expect(result.exitCode).toBe(0);
  }

  test("is true only for a release with a kibi@ tag", () => {
    const dir = mkdtempSync(join(tmpdir(), "kibi-release-tags-"));
    try {
      git(dir, "init", "-q");
      git(
        dir,
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-q",
        "--allow-empty",
        "-m",
        "init",
      );
      git(dir, "tag", "kibi@2026.11.0");
      const repo = fsRepo(dir);
      expect(repo.isPublished("2026.11.0")).toBe(true);
      expect(repo.isPublished("2026.11.1")).toBe(false);
      expect(repo.isPublished("2026.11")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("tells a shallow clone from a full one", () => {
    const source = mkdtempSync(join(tmpdir(), "kibi-release-full-"));
    const shallow = mkdtempSync(join(tmpdir(), "kibi-release-shallow-"));
    try {
      git(source, "init", "-q");
      for (const message of ["one", "two"])
        git(
          source,
          "-c",
          "user.name=t",
          "-c",
          "user.email=t@example.com",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-q",
          "--allow-empty",
          "-m",
          message,
        );
      expect(fsRepo(source).isShallow?.()).toBe(false);
      rmSync(shallow, { recursive: true, force: true });
      git(tmpdir(), "clone", "-q", "--depth", "1", `file://${source}`, shallow);
      expect(fsRepo(shallow).isShallow?.()).toBe(true);
      // Where git cannot answer there is nothing to refuse.
      expect(fsRepo(join(source, "missing")).isShallow?.()).toBe(false);
    } finally {
      rmSync(source, { recursive: true, force: true });
      rmSync(shallow, { recursive: true, force: true });
    }
  });

  test("fails loudly when git cannot answer", () => {
    const dir = mkdtempSync(join(tmpdir(), "kibi-release-nogit-"));
    try {
      expect(() => fsRepo(dir).isPublished("2026.11.0")).toThrow(
        "Cannot tell whether Kibi 2026.11.0 was published",
      );
      expect(() =>
        fsRepo(join(dir, "missing")).isPublished("2026.11.0"),
      ).toThrow("Cannot tell whether Kibi 2026.11.0 was published");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("checkRelease", () => {
  test("reports a missing or unreadable manifest", () => {
    expect(checkRelease(memoryRepo())).toStrictEqual([
      `${RELEASE_MANIFEST_PATH} is missing`,
    ]);
    expect(
      checkRelease(memoryRepo({}, { [RELEASE_MANIFEST_PATH]: "{}" })),
    ).toStrictEqual([
      "Invalid Kibi release manifest: bad release, date, packages, compatibility",
    ]);
  });

  test("reports drifted, unlisted and unknown packages", () => {
    const listed = Object.fromEntries(
      Object.entries(allPackages()).filter(([name]) => name !== "@getkibi/mcp"),
    );
    const m = manifest({ packages: { ...listed, "kibi-gone": "1.0.0" } });
    const older = manifest({ release: "2026.10.0", date: "2026-10-06" });
    const repo = memoryRepo(
      { "@getkibi/cli": "1.2.0" },
      released(m, [m, older]),
    );
    expect(checkRelease(repo)).toStrictEqual([
      "@getkibi/cli is 1.2.0 but Kibi 2026.11.0 lists 1.0.0",
      "@getkibi/mcp@1.0.0 is not listed in Kibi 2026.11.0",
      "Kibi 2026.11.0 lists kibi-gone, which is not a publishable package",
    ]);

    // A brand-new publishable package absent from every prior release in history
    // passes checkRelease while a pending changeset names it, and fails if it
    // appeared in an earlier release in history.
    const withPendingNew = memoryRepo(
      {},
      {
        ...released(manifest({ packages: listed })),
        ".changeset/new-mcp.md": changeset(
          "new",
          "New.",
          "Added.",
          "@getkibi/mcp",
        ),
      },
    );
    expect(checkRelease(withPendingNew)).toStrictEqual([]);

    const previouslyReleased = memoryRepo(
      {},
      {
        ...released(manifest({ release: "2026.11.1", packages: listed }), [
          manifest({ release: "2026.11.1", packages: listed }),
          manifest({ release: "2026.11.0" }),
        ]),
        ".changeset/new-mcp.md": changeset(
          "new",
          "New.",
          "Added.",
          "@getkibi/mcp",
        ),
      },
    );
    expect(checkRelease(previouslyReleased)).toStrictEqual([
      "@getkibi/mcp@1.0.0 is not listed in Kibi 2026.11.1",
    ]);
  });

  test("lets a package no release has named yet wait for the next release", () => {
    const listed = Object.fromEntries(
      Object.entries(allPackages()).filter(([name]) => name !== "@getkibi/mcp"),
    );
    const m = manifest({ packages: listed });
    const older = manifest({ release: "2026.10.0", packages: listed });
    expect(checkRelease(memoryRepo({}, released(m, [m, older])))).toStrictEqual(
      [],
    );
  });

  test("fails a pending changeset whose claim has no test", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/claim.md": changeset(
          "fix",
          "Title.",
          "It is refused with `SOME_CODE`.",
        ),
      },
    );
    const problems = checkRelease(repo);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(".changeset/claim.md: refusal claim");
    expect(problems[0]).toContain("has no test");
  });

  test("a claim link stays out of the release notes entry", () => {
    const parsed = parseChangesetEntry(
      "a.md",
      changeset(
        "fix",
        "Fixed.",
        "It is refused. <!-- test: a.test.ts::one -->",
      ),
    );
    expect(parsed.entry?.text).toBe("It is refused.");
  });

  test("requires the history to start with the manifest, newest first", () => {
    const m = manifest({ release: "2026.11.2" });
    const out = [
      manifest({ release: "2026.11.0" }),
      manifest({ release: "2026.11.1" }),
    ];
    const repo = memoryRepo({}, released(m, [m, ...out]));
    expect(checkRelease(repo)).toStrictEqual([
      `${RELEASE_HISTORY_PATH} is not newest first at 2026.11.0, 2026.11.1`,
    ]);
    const stale = memoryRepo({}, released(m, [manifest()]));
    expect(checkRelease(stale)).toStrictEqual([
      `${RELEASE_HISTORY_PATH} must start with the entry in ${RELEASE_MANIFEST_PATH}`,
    ]);
    const broken = memoryRepo(
      {},
      { ...released(m), [RELEASE_HISTORY_PATH]: "{}" },
    );
    expect(checkRelease(broken)).toStrictEqual([
      `${RELEASE_HISTORY_PATH} must hold a JSON array`,
      `${RELEASE_HISTORY_PATH} must start with the entry in ${RELEASE_MANIFEST_PATH}`,
    ]);
  });

  test("reports a pending changeset that names a package outside the workspace", () => {
    const m = manifest();
    const repo = memoryRepo(
      {},
      {
        ...released(m),
        ".changeset/README.md": "# Changesets\n",
        ".changeset/ok.md": changeset(),
        ".changeset/old.md": changeset().replace("@getkibi/cli", "kibi-cli"),
        "packages/extra/package.json": JSON.stringify({ name: "kibi-extra" }),
        "packages/unnamed/package.json": "{}",
      },
    );
    repo.files.set(
      ".changeset/extra.md",
      changeset().replace("@getkibi/cli", "kibi-extra"),
    );
    const listed = repo.list;
    const withDirs: RepoIo = {
      ...repo,
      list: (dir) =>
        dir === "packages" ? ["extra", "unnamed", "missing"] : listed(dir),
    };
    expect(checkRelease(withDirs)).toStrictEqual([
      ".changeset/old.md names kibi-cli, which is not a workspace package",
    ]);
  });

  test("the committed manifest matches this tree", () => {
    expect(checkRelease(fsRepo(repoRoot))).toStrictEqual([]);
    const shipped = JSON.parse(
      readFileSync(join(repoRoot, "packages/core/package.json"), "utf8"),
    ) as { files: string[] };
    expect(shipped.files).toContain("release.json");
  });
});

describe("releaseNotes", () => {
  test("lists every package and the compatibility versions", () => {
    const notes = releaseNotes(manifest());
    expect(notes).toStartWith(
      "Kibi 2026.11.0 (2026-11-03) is this exact package set:",
    );
    expect(notes).toContain("| `@getkibi/cli` | 1.0.0 |");
    expect(notes).toContain(
      `- KB schema ${currentCompatibility().kbSchema.current} (\`kibi migrate\` upgrades from schema 1)`,
    );
    expect(notes).toContain("- Plugin API `kibi.plugin.v1`");
  });
});

describe("releaseDate", () => {
  test("uses KIBI_RELEASE_DATE when set", () => {
    expect(releaseDate({ KIBI_RELEASE_DATE: "2026-12-01" }).toISOString()).toBe(
      "2026-12-01T00:00:00.000Z",
    );
    expect(() => releaseDate({ KIBI_RELEASE_DATE: "soon" })).toThrow(
      "KIBI_RELEASE_DATE must be YYYY-MM-DD, got 'soon'",
    );
    const now = Date.now();
    expect(releaseDate({}).getTime()).toBeGreaterThanOrEqual(now - 1000);
  });
});

describe("main", () => {
  const env = { KIBI_RELEASE_DATE: "2026-11-04" };

  function run(argv: string[], repo: RepoIo) {
    const log = spyOn(console, "log").mockImplementation(() => {});
    const error = spyOn(console, "error").mockImplementation(() => {});
    const write = spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      const code = main(argv, repo, env);
      return {
        code,
        out: [
          ...log.mock.calls.map((c) => String(c[0])),
          ...write.mock.calls.map((c) => String(c[0])),
        ].join("\n"),
        err: error.mock.calls.map((c) => String(c[0])).join("\n"),
      };
    } finally {
      log.mockRestore();
      error.mockRestore();
      write.mockRestore();
    }
  }

  test("runs a whole release: prepare, version bump, write, check, notes", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/feature.md": changeset("new"),
      },
    );
    const draftLine =
      "Kibi 2026.11.1: wrote draft release notes to releases/notes/2026.11.1.md; edit them in the release pull request.";
    expect(run(["prepare"], repo).out).toBe(
      `Kibi 2026.11.1: added .changeset/kibi-release-manifest.md so @getkibi/core ships the release manifest.\n${draftLine}`,
    );
    expect(run(["prepare"], repo).out).toBe(
      `Kibi 2026.11.1: @getkibi/core is already bumped.\n${draftLine}`,
    );
    // What `changeset version` does to the package versions.
    const bumped = memoryRepo(
      { "@getkibi/core": "1.0.1", "@getkibi/cli": "1.1.0" },
      released(manifest()),
    );
    expect(run(["check"], bumped)).toMatchObject({ code: 1 });
    expect(run(["write"], bumped).out).toBe(
      `Wrote Kibi 2026.11.1 to ${RELEASE_MANIFEST_PATH} and ${RELEASE_HISTORY_PATH}.`,
    );
    expect(run(["write"], bumped).out).toBe(
      "No package versions changed; Kibi 2026.11.1 stays current.",
    );
    expect(run(["check"], bumped)).toMatchObject({
      code: 0,
      out: "Kibi release manifest is current (2026.11.1).",
    });
    expect(run(["version"], bumped).out).toBe("2026.11.1");
    expect(run(["notes"], bumped).out).toContain("| `@getkibi/cli` | 1.1.0 |");
    // The edited draft leads the GitHub release body.
    bumped.files.set(
      "releases/notes/2026.11.1.md",
      "<!-- Draft. -->\n\n## New\n\n- **Thing.** Works.\n",
    );
    expect(run(["notes"], bumped).out).toStartWith(
      "## New\n\n- **Thing.** Works.\n\nKibi 2026.11.1 (",
    );
  });

  test("prepare stops at a shallow clone, before changeset version can loop on it", () => {
    const repo = {
      ...memoryRepo(
        {},
        { ...released(manifest()), ".changeset/f.md": changeset("new") },
      ),
      isShallow: () => true,
    };
    const result = run(["prepare"], repo);
    expect(result.code).toBe(1);
    expect(result.err).toBe(SHALLOW_CLONE_MESSAGE);
    expect(result.err).toContain("git fetch --unshallow --tags");
    // Nothing was written: the carrier changeset and the draft are absent.
    expect(repo.files.has(".changeset/kibi-release-manifest.md")).toBe(false);
    const full = { ...repo, isShallow: () => false };
    expect(run(["prepare"], full).code).toBe(0);
  });

  test("draft-notes prints the draft, or the problems that stop it", () => {
    const ok = memoryRepo(
      {},
      { ".changeset/a.md": changeset("new", "Added.", "Yes.") },
    );
    expect(run(["draft-notes"], ok)).toMatchObject({
      code: 0,
      out: "## New\n\n- **Added.** Yes.\n",
    });
    const bad = memoryRepo(
      {},
      { ".changeset/a.md": '---\n"@getkibi/cli": patch\n---\n\nNo marker.\n' },
    );
    const result = run(["draft-notes"], bad);
    expect(result.code).toBe(1);
    expect(result.err).toContain("✗ .changeset/a.md has no release marker");
  });

  test("reports problems and usage", () => {
    const repo = memoryRepo({}, released(manifest()));
    expect(run(["prepare"], repo).out).toBe(
      "No pending changesets; no Kibi release to prepare.",
    );
    const drifted = memoryRepo(
      { "@getkibi/cli": "9.9.9" },
      released(manifest()),
    );
    const result = run(["check"], drifted);
    expect(result.code).toBe(1);
    expect(result.err).toContain(
      "✗ @getkibi/cli is 9.9.9 but Kibi 2026.11.0 lists 1.0.0",
    );
    expect(result.err).toContain("bun run version-packages");
    expect(run(["bogus"], repo)).toMatchObject({ code: 2 });
    expect(() => run(["notes"], memoryRepo())).toThrow("is missing");
    expect(() => run(["version"], memoryRepo())).toThrow("is missing");
  });
});

function entry(overrides: Partial<ChangesetEntry> = {}): ChangesetEntry {
  return {
    file: "a.md",
    category: "fix",
    highlight: false,
    title: "A fix.",
    text: "It works.",
    ...overrides,
  };
}

describe("parseChangesetEntry", () => {
  test("reads the category, the highlight flag, the title and the first paragraph", () => {
    const markdown =
      '---\n"@getkibi/cli": patch\n---\n\n<!--release:  performance , highlight -->\n\n**Smaller answers.** 22 to 35%\nsmaller (benchmark, 27 runs).\n\nTechnical summary.\n';
    expect(parseChangesetEntry("a.md", markdown)).toStrictEqual({
      problems: [],
      entry: {
        file: "a.md",
        category: "performance",
        highlight: true,
        title: "Smaller answers.",
        text: "22 to 35% smaller (benchmark, 27 runs).",
      },
    });
  });

  test("accepts every category, CRLF line ends and a title with no text", () => {
    for (const category of ["new", "behaviour", "fix", "internal"]) {
      const parsed = parseChangesetEntry(
        "a.md",
        `---\r\n"@getkibi/cli": patch\r\n---\r\n<!-- release: ${category} -->\r\n\r\n**Title.**\r\n`,
      );
      expect(parsed.problems).toStrictEqual([]);
      expect(parsed.entry).toMatchObject({
        category,
        title: "Title.",
        text: "",
      });
    }
  });

  test("reports a missing marker", () => {
    for (const body of ["", "**Title.** Text.\n", "\n\n"]) {
      expect(
        parseChangesetEntry(
          "a.md",
          `---\n"@getkibi/cli": patch\n---\n\n${body}`,
        ).problems,
      ).toStrictEqual([
        ".changeset/a.md has no release marker on the first line of its body; expected <!-- release: <category>[, highlight] -->",
      ]);
    }
  });

  test("reports a malformed marker", () => {
    for (const marker of [
      "<!-- release fix -->",
      "<!-- release: fix",
      "<!-- note -->",
    ]) {
      expect(
        parseChangesetEntry(
          "a.md",
          `---\n"@getkibi/cli": patch\n---\n\n${marker}\n\n**T.** x\n`,
        ).problems,
      ).toStrictEqual([
        `.changeset/a.md has a malformed release marker '${marker}'; expected <!-- release: <category>[, highlight] -->`,
      ]);
    }
  });

  test("reports an unknown category and an unknown flag", () => {
    const parsed = parseChangesetEntry(
      "a.md",
      '---\n"@getkibi/cli": patch\n---\n\n<!-- release: feature, loud -->\n\n**T.** x\n',
    );
    expect(parsed.entry).toBeUndefined();
    expect(parsed.problems).toStrictEqual([
      ".changeset/a.md has release category 'feature'; use one of new, performance, behaviour, fix, internal",
      ".changeset/a.md has release flag 'loud'; the only flag is highlight",
    ]);
    expect(
      parseChangesetEntry("a.md", "<!-- release: -->\n\n**T.** x\n")
        .problems[0],
    ).toContain("release category ''");
  });

  test("reports a first paragraph without a bold title ending in a period", () => {
    for (const paragraph of [
      "Plain sentence.",
      "**No period** text.",
      "**Title.**text",
      "Text first. **Title.** later",
      "",
    ]) {
      const problems = parseChangesetEntry(
        "a.md",
        `---\n"@getkibi/cli": patch\n---\n\n<!-- release: fix -->\n\n${paragraph}\n`,
      ).problems;
      expect(problems).toHaveLength(1);
      expect(problems[0]).toStartWith(
        ".changeset/a.md must follow its release marker with a paragraph that opens with a bold title ending in a period",
      );
    }
  });

  test("a performance entry needs a measured number in its first paragraph", () => {
    const performance = (paragraph: string) =>
      parseChangesetEntry(
        "a.md",
        `<!-- release: performance -->\n\n${paragraph}\n\nSee 12 runs below.\n`,
      );
    expect(performance("**Faster 2x.** Much faster.").problems).toStrictEqual([
      ".changeset/a.md is a performance entry without a measured number; state at least one in its first paragraph, with what it was measured on, such as '22 to 35% smaller (benchmark, 27 runs)'",
    ]);
    expect(
      performance("**Faster.** 11% fewer turns (27 runs).").problems,
    ).toStrictEqual([]);
  });
});

describe("changesetReleaseProblems", () => {
  test("checks every pending changeset but the README, in file-name order", () => {
    const repo = memoryRepo(
      {},
      {
        ".changeset/README.md": "# Changesets\n",
        ".changeset/b.md": '---\n"@getkibi/cli": patch\n---\n\nNo marker.\n',
        ".changeset/a.md": changeset("nope"),
        ".changeset/c.md": changeset(),
      },
    );
    expect(changesetReleaseProblems(repo)).toStrictEqual([
      ".changeset/a.md has release category 'nope'; use one of new, performance, behaviour, fix, internal",
      ".changeset/b.md has no release marker on the first line of its body; expected <!-- release: <category>[, highlight] -->",
    ]);
  });

  test("release:check fails on them and names the file", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/b.md": '---\n"@getkibi/cli": patch\n---\n\nNo marker.\n',
      },
    );
    expect(checkRelease(repo)).toStrictEqual([
      ".changeset/b.md has no release marker on the first line of its body; expected <!-- release: <category>[, highlight] -->",
    ]);
  });
});

describe("buildDraftNotes", () => {
  test("groups entries into sections in a fixed order and file-name order", () => {
    const notes = buildDraftNotes([
      entry({ file: "z.md", category: "fix", title: "Last fix.", text: "Z." }),
      entry({
        file: "b.md",
        category: "behaviour",
        title: "Changed.",
        text: "B.",
      }),
      entry({ file: "a.md", category: "fix", title: "First fix.", text: "A." }),
      entry({
        file: "d.md",
        category: "performance",
        title: "Faster.",
        text: "3x.",
      }),
      entry({ file: "c.md", category: "new", title: "Added.", text: "C." }),
    ]);
    expect(notes).toBe(
      [
        "## New",
        "",
        "- **Added.** C.",
        "",
        "## Performance",
        "",
        "- **Faster.** 3x.",
        "",
        "## Behaviour changes",
        "",
        "- **Changed.** B.",
        "",
        "## Fixes",
        "",
        "- **First fix.** A.",
        "- **Last fix.** Z.",
        "",
      ].join("\n"),
    );
  });

  test("puts highlighted entries of any category first and only there", () => {
    const notes = buildDraftNotes([
      entry({ file: "a.md", category: "fix", title: "Plain fix." }),
      entry({
        file: "b.md",
        category: "new",
        highlight: true,
        title: "Big.",
        text: "B.",
      }),
      entry({
        file: "c.md",
        category: "internal",
        highlight: true,
        title: "Rebuilt.",
        text: "C.",
      }),
    ]);
    expect(notes).toBe(
      [
        "## Highlights",
        "",
        "- **Big.** B.",
        "- **Rebuilt.** C.",
        "",
        "## Fixes",
        "",
        "- **Plain fix.** It works.",
        "",
      ].join("\n"),
    );
  });

  test("folds internal entries into one closing line and omits empty sections", () => {
    const notes = buildDraftNotes([
      entry({
        file: "a.md",
        category: "internal",
        title: "Package pages describe each package.",
      }),
      entry({ file: "b.md", category: "internal", title: "Tests run faster." }),
      entry({ file: "c.md", category: "new", title: "Added.", text: "" }),
    ]);
    expect(notes).toBe(
      "## New\n\n- **Added.**\n\nAlso in this release: Package pages describe each package, Tests run faster.\n",
    );
    expect(notes).not.toContain("## Fixes");
  });

  test("is empty when there is nothing to say", () => {
    expect(buildDraftNotes([])).toBe("");
  });
});

describe("draft release notes", () => {
  test("prepare writes the draft, headed as a draft, from the pending changesets", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/b.md": changeset("new", "Second.", "Two."),
        ".changeset/a.md": changeset("fix", "First.", "One."),
      },
    );
    prepareRelease(repo, NOV_4);
    const draft = repo.files.get("releases/notes/2026.11.1.md") ?? "";
    expect(draft).toStartWith("<!-- Draft release notes for Kibi 2026.11.1");
    expect(draft).toContain("Edit this file in the release pull request");
    expect(draft).toContain(
      "## New\n\n- **Second.** Two.\n\n## Fixes\n\n- **First.** One.\n",
    );
    // The carrier changeset is not a release note.
    expect(draft).not.toContain("Release manifest");
    prepareRelease(repo, NOV_4);
    expect(repo.files.get("releases/notes/2026.11.1.md")).toBe(draft);
  });

  test("prepare refuses changesets without a valid entry and writes nothing", () => {
    const repo = memoryRepo(
      {},
      {
        ...released(manifest()),
        ".changeset/a.md": '---\n"@getkibi/cli": patch\n---\n\nNo marker.\n',
      },
    );
    expect(() => prepareRelease(repo, NOV_4)).toThrow(
      "Cannot build release notes:\n.changeset/a.md has no release marker",
    );
    expect(repo.files.has("releases/notes/2026.11.1.md")).toBe(false);
    expect(repo.files.has(".changeset/kibi-release-manifest.md")).toBe(false);
  });

  test("fsRepo writes the draft into a folder that does not exist yet", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-release-notes-"));
    try {
      const repo = fsRepo(root);
      repo.write("releases/notes/2026.11.1.md", "Draft.\n");
      expect(repo.read("releases/notes/2026.11.1.md")).toBe("Draft.\n");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("draft-notes prints the pending changesets, or their problems", () => {
    const repo = memoryRepo(
      {},
      { ".changeset/a.md": changeset("new", "Added.", "Yes.") },
    );
    expect(pendingDraftNotes(repo)).toBe("## New\n\n- **Added.** Yes.\n");
    expect(pendingDraftNotes(memoryRepo())).toBe("");
  });
});

describe("the changelog generator", () => {
  const generator = require("../../.changeset/changelog.cjs") as {
    default: {
      getReleaseLine: (
        changeset: { summary: string; id: string; releases: unknown[] },
        type: string,
        options: unknown,
      ) => Promise<string>;
      getDependencyReleaseLine: (...args: unknown[]) => Promise<string>;
    };
    stripReleaseMarker: (summary: string) => string;
  };
  const markdown = changeset("new", "Added.", "Yes.");

  test("leaves the release marker out of the changelog entry", async () => {
    const summary = markdown.replace(/^---[\s\S]*?---\n\n/, "").trim();
    const line = await generator.default.getReleaseLine(
      { summary, id: "a", releases: [] },
      "patch",
      null,
    );
    expect(line).toContain("- **Added.** Yes.");
    expect(line).toContain("Technical summary.");
    expect(line).not.toContain("<!--");
  });

  test("strips exactly the marker that the release script reads", () => {
    for (const marker of ["new", "performance, highlight", "internal"]) {
      const body = `<!-- release: ${marker} -->\n\n**T.** 5 x`;
      expect(parseChangesetEntry("a.md", body).entry).toBeDefined();
      expect(generator.stripReleaseMarker(body)).toBe("**T.** 5 x");
    }
    expect(generator.stripReleaseMarker("Plain summary.")).toBe(
      "Plain summary.",
    );
  });

  test("leaves claim test links out of the changelog entry", () => {
    expect(
      generator.stripReleaseMarker(
        "<!-- release: fix -->\n\n**T.** It is refused. <!-- test: a.test.ts::one -->\n\nMore.",
      ),
    ).toBe("**T.** It is refused.\n\nMore.");
  });

  test("passes dependency lines through unchanged", async () => {
    const line = await generator.default.getDependencyReleaseLine(
      [],
      [{ name: "@getkibi/core", newVersion: "1.0.1" }],
      null,
    );
    expect(typeof line).toBe("string");
  });
});
