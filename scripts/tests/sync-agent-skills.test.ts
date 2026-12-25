import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  EXPECTED_SKILL_IDS,
  HASH_MANIFEST_NAME,
  type PlannedFile,
  assertCanonicalSourceComplete,
  canonicalSkillsDir,
  computeHashManifest,
  diffMirror,
  main,
  mirrorSkillsDir,
  parseArgs,
  planSkillMirror,
  processTarget,
  repoRootFromScript,
  syncAgentSkills,
  syncAgentSkillsUnlocked,
  transformVibeSkillFrontmatter,
  transformZcodeSkillFrontmatter,
} from "../sync-agent-skills";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "kibi-sync-skills-"));
  roots.push(root);
  return root;
}

function writeCanonical(
  root: string,
  extraFile?: { skill: string; rel: string; body: string },
) {
  for (const id of EXPECTED_SKILL_IDS) {
    mkdirSync(join(root, "packages/runtime/src/skills", id), {
      recursive: true,
    });
    writeFileSync(
      join(root, "packages/runtime/src/skills", id, "SKILL.md"),
      `# ${id}\n`,
    );
  }
  if (extraFile) {
    const path = join(
      root,
      "packages/runtime/src/skills",
      extraFile.skill,
      extraFile.rel,
    );
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, extraFile.body);
  }
}

describe("sync-agent-skills argument parsing", () => {
  test("defaults to write mode for all targets", () => {
    expect(parseArgs([])).toEqual({
      mode: "write",
      targets: [
        "cli",
        "cursor",
        "codex",
        "zcode",
        "claude",
        "vibe",
        "antigravity",
        "opencode",
        "openclaw",
        "pi",
        "dsh",
      ],
    });
    expect(parseArgs(["--write"])).toEqual({
      mode: "write",
      targets: [
        "cli",
        "cursor",
        "codex",
        "zcode",
        "claude",
        "vibe",
        "antigravity",
        "opencode",
        "openclaw",
        "pi",
        "dsh",
      ],
    });
    expect(parseArgs(["--check", "--target", "cursor"])).toEqual({
      mode: "check",
      targets: ["cursor"],
    });
    expect(parseArgs(["--check", "--target", "opencode"]).targets).toEqual([
      "opencode",
    ]);
    expect(parseArgs(["--check", "--target", "vibe"])).toEqual({
      mode: "check",
      targets: ["vibe"],
    });
    expect(
      parseArgs(["--target", "codex", "--target", "cursor"]).targets,
    ).toEqual(["codex", "cursor"]);
  });

  test("rejects unknown flags, positionals, and bad targets", () => {
    expect(() => parseArgs(["--nope"])).toThrow("Unknown flag");
    expect(() => parseArgs(["extra"])).toThrow("Unexpected positional");
    expect(() => parseArgs(["--target"])).toThrow("--target requires");
    expect(() => parseArgs(["--target", "mcp"])).toThrow("--target requires");
  });
});

describe("sync-agent-skills planning and drift", () => {
  test("parses BOM-prefixed CRLF frontmatter while preserving the body bytes", () => {
    const body = "# body\r\n\r\nbody bytes stay CRLF\r\n";
    const transformed = transformZcodeSkillFrontmatter(
      Buffer.from(
        `\uFEFF---\r\nid: kibi-usage\r\nname: Usage\r\ndescription: Guidance\r\nresources:\r\n  - resources/guide.md\r\n---\r\n${body}`,
        "utf8",
      ),
    ).toString("utf8");

    expect(transformed).toContain("name: Usage\ndescription: Guidance\n");
    expect(transformed).toContain("metadata:\n  id: kibi-usage\n");
    expect(transformed.endsWith(body)).toBe(true);
    expect(transformed).not.toContain("\uFEFF");
  });

  test("repo helpers resolve canonical and mirror directories", () => {
    expect(canonicalSkillsDir("/repo")).toBe(
      resolve("/repo", "packages", "runtime", "src", "skills"),
    );
    expect(mirrorSkillsDir("/repo", "cursor")).toBe(
      resolve("/repo", "packages", "cursor", "skills"),
    );
    expect(mirrorSkillsDir("/repo", "opencode")).toBe(
      resolve("/repo", "packages", "opencode", "skills"),
    );
    expect(mirrorSkillsDir("/repo", "vibe")).toBe(
      resolve("/repo", "packages", "vibe", "skills"),
    );
    expect(repoRootFromScript()).toBeTruthy();
  });

  test("vibe frontmatter sets name to the skill id and keeps the rest", () => {
    const body = "# body\n";
    const transformed = transformVibeSkillFrontmatter(
      Buffer.from(
        `---\nid: kibi-usage\nname: Kibi Usage\ndescription: Guidance\nversion: 2.21.0\n---\n${body}`,
        "utf8",
      ),
    ).toString("utf8");

    expect(transformed).toContain("name: kibi-usage\n");
    expect(transformed).not.toContain("name: Kibi Usage");
    expect(transformed).toMatch(/^id: kibi-usage$/m);
    expect(transformed).toMatch(/^description: Guidance$/m);
    expect(transformed).toMatch(/^version: 2\.21\.0$/m);
    expect(transformed.endsWith(body)).toBe(true);
  });

  test("assertCanonicalSourceComplete fails for missing source, ids, and SKILL.md", () => {
    const root = tempRoot();
    expect(() => assertCanonicalSourceComplete(join(root, "missing"))).toThrow(
      "Canonical skills source missing",
    );

    mkdirSync(join(root, "skills"), { recursive: true });
    expect(() => assertCanonicalSourceComplete(join(root, "skills"))).toThrow(
      "Canonical skills source incomplete",
    );

    writeCanonical(root);
    rmSync(join(root, "packages/runtime/src/skills/kibi-usage/SKILL.md"), {
      force: true,
    });
    expect(() =>
      assertCanonicalSourceComplete(join(root, "packages/runtime/src/skills")),
    ).toThrow("missing its SKILL.md");
  });

  test("write then check reports no drift, then detects added removed modified and hash drift", async () => {
    const root = tempRoot();
    writeCanonical(root, {
      skill: "kibi-usage",
      rel: "resources/guide.md",
      body: "guide\n",
    });
    const canonicalRoot = canonicalSkillsDir(root);
    assertCanonicalSourceComplete(canonicalRoot);

    const wrote = syncAgentSkillsUnlocked(root, {
      mode: "write",
      targets: ["cursor"],
    });
    expect(wrote.driftedTargets).toEqual([]);
    const locked = await syncAgentSkills(root, {
      mode: "check",
      targets: ["cursor"],
    });
    expect(locked.driftedTargets).toEqual([]);
    expect(wrote.driftedTargets).toEqual([]);
    const manifestPath = join(
      root,
      "packages/cursor/skills",
      HASH_MANIFEST_NAME,
    );
    expect(readFileSync(manifestPath, "utf8")).toContain("kibi-usage/SKILL.md");

    const clean = syncAgentSkillsUnlocked(root, {
      mode: "check",
      targets: ["cursor"],
    });
    expect(clean.driftedTargets).toEqual([]);

    writeFileSync(
      join(root, "packages/cursor/skills/kibi-usage/SKILL.md"),
      "# mutated\n",
    );
    writeFileSync(
      join(root, "packages/cursor/skills/extra.txt"),
      "removed-from-canonical\n",
    );
    rmSync(join(root, "packages/cursor/skills/kibi-usage/resources/guide.md"));
    const drifted = syncAgentSkillsUnlocked(root, {
      mode: "check",
      targets: ["cursor"],
    });
    expect(drifted.driftedTargets).toEqual(["cursor"]);
  });

  test("locked Codex mirror write preserves canonical bytes and check reports no drift", async () => {
    const root = tempRoot();
    writeCanonical(root, {
      skill: "kibi-usage",
      rel: "resources/guide.md",
      body: "canonical guide\n",
    });

    const wrote = await syncAgentSkills(root, {
      mode: "write",
      targets: ["codex"],
    });
    expect(wrote.driftedTargets).toEqual([]);
    for (const id of EXPECTED_SKILL_IDS) {
      expect(
        readFileSync(join(mirrorSkillsDir(root, "codex"), id, "SKILL.md")),
      ).toEqual(readFileSync(join(canonicalSkillsDir(root), id, "SKILL.md")));
    }
    expect(
      readFileSync(
        join(mirrorSkillsDir(root, "codex"), "kibi-usage/resources/guide.md"),
        "utf8",
      ),
    ).toBe("canonical guide\n");
    const checked = await syncAgentSkills(root, {
      mode: "check",
      targets: ["codex"],
    });
    expect(checked.driftedTargets).toEqual([]);
  });

  test("Codex mirror names each skill by its id, as its skill list and mentions need", async () => {
    const root = tempRoot();
    writeCanonical(root);
    const canonical = join(
      root,
      "packages/runtime/src/skills/kibi-usage/SKILL.md",
    );
    writeFileSync(
      canonical,
      "---\nid: kibi-usage\nname: Kibi Usage\ndescription: Guidance\n---\n# body\n",
    );
    await syncAgentSkills(root, { mode: "write", targets: ["codex"] });
    expect(
      readFileSync(
        join(mirrorSkillsDir(root, "codex"), "kibi-usage/SKILL.md"),
        "utf8",
      ),
    ).toBe(
      "---\nid: kibi-usage\nname: kibi-usage\ndescription: Guidance\n---\n# body\n",
    );
    const checked = await syncAgentSkills(root, {
      mode: "check",
      targets: ["codex"],
    });
    expect(checked.driftedTargets).toEqual([]);
  });

  test("win32 mirror sync runs unlocked without native flock", async () => {
    const root = tempRoot();
    writeCanonical(root);
    const wrote = await syncAgentSkills(
      root,
      { mode: "write", targets: ["codex"] },
      "win32",
    );
    expect(wrote.driftedTargets).toEqual([]);
    const checked = await syncAgentSkills(
      root,
      { mode: "check", targets: ["codex"] },
      "win32",
    );
    expect(checked.driftedTargets).toEqual([]);
  });

  test("diffMirror reports missing and drifted hash manifests", () => {
    const root = tempRoot();
    writeCanonical(root);
    const planned: PlannedFile[] = planSkillMirror(
      canonicalSkillsDir(root),
      "kibi-usage",
      "cursor",
    );
    const plannedManifest = computeHashManifest(planned);
    const mirrorRoot = join(root, "mirror");
    mkdirSync(mirrorRoot, { recursive: true });

    const missing = diffMirror(mirrorRoot, planned, plannedManifest);
    expect(missing.hashManifestMissing).toBe(true);
    expect(missing.added.length).toBeGreaterThan(0);

    writeFileSync(join(mirrorRoot, HASH_MANIFEST_NAME), "{not json");
    const unreadable = diffMirror(mirrorRoot, planned, plannedManifest);
    expect(unreadable.hashManifestMissing).toBe(true);

    writeFileSync(
      join(mirrorRoot, HASH_MANIFEST_NAME),
      JSON.stringify(
        { extra: "deadbeef", "kibi-usage/SKILL.md": "abcd" },
        null,
        2,
      ),
    );
    mkdirSync(join(mirrorRoot, "kibi-usage"), { recursive: true });
    writeFileSync(
      join(mirrorRoot, "kibi-usage/SKILL.md"),
      planned[0]?.content ?? "",
    );
    const hashDrift = diffMirror(mirrorRoot, planned, plannedManifest);
    expect(hashDrift.hashManifestDrifted.length).toBeGreaterThan(0);
  });

  test("processTarget writes both mirrors in write mode", () => {
    const root = tempRoot();
    writeCanonical(root);
    const result = processTarget(
      root,
      canonicalSkillsDir(root),
      "codex",
      "write",
    );
    expect(result.drifted).toBe(false);
    expect(
      readFileSync(
        join(root, "packages/codex/skills/kibi-usage/SKILL.md"),
        "utf8",
      ),
    ).toContain("kibi-usage");
  });

  test("processTarget rewrites zcode SKILL.md frontmatter and keeps resources identical", () => {
    const root = tempRoot();
    for (const id of EXPECTED_SKILL_IDS) {
      const skillDir = join(root, "packages/runtime/src/skills", id);
      mkdirSync(skillDir, { recursive: true });
      writeFileSync(
        join(skillDir, "SKILL.md"),
        `---\nid: ${id}\nname: ${id}\ndescription: ${id} guidance\nversion: 1.0.0\ntags:\n  - kibi\n---\n# ${id}\n`,
      );
      mkdirSync(join(skillDir, "resources"), { recursive: true });
      writeFileSync(join(skillDir, "resources/guide.md"), "guide\n");
    }

    const result = processTarget(
      root,
      canonicalSkillsDir(root),
      "zcode",
      "write",
    );
    expect(result.drifted).toBe(false);

    const raw = readFileSync(
      join(root, "packages/zcode/skills/kibi-usage/SKILL.md"),
      "utf8",
    );
    expect(raw).toMatch(/^name: kibi-usage$/m);
    expect(raw).toMatch(/^description: kibi-usage guidance$/m);
    expect(raw).toMatch(/^license: AGPL-3\.0-or-later$/m);
    expect(raw).toMatch(/^metadata:\n {2}id: kibi-usage/m);
    expect(raw).toMatch(/^ {4}- kibi$/m);
    expect(raw).not.toMatch(/^id: /m);
    expect(raw).toContain("# kibi-usage\n");
    expect(
      readFileSync(
        join(root, "packages/zcode/skills/kibi-usage/resources/guide.md"),
        "utf8",
      ),
    ).toBe("guide\n");
  });

  test("processTarget sets claude skill names to the id so slash commands stay usable", () => {
    const root = tempRoot();
    for (const id of EXPECTED_SKILL_IDS) {
      const skillDir = join(root, "packages/runtime/src/skills", id);
      mkdirSync(skillDir, { recursive: true });
      writeFileSync(
        join(skillDir, "SKILL.md"),
        `---\nid: ${id}\nname: Display ${id}\ndescription: ${id} guidance\nversion: 1.0.0\n---\n# ${id}\n`,
      );
    }

    const result = processTarget(
      root,
      canonicalSkillsDir(root),
      "claude",
      "write",
    );
    expect(result.drifted).toBe(false);

    const raw = readFileSync(
      join(root, "packages/claude/skills/kibi-usage/SKILL.md"),
      "utf8",
    );
    expect(raw).toMatch(/^name: kibi-usage$/m);
    expect(raw).toMatch(/^description: kibi-usage guidance$/m);
    expect(raw).toMatch(
      /^metadata:\n {2}displayName: Display kibi-usage\n {2}id: kibi-usage/m,
    );
    expect(raw).toContain("# kibi-usage\n");
  });

  test("main exits 2 on invalid flags", async () => {
    const exitSpy = spyOn(process, "exit").mockImplementation(((
      code?: number,
    ) => {
      throw new Error(`exit ${code}`);
    }) as typeof process.exit);
    try {
      await expect(main(["--nope"])).rejects.toThrow(/exit 2/);
    } finally {
      exitSpy.mockRestore();
    }
  });
});
